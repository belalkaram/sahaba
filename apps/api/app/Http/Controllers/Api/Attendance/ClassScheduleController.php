<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Services\RecurringScheduleService;
use App\Domain\Attendance\Services\ScheduleConflictService;
use App\Domain\Attendance\Services\ScheduleSlotEditor;
use App\Http\Controllers\Controller;
use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\AcademyTime;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * SEG-10 (P5 / OD-30): recurring weekly schedules, idempotent session generation,
 * and weekly schedule conflict/warning overview.
 */
class ClassScheduleController extends Controller
{
    public function __construct(
        private readonly ScheduleConflictService $conflicts,
        private readonly RecurringScheduleService $generator,
    ) {}

    /** GET /schedules */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        $accessibleClassIds = ScopeResolver::scopeClasses(SchoolClass::query(), $user, 'sessions.view')
            ->pluck('id');

        $query = ClassSchedule::with(['schoolClass.teacher.user', 'schoolClass.course:id,title', 'classroom.branch'])
            ->whereIn('class_id', $accessibleClassIds)
            ->orderBy('day_of_week')
            ->orderBy('start_time');

        $filters = $request->validate([
            'class_id' => 'nullable|uuid',
            'classroom_id' => 'nullable|uuid',
            'day_of_week' => 'nullable|integer|min:0|max:6',
            'course_id' => 'nullable|uuid',
            'teacher_staff_id' => 'nullable|uuid',
        ]);
        foreach (['class_id', 'classroom_id', 'day_of_week'] as $column) {
            $query->when(isset($filters[$column]), fn ($q) => $q->where($column, $filters[$column]));
        }
        foreach (['course_id', 'teacher_staff_id'] as $column) {
            $query->when($filters[$column] ?? null, fn ($q, $value) => $q->whereHas('schoolClass', fn ($c) => $c->where($column, $value)));
        }

        return ApiResponse::success(['schedules' => $query->get()]);
    }

    /** GET /classes/{classId}/schedules */
    public function forClass(Request $request, string $classId): JsonResponse
    {
        $class = SchoolClass::findOrFail($classId);
        ScopeResolver::authorize($request->user(), 'sessions.view', $class, 'لا يمكنك عرض جدول فصل خارج نطاقك.');

        $schedules = $class->schedules()
            ->with('classroom.branch')
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get();

        return ApiResponse::success(['schedules' => $schedules]);
    }

    /** POST /classes/{classId}/schedules */
    public function store(Request $request, string $classId): JsonResponse
    {
        $class = SchoolClass::findOrFail($classId);
        ScopeResolver::authorize($request->user(), 'schedules.create', $class, 'لا يمكنك إضافة جدول لفصل خارج نطاقك.');

        $validated = $request->validate([
            'classroom_id' => 'nullable|uuid|exists:tenant.classrooms,id',
            'day_of_week' => 'required|integer|min:0|max:6',
            'start_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'end_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'effective_from' => 'required|date',
            'effective_until' => 'nullable|date|after_or_equal:effective_from',
            'title' => 'nullable|string|max:255',
            'attendance_mode' => 'nullable|string|in:manual,qr,both',
            'generate_weeks' => 'nullable|integer|min:0|max:16',
        ]);

        if ($validated['end_time'] <= $validated['start_time']) {
            return ApiResponse::error('INVALID_TIME_RANGE', 'وقت النهاية يجب أن يكون بعد وقت البداية.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($class->status === 'archived') {
            throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن إضافة مواعيد لها.');
        }
        $this->conflicts->assertClassroomInReach($request->user(), $validated['classroom_id'] ?? null);

        $result = $this->generator->createSchedule($class, $validated);

        if ($result['conflicts'] !== []) {
            return ApiResponse::error(
                'SCHEDULE_CONFLICT',
                $result['conflicts'][0]['message'],
                Response::HTTP_CONFLICT,
                ['conflicts' => $result['conflicts']]
            );
        }

        $schedule = $result['schedule'];

        AuditLogger::log(
            action: 'class_schedule.created',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'ClassSchedule',
            entityId: $schedule->id,
            payload: $validated,
            actorId: $request->user()->id,
            actorType: 'tenant_user',
        );

        return ApiResponse::success([
            'schedule' => $schedule->load(['classroom.branch', 'schoolClass']),
            'generated_count' => $result['generated_count'],
            'warnings' => $result['warnings'],
        ], Response::HTTP_CREATED);
    }

    /** PUT /schedules/{id}: moves the weekly slot and the coming sessions made from it that nobody touched. */
    public function update(Request $request, string $id, ScheduleSlotEditor $editor): JsonResponse
    {
        $schedule = ClassSchedule::with('schoolClass')->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'schedules.update', $schedule->schoolClass, 'لا يمكنك تعديل جدول فصل خارج نطاقك.');
        $validated = $request->validate([
            'classroom_id' => 'sometimes|nullable|uuid|exists:tenant.classrooms,id',
            'day_of_week' => 'sometimes|required|integer|min:0|max:6',
            'start_time' => ['sometimes', 'required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'end_time' => ['sometimes', 'required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
        ]);
        $this->conflicts->assertClassroomInReach($request->user(), $validated['classroom_id'] ?? null);

        $result = $editor->update($schedule, $validated);

        return ApiResponse::success([
            'schedule' => $result['schedule']->load(['classroom.branch', 'schoolClass']),
            'moved_count' => $result['moved'],
            'kept_count' => $result['kept'],
            'warnings' => $result['warnings'],
        ]);
    }

    /** DELETE /schedules/{id} */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $schedule = ClassSchedule::with('schoolClass')->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'schedules.delete', $schedule->schoolClass, 'لا يمكنك حذف جدول فصل خارج نطاقك.');

        $schedule->delete();

        AuditLogger::log(
            action: 'class_schedule.deleted',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'ClassSchedule',
            entityId: $id,
            actorId: $request->user()->id,
            actorType: 'tenant_user',
        );

        return ApiResponse::success(['deleted' => true]);
    }

    /** POST /schedules/{id}/generate */
    public function generate(Request $request, string $id): JsonResponse
    {
        $schedule = ClassSchedule::with('schoolClass')->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'schedules.update', $schedule->schoolClass, 'لا يمكنك توليد حصص فصل خارج نطاقك.');

        $validated = $request->validate([
            'from' => 'nullable|date',
            'until' => 'nullable|date|after_or_equal:from',
        ]);

        $from = isset($validated['from']) ? AcademyTime::date($validated['from']) : AcademyTime::today();
        $until = isset($validated['until']) ? AcademyTime::date($validated['until']) : $from->addWeeks(4);

        $result = $this->generator->generate($schedule, $from, $until);

        AuditLogger::log(
            action: 'class_schedule.sessions_generated',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'ClassSchedule',
            entityId: $schedule->id,
            payload: ['from' => $from->toDateString(), 'until' => $until->toDateString(), 'created' => count($result['created']), 'skipped_existing' => $result['skipped_existing']],
            actorId: $request->user()->id,
            actorType: 'tenant_user',
        );

        return ApiResponse::success([
            'created_count' => count($result['created']),
            'skipped_existing' => $result['skipped_existing'],
            'skipped_conflicts' => $result['skipped_conflicts'],
            'warnings' => $result['warnings'],
            'sessions' => $result['created'],
        ]);
    }

    /** GET /schedule/weekly?week_start=YYYY-MM-DD */
    public function weekly(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        $validated = $request->validate([
            'week_start' => 'nullable|date',
            'course_id' => 'nullable|uuid',
            'teacher_staff_id' => 'nullable|uuid',
        ]);

        $weekStart = isset($validated['week_start'])
            ? AcademyTime::date($validated['week_start'])
            : AcademyTime::today()->startOfWeek(CarbonImmutable::SATURDAY);
        $weekEnd = $weekStart->addDays(7);

        $sessions = ScopeResolver::scopeSessions(
            ClassSession::with(['schoolClass.teacher.user', 'schoolClass.course:id,title', 'classroom.branch'])
                ->where('status', '!=', 'cancelled')
                ->where('starts_at', '>=', $weekStart->utc())
                ->where('starts_at', '<', $weekEnd->utc())
                ->when($validated['course_id'] ?? null, fn ($q, $courseId) => $q->whereHas('schoolClass', fn ($c) => $c->where('course_id', $courseId)))
                ->when($validated['teacher_staff_id'] ?? null, fn ($q, $staffId) => $q->whereHas('schoolClass', fn ($c) => $c->where('teacher_staff_id', $staffId)))
                ->orderBy('starts_at'),
            $user,
            'sessions.view',
        )->get();

        $warnings = [];
        foreach ($sessions as $s) {
            if ($s->schoolClass && $s->classroom_id) {
                foreach ($this->conflicts->capacityWarnings($s->schoolClass, $s->classroom_id) as $w) {
                    $warnings[] = $w + ['session_id' => $s->id, 'class_name' => $s->schoolClass->name];
                }
            }
        }

        return ApiResponse::success([
            'week_start' => $weekStart->toDateString(),
            'week_end' => $weekEnd->subDay()->toDateString(),
            'sessions' => $sessions,
            'warnings' => $warnings,
        ]);
    }
}
