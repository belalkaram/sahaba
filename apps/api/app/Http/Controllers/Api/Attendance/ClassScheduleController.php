<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Services\RecurringScheduleService;
use App\Domain\Attendance\Services\ScheduleConflictService;
use App\Http\Controllers\Controller;
use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\TenantUser;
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

        $query = ClassSchedule::with(['schoolClass.teacher.user', 'classroom.branch'])
            ->whereIn('class_id', $accessibleClassIds)
            ->orderBy('day_of_week')
            ->orderBy('start_time');

        if ($request->filled('class_id')) {
            $query->where('class_id', $request->query('class_id'));
        }
        if ($request->filled('classroom_id')) {
            $query->where('classroom_id', $request->query('classroom_id'));
        }
        if ($request->filled('day_of_week')) {
            $query->where('day_of_week', (int) $request->query('day_of_week'));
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

        $from = isset($validated['from']) ? CarbonImmutable::parse($validated['from']) : CarbonImmutable::today();
        $until = isset($validated['until']) ? CarbonImmutable::parse($validated['until']) : $from->addWeeks(4);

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
        ]);

        $weekStart = isset($validated['week_start'])
            ? CarbonImmutable::parse($validated['week_start'])->startOfDay()
            : CarbonImmutable::today()->startOfWeek(CarbonImmutable::SATURDAY);
        $weekEnd = $weekStart->addDays(7);

        $sessions = ScopeResolver::scopeSessions(
            ClassSession::with(['schoolClass.teacher.user', 'classroom.branch'])
                ->where('status', '!=', 'cancelled')
                ->where('starts_at', '>=', $weekStart)
                ->where('starts_at', '<', $weekEnd)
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
