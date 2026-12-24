<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Services\ClassNotifier;
use App\Domain\Attendance\Services\ScheduleConflictService;
use App\Domain\Attendance\Services\SessionAttendanceWindow;
use App\Domain\Attendance\Services\SessionLifecycle;
use App\Domain\Attendance\Services\SessionRescheduler;
use App\Http\Controllers\Controller;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\AcademyTime;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SessionController extends Controller
{
    /**
     * List all sessions accessible to authenticated staff.
     */
    public function indexAll(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        $filters = $request->validate([
            'status' => 'nullable|string|in:scheduled,in_progress,completed,cancelled',
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'class_id' => 'nullable|uuid',
            'course_id' => 'nullable|uuid',
            'teacher_staff_id' => 'nullable|uuid',
        ]);
        $query = ClassSession::with(['schoolClass.teacher.user', 'schoolClass.course:id,title', 'classroom']);
        $query = ScopeResolver::scopeSessions($query, $user, 'sessions.view');

        $query
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['class_id'] ?? null, fn ($q, $classId) => $q->where('class_id', $classId))
            ->when($filters['from'] ?? null, fn ($q, $from) => $q->where('starts_at', '>=', AcademyTime::bound($from)))
            ->when($filters['to'] ?? null, fn ($q, $to) => $q->where('starts_at', '<=', AcademyTime::bound($to, end: true)));
        foreach (['course_id', 'teacher_staff_id'] as $column) {
            $query->when($filters[$column] ?? null, fn ($q, $value) => $q->whereHas('schoolClass', fn ($c) => $c->where($column, $value)));
        }

        $sessions = $query->orderBy('starts_at', 'desc')->get();

        return ApiResponse::success(['sessions' => $sessions]);
    }

    /**
     * List sessions of a class.
     */
    public function index(Request $request, string $classId): JsonResponse
    {
        $class = SchoolClass::findOrFail($classId);
        ScopeResolver::authorize($request->user(), 'sessions.view', $class, 'لا يمكنك عرض حصص فصل خارج نطاقك.');
        $sessions = $class->sessions()->with('classroom')->orderBy('starts_at', 'desc')->get();

        return ApiResponse::success(['sessions' => $sessions]);
    }

    /**
     * Create a session for a class.
     */
    public function store(Request $request, string $classId, ScheduleConflictService $conflicts, ClassNotifier $notifier): JsonResponse
    {
        $class = SchoolClass::findOrFail($classId);
        ScopeResolver::authorize($request->user(), 'sessions.create', $class, 'لا يمكنك إنشاء حصة في فصل مدرس آخر.');

        $validated = $request->validate([
            'title' => 'nullable|string|max:255',
            'classroom_id' => 'nullable|uuid|exists:tenant.classrooms,id',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after_or_equal:starts_at',
            'attendance_mode' => 'nullable|string|in:manual,qr,both',
            'timing_mode' => 'nullable|string|in:scheduled,open',
            'grace_period_minutes' => 'nullable|integer|min:0|max:300',
            'status' => 'nullable|string|in:scheduled,in_progress',
        ]);
        if ($class->status === 'archived') {
            throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن إضافة حصص لها.');
        }
        $conflicts->assertClassroomInReach($request->user(), $validated['classroom_id'] ?? null);

        $startsAt = isset($validated['starts_at']) ? AcademyTime::parse($validated['starts_at']) : CarbonImmutable::now();
        $endsAt = isset($validated['ends_at']) ? AcademyTime::parse($validated['ends_at']) : null;
        $classroomId = $validated['classroom_id'] ?? null;

        // SEG-10 (P5): block hall/teacher/class double-booking when an explicit slot or classroom is requested.
        $check = $conflicts->detectForSlot($class, $classroomId, $startsAt, $endsAt);
        if (($classroomId || isset($validated['ends_at'])) && $check['conflicts'] !== []) {
            return ApiResponse::error(
                'SCHEDULE_CONFLICT',
                $check['conflicts'][0]['message'],
                Response::HTTP_CONFLICT,
                ['conflicts' => $check['conflicts']]
            );
        }

        $session = $class->sessions()->create([
            'classroom_id' => $classroomId,
            'title' => $validated['title'] ?? 'Session',
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'attendance_mode' => $validated['attendance_mode'] ?? 'both',
            'timing_mode' => $validated['timing_mode'] ?? 'scheduled',
            'grace_period_minutes' => $validated['grace_period_minutes'] ?? 30,
            'status' => $validated['status'] ?? 'scheduled',
        ]);

        if ($session->status === 'scheduled') {
            $notifier->sessionScheduled($session);
        }

        return ApiResponse::success([
            'session' => $session->load(['classroom', 'schoolClass']),
            'warnings' => $check['warnings'],
        ], Response::HTTP_CREATED);
    }

    /**
     * Show session details within a class.
     */
    public function show(Request $request, string $classId, string $id): JsonResponse
    {
        $this->authorizeRoster($request->user(), ClassSession::where('class_id', $classId)->findOrFail($id));

        $session = ClassSession::with([
            'classroom',
            'schoolClass.teacher.user',
            'schoolClass.course:id,title',
            'schoolClass.students.user',
            'attendanceRecords.student.user',
            'attendanceRecords.recordedBy',
            'attendanceRecords.changes.changedBy',
        ])
            ->where('class_id', $classId)
            ->findOrFail($id);

        return ApiResponse::success(['session' => $session, 'window' => app(SessionAttendanceWindow::class)->describe($session)]);
    }

    /**
     * Standalone session lookup by ID (for scanner & live roster).
     */
    public function showById(Request $request, string $id): JsonResponse
    {
        $this->authorizeRoster($request->user(), ClassSession::findOrFail($id));

        $session = ClassSession::with([
            'classroom',
            'schoolClass.teacher.user',
            'schoolClass.course:id,title',
            'schoolClass.students.user',
            'attendanceRecords.student.user',
            'attendanceRecords.recordedBy',
            'attendanceRecords.changes.changedBy',
        ])->findOrFail($id);

        return ApiResponse::success(['session' => $session, 'window' => app(SessionAttendanceWindow::class)->describe($session)]);
    }

    /**
     * Start session (R5-4).
     */
    public function start(Request $request, string $id, SessionLifecycle $lifecycle): JsonResponse
    {
        $session = ClassSession::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'sessions.update', $session, 'لا يمكنك بدء حصة في فصل مدرس آخر.');

        return $this->changed('تم بدء الجلسة بنجاح.', $lifecycle->start($session));
    }

    /**
     * End session (R5-4).
     */
    public function end(Request $request, string $id, SessionLifecycle $lifecycle): JsonResponse
    {
        $session = ClassSession::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'sessions.update', $session, 'لا يمكنك إنهاء حصة في فصل مدرس آخر.');

        $result = $lifecycle->end($session, $request->user(), $request->boolean('mark_absent_remaining'));
        $absent = $result['marked_absent'];

        return $this->changed('تم إنهاء الجلسة بنجاح.'.($absent > 0 ? " ورصد {$absent} طالب كغائب." : ''), $result['session'], ['marked_absent_count' => $absent]);
    }

    /**
     * Cancel session (R5-4).
     */
    public function cancel(Request $request, string $id, SessionLifecycle $lifecycle): JsonResponse
    {
        $session = ClassSession::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'sessions.update', $session, 'لا يمكنك إلغاء حصة في فصل مدرس آخر.');

        return $this->changed('تم إلغاء الجلسة.', $lifecycle->cancel($session));
    }

    /**
     * Reopen a completed or cancelled session, with a reason. Its own permission (sessions.reopen).
     */
    public function reopen(Request $request, string $id, SessionLifecycle $lifecycle): JsonResponse
    {
        $session = ClassSession::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'sessions.reopen', $session, 'لا يمكنك إعادة فتح حصة خارج نطاقك.');
        $validated = $request->validate([
            'reason' => 'required|string|min:3|max:500',
            'minutes' => 'nullable|integer|min:5|max:1440',
        ]);

        return $this->changed('تمت إعادة فتح الحصة.', $lifecycle->reopen($session, trim($validated['reason']), isset($validated['minutes']) ? (int) $validated['minutes'] : null));
    }

    /**
     * Move a session that has not started to another time or hall.
     */
    public function reschedule(Request $request, string $id, SessionRescheduler $rescheduler, ScheduleConflictService $conflicts): JsonResponse
    {
        $session = ClassSession::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'sessions.update', $session, 'لا يمكنك نقل حصة خارج نطاقك.');
        $validated = $request->validate([
            'starts_at' => 'required|date',
            'ends_at' => 'nullable|date|after:starts_at',
            'classroom_id' => 'nullable|uuid|exists:tenant.classrooms,id',
        ]);
        $conflicts->assertClassroomInReach($request->user(), $validated['classroom_id'] ?? null);

        return $this->changed('تم نقل الحصة وإبلاغ الطلاب.', $rescheduler->move(
            $session,
            AcademyTime::parse($validated['starts_at']),
            isset($validated['ends_at']) ? AcademyTime::parse($validated['ends_at']) : null,
            array_key_exists('classroom_id', $validated) ? $validated['classroom_id'] : $session->classroom_id,
        ));
    }

    /** @param  array<string, mixed>  $extra */
    private function changed(string $message, ClassSession $session, array $extra = []): JsonResponse
    {
        return ApiResponse::success(['message' => $message] + $extra + ['session' => $session->fresh()->load(['classroom', 'schoolClass.course:id,title'])]);
    }

    /**
     * The session detail carries the class roster and every attendance record: staff in scope only (R-AUD-1).
     */
    private function authorizeRoster(TenantUser $user, ClassSession $session): void
    {
        if (ScopeResolver::isLearnerScope($user->permissionScope('sessions.view'))) {
            throw new AuthorizationException('تفاصيل الحصة متاحة للمدرسين فقط.');
        }

        ScopeResolver::authorize($user, 'sessions.view', $session, 'لا يمكنك عرض حصة خارج نطاقك.');
    }
}
