<?php

namespace App\Domain\Attendance\Services;

use App\Models\Classroom;
use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Auth\Access\AuthorizationException;

/**
 * SEG-10 (P5 / OD-30): detects hall, teacher, and class time overlaps (blocking conflicts)
 * and classroom capacity shortages (non-blocking warnings).
 */
class ScheduleConflictService
{
    private const DEFAULT_DURATION_MINUTES = 60;

    /**
     * A branch-scoped manager can only book halls of their own branches; everyone else may use any hall of the academy.
     */
    public function assertClassroomInReach(TenantUser $user, ?string $classroomId): void
    {
        if ($classroomId === null || $user->permissionScope('classes.view') !== 'branch') {
            return;
        }
        $branchId = Classroom::whereKey($classroomId)->value('branch_id');
        if ($branchId !== null && ! $user->staff?->branches()->where('branches.id', $branchId)->exists()) {
            throw new AuthorizationException('لا يمكنك حجز قاعة في فرع خارج نطاقك.');
        }
    }

    /**
     * Detect blocking conflicts and capacity warnings for a concrete session slot.
     *
     * @return array{conflicts: list<array<string, mixed>>, warnings: list<array<string, mixed>>}
     */
    public function detectForSlot(
        SchoolClass $class,
        ?string $classroomId,
        CarbonInterface $startsAt,
        ?CarbonInterface $endsAt = null,
        ?string $ignoreSessionId = null,
    ): array {
        $start = CarbonImmutable::instance($startsAt);
        $end = $endsAt ? CarbonImmutable::instance($endsAt) : $start->addMinutes(self::DEFAULT_DURATION_MINUTES);
        if ($end->lessThanOrEqualTo($start)) {
            $end = $start->addMinutes(self::DEFAULT_DURATION_MINUTES);
        }

        $conflicts = [];

        // Fetch non-cancelled sessions within the nearby window and check overlap in PHP for portable precision.
        $candidates = ClassSession::with(['schoolClass:id,name,teacher_staff_id', 'classroom:id,name'])
            ->where('status', '!=', 'cancelled')
            ->where('starts_at', '<', $end)
            ->where('starts_at', '>=', $start->subHours(12))
            ->when($ignoreSessionId, fn ($q) => $q->where('id', '!=', $ignoreSessionId))
            ->get();

        foreach ($candidates as $other) {
            $otherStart = CarbonImmutable::instance($other->starts_at);
            $otherEnd = $other->ends_at
                ? CarbonImmutable::instance($other->ends_at)
                : $otherStart->addMinutes(self::DEFAULT_DURATION_MINUTES);

            if (! $this->intervalsOverlap($start, $end, $otherStart, $otherEnd)) {
                continue;
            }

            if ($classroomId && $other->classroom_id === $classroomId) {
                $conflicts[] = [
                    'type' => 'classroom_conflict',
                    'message' => sprintf('القاعة «%s» محجوزة بالفعل لحصة «%s» في نفس الوقت.', $other->classroom?->name ?? $classroomId, $other->title ?? 'حصة'),
                    'conflicting_session_id' => $other->id,
                ];
            }

            if ($class->teacher_staff_id && $other->schoolClass?->teacher_staff_id === $class->teacher_staff_id && $other->class_id !== $class->id) {
                $conflicts[] = [
                    'type' => 'teacher_conflict',
                    'message' => sprintf('المعلم لديه حصة أخرى في نفس الوقت (%s).', $other->schoolClass?->name ?? $other->title ?? 'مجموعة أخرى'),
                    'conflicting_session_id' => $other->id,
                ];
            }

            if ($other->class_id === $class->id) {
                $conflicts[] = [
                    'type' => 'class_conflict',
                    'message' => sprintf('المجموعة «%s» لديها حصة أخرى مجدولة في نفس الوقت.', $class->name),
                    'conflicting_session_id' => $other->id,
                ];
            }
        }

        return [
            'conflicts' => $conflicts,
            'warnings' => $this->capacityWarnings($class, $classroomId),
        ];
    }

    /**
     * Detect conflicts between a recurring weekly schedule and existing active schedules.
     *
     * @return array{conflicts: list<array<string, mixed>>, warnings: list<array<string, mixed>>}
     */
    public function detectForSchedule(
        SchoolClass $class,
        ?string $classroomId,
        int $dayOfWeek,
        string $startTime,
        string $endTime,
        CarbonImmutable $effectiveFrom,
        ?CarbonImmutable $effectiveUntil = null,
        ?string $ignoreScheduleId = null,
    ): array {
        $conflicts = [];

        $existing = ClassSchedule::with(['schoolClass:id,name,teacher_staff_id', 'classroom:id,name'])
            ->where('is_active', true)
            ->where('day_of_week', $dayOfWeek)
            ->when($ignoreScheduleId, fn ($q) => $q->where('id', '!=', $ignoreScheduleId))
            ->get();

        foreach ($existing as $other) {
            if (! $this->dateRangesOverlap($effectiveFrom, $effectiveUntil, CarbonImmutable::parse($other->effective_from), $other->effective_until ? CarbonImmutable::parse($other->effective_until) : null)) {
                continue;
            }
            if (! ($startTime < $other->end_time && $other->start_time < $endTime)) {
                continue;
            }

            if ($classroomId && $other->classroom_id === $classroomId) {
                $conflicts[] = [
                    'type' => 'classroom_conflict',
                    'message' => sprintf('القاعة «%s» محجوزة في الجدول الأسبوعي لمجموعة «%s» (%s - %s).', $other->classroom?->name ?? $classroomId, $other->schoolClass?->name ?? '', $other->start_time, $other->end_time),
                    'conflicting_schedule_id' => $other->id,
                ];
            }

            if ($class->teacher_staff_id && $other->schoolClass?->teacher_staff_id === $class->teacher_staff_id && $other->class_id !== $class->id) {
                $conflicts[] = [
                    'type' => 'teacher_conflict',
                    'message' => sprintf('المعلم لديه موعد أسبوعي متعارض لمجموعة «%s» (%s - %s).', $other->schoolClass?->name ?? '', $other->start_time, $other->end_time),
                    'conflicting_schedule_id' => $other->id,
                ];
            }

            if ($other->class_id === $class->id) {
                $conflicts[] = [
                    'type' => 'class_conflict',
                    'message' => sprintf('المجموعة «%s» لديها موعد أسبوعي متعارض (%s - %s).', $class->name, $other->start_time, $other->end_time),
                    'conflicting_schedule_id' => $other->id,
                ];
            }
        }

        return [
            'conflicts' => $conflicts,
            'warnings' => $this->capacityWarnings($class, $classroomId),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function capacityWarnings(SchoolClass $class, ?string $classroomId): array
    {
        if (! $classroomId) {
            return [];
        }
        $classroom = Classroom::find($classroomId);
        if (! $classroom || ! $classroom->capacity) {
            return [];
        }
        $studentCount = $class->activeStudents()->wherePivot('mode', '!=', 'online')->count();
        if ($studentCount > (int) $classroom->capacity) {
            return [[
                'type' => 'capacity_warning',
                'message' => sprintf('سعة القاعة (%d) أقل من عدد طلاب المجموعة (%d).', $classroom->capacity, $studentCount),
                'classroom_capacity' => (int) $classroom->capacity,
                'enrolled_students' => $studentCount,
            ]];
        }

        return [];
    }

    private function intervalsOverlap(CarbonImmutable $aStart, CarbonImmutable $aEnd, CarbonImmutable $bStart, CarbonImmutable $bEnd): bool
    {
        return $aStart->lt($bEnd) && $bStart->lt($aEnd);
    }

    private function dateRangesOverlap(CarbonImmutable $aStart, ?CarbonImmutable $aEnd, CarbonImmutable $bStart, ?CarbonImmutable $bEnd): bool
    {
        if ($aEnd && $aEnd->lt($bStart)) {
            return false;
        }
        if ($bEnd && $bEnd->lt($aStart)) {
            return false;
        }

        return true;
    }
}
