<?php

namespace App\Domain\Attendance\Services;

use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Support\AcademyTime;
use App\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * SEG-10 (P5 / OD-30): idempotently generates concrete ClassSession rows from a recurring ClassSchedule,
 * skipping already generated slots and any slot that collides with a hall/teacher/class conflict.
 */
class RecurringScheduleService
{
    public const MAX_WINDOW_DAYS = 112; // 16 weeks

    public function __construct(private readonly ScheduleConflictService $conflicts) {}

    /**
     * Checks hall/teacher/class conflicts and creates the rule (plus optional sessions) as one step.
     * Serialised per tenant (advisory lock) so two requests at the same moment cannot both pass the conflict check.
     *
     * @param  array{classroom_id?: ?string, day_of_week: int, start_time: string, end_time: string, effective_from: string, effective_until?: ?string, title?: ?string, attendance_mode?: ?string, generate_weeks?: ?int}  $data
     * @return array{schedule: ?ClassSchedule, conflicts: list<array<string, mixed>>, warnings: list<array<string, mixed>>, generated_count: int}
     */
    public function createSchedule(SchoolClass $class, array $data): array
    {
        return $this->serialised(function () use ($class, $data): array {
            $from = AcademyTime::date($data['effective_from']);
            $until = isset($data['effective_until']) ? AcademyTime::date($data['effective_until']) : null;
            $classroomId = $data['classroom_id'] ?? null;

            $check = $this->conflicts->detectForSchedule(
                $class, $classroomId, (int) $data['day_of_week'], $data['start_time'], $data['end_time'], $from, $until,
            );
            if ($check['conflicts'] !== []) {
                return ['schedule' => null, 'conflicts' => $check['conflicts'], 'warnings' => $check['warnings'], 'generated_count' => 0];
            }

            $schedule = $class->schedules()->create([
                'classroom_id' => $classroomId,
                'day_of_week' => (int) $data['day_of_week'],
                'start_time' => $data['start_time'],
                'end_time' => $data['end_time'],
                'effective_from' => $from->toDateString(),
                'effective_until' => $until?->toDateString(),
                'title' => $data['title'] ?? null,
                'attendance_mode' => $data['attendance_mode'] ?? 'both',
                'is_active' => true,
            ]);

            $weeks = (int) ($data['generate_weeks'] ?? 0);
            $generated = $weeks > 0 ? $this->generateUnlocked($schedule, $from, $from->addWeeks($weeks)) : null;

            return [
                'schedule' => $schedule,
                'conflicts' => [],
                'warnings' => $check['warnings'],
                'generated_count' => $generated ? count($generated['created']) : 0,
            ];
        });
    }

    /**
     * @return array{created: list<ClassSession>, skipped_existing: int, skipped_conflicts: list<array<string, mixed>>, warnings: list<array<string, mixed>>}
     */
    public function generate(ClassSchedule $schedule, CarbonImmutable $from, CarbonImmutable $until): array
    {
        return $this->serialised(fn (): array => $this->generateUnlocked($schedule, $from, $until));
    }

    /**
     * Runs $work while holding a per-tenant advisory lock: conflict checks span classes (teacher) and halls,
     * so a row lock on one class is not enough. Session-level lock, released in `finally` even on error.
     *
     * @template T
     *
     * @param  callable(): T  $work
     * @return T
     */
    public function serialised(callable $work): mixed
    {
        $connection = DB::connection('tenant');
        $key = 'class_schedule:'.(TenantContext::getActiveTenant()?->id ?? 'none');

        $connection->select('SELECT pg_advisory_lock(hashtext(?))', [$key]);
        try {
            return $work();
        } finally {
            $connection->select('SELECT pg_advisory_unlock(hashtext(?))', [$key]);
        }
    }

    /**
     * @return array{created: list<ClassSession>, skipped_existing: int, skipped_conflicts: list<array<string, mixed>>, warnings: list<array<string, mixed>>}
     */
    private function generateUnlocked(ClassSchedule $schedule, CarbonImmutable $from, CarbonImmutable $until): array
    {
        $schedule->loadMissing(['schoolClass', 'classroom']);

        // Days and hours are the academy's local time; only the stored moments are UTC.
        $from = AcademyTime::date($from);
        $until = AcademyTime::date($until);
        $effectiveFrom = AcademyTime::date($schedule->effective_from);
        $windowStart = $from->greaterThan($effectiveFrom) ? $from : $effectiveFrom;

        $maxUntil = $windowStart->addDays(self::MAX_WINDOW_DAYS);
        $windowEnd = $until->lessThan($maxUntil) ? $until : $maxUntil;
        if ($schedule->effective_until) {
            $effectiveUntil = AcademyTime::date($schedule->effective_until);
            if ($effectiveUntil->lessThan($windowEnd)) {
                $windowEnd = $effectiveUntil;
            }
        }

        $created = [];
        $skippedExisting = 0;
        $skippedConflicts = [];
        $warnings = $this->conflicts->capacityWarnings($schedule->schoolClass, $schedule->classroom_id);

        if ($windowEnd->lessThan($windowStart)) {
            return [
                'created' => [],
                'skipped_existing' => 0,
                'skipped_conflicts' => [],
                'warnings' => $warnings,
            ];
        }

        // Advance cursor to the first matching day_of_week (0 = Sun .. 6 = Sat)
        $cursor = $windowStart;
        $delta = ($schedule->day_of_week - $cursor->dayOfWeek + 7) % 7;
        $cursor = $cursor->addDays($delta);

        while ($cursor->lessThanOrEqualTo($windowEnd)) {
            $startsAt = AcademyTime::at($cursor, $schedule->start_time);
            $endsAt = AcademyTime::at($cursor, $schedule->end_time);

            $exists = ClassSession::where('schedule_id', $schedule->id)
                ->where(fn ($q) => $q->where('starts_at', $startsAt)->orWhere('schedule_slot_at', $startsAt))
                ->exists();

            if ($exists) {
                $skippedExisting++;
                $cursor = $cursor->addWeek();

                continue;
            }

            $check = $this->conflicts->detectForSlot(
                $schedule->schoolClass,
                $schedule->classroom_id,
                $startsAt,
                $endsAt,
            );

            if ($check['conflicts'] !== []) {
                $skippedConflicts[] = [
                    'starts_at' => $startsAt->toIso8601String(),
                    'conflicts' => $check['conflicts'],
                ];
                $cursor = $cursor->addWeek();

                continue;
            }

            $created[] = ClassSession::create([
                'class_id' => $schedule->class_id,
                'classroom_id' => $schedule->classroom_id,
                'schedule_id' => $schedule->id,
                'title' => $schedule->title ?: $schedule->schoolClass->name,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'attendance_mode' => $schedule->attendance_mode ?: 'both',
                'timing_mode' => 'scheduled',
                'grace_period_minutes' => 30,
                'status' => 'scheduled',
            ]);

            $cursor = $cursor->addWeek();
        }

        return [
            'created' => $created,
            'skipped_existing' => $skippedExisting,
            'skipped_conflicts' => $skippedConflicts,
            'warnings' => $warnings,
        ];
    }
}
