<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Support\AcademyTime;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Changes a weekly slot (day, time or hall). The coming sessions made from it move with it, except the ones somebody
 * already worked on: moved by hand, started, cancelled, or with attendance, homework or a paper test. All or nothing: one
 * busy week refuses the whole change.
 */
class ScheduleSlotEditor
{
    private const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

    public function __construct(
        private readonly RecurringScheduleService $schedules,
        private readonly ScheduleConflictService $conflicts,
        private readonly ClassNotifier $notifier,
    ) {}

    /**
     * @param  array{classroom_id?: ?string, day_of_week?: int, start_time?: string, end_time?: string}  $changes
     * @return array{schedule: ClassSchedule, moved: int, kept: int, warnings: list<array<string, mixed>>}
     */
    public function update(ClassSchedule $schedule, array $changes): array
    {
        try {
            return $this->schedules->serialised(fn () => DB::connection('tenant')->transaction(
                fn () => $this->updateLocked(ClassSchedule::with('schoolClass')->whereKey($schedule->id)->lockForUpdate()->firstOrFail(), $changes),
            ));
        } catch (UniqueConstraintViolationException) {
            throw AttendanceRefused::conflict('SCHEDULE_CONFLICT', 'يوجد حصة سابقة من نفس الموعد الأسبوعي في الوقت الجديد.');
        }
    }

    /**
     * @param  array<string, mixed>  $changes
     * @return array{schedule: ClassSchedule, moved: int, kept: int, warnings: list<array<string, mixed>>}
     */
    private function updateLocked(ClassSchedule $schedule, array $changes): array
    {
        $class = $schedule->schoolClass;
        if ($class->status === 'archived') {
            throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن تعديل مواعيدها.');
        }
        $oldDay = $schedule->day_of_week;
        $old = $schedule->only(['day_of_week', 'start_time', 'end_time', 'classroom_id']);
        $schedule->fill($changes);
        if ($schedule->end_time <= $schedule->start_time) {
            throw new AttendanceRefused('INVALID_TIME_RANGE', 'وقت النهاية يجب أن يكون بعد وقت البداية.');
        }
        if (! $schedule->isDirty()) {
            return ['schedule' => $schedule, 'moved' => 0, 'kept' => 0, 'warnings' => []];
        }

        $check = $this->conflicts->detectForSchedule(
            $class, $schedule->classroom_id, $schedule->day_of_week, $schedule->start_time, $schedule->end_time,
            AcademyTime::date($schedule->effective_from),
            $schedule->effective_until ? AcademyTime::date($schedule->effective_until) : null,
            $schedule->id,
        );
        $this->refuseConflicts($check['conflicts']);
        $timeChanged = $schedule->isDirty(['day_of_week', 'start_time', 'end_time']);
        $schedule->save();

        [$movable, $kept] = $this->comingSessions($schedule);
        $moved = 0;
        foreach ($movable as $session) {
            $day = AcademyTime::local($session->starts_at)->startOfDay()->addDays($schedule->day_of_week - $oldDay);
            $startsAt = AcademyTime::at($day, $schedule->start_time);
            if ($startsAt->isPast()) {
                $kept++; // this week's new day is already behind us

                continue;
            }
            $endsAt = AcademyTime::at($day, $schedule->end_time);
            $slot = $this->conflicts->detectForSlot($class, $schedule->classroom_id, $startsAt, $endsAt, $session->id);
            $this->refuseConflicts($slot['conflicts']);
            $session->update(['starts_at' => $startsAt, 'ends_at' => $endsAt, 'classroom_id' => $schedule->classroom_id]);
            $moved++;
        }

        AuditLogger::log(action: 'class_schedule.updated', entityType: 'ClassSchedule', entityId: $schedule->id, payload: [
            'from' => $old,
            'to' => $schedule->only(['day_of_week', 'start_time', 'end_time', 'classroom_id']),
            'moved' => $moved,
            'kept' => $kept,
        ]);
        if ($timeChanged) {
            $this->notifier->weeklySlotChanged($class, sprintf('يوم %s من %s إلى %s', self::DAYS[$schedule->day_of_week], $schedule->start_time, $schedule->end_time));
        }

        return ['schedule' => $schedule, 'moved' => $moved, 'kept' => $kept, 'warnings' => $check['warnings']];
    }

    /** @return array{0: Collection<int, ClassSession>, 1: int} the untouched ones, and how many were left alone */
    private function comingSessions(ClassSchedule $schedule): array
    {
        $coming = fn () => $schedule->sessions()->where('starts_at', '>', now())->whereIn('status', ['scheduled', 'in_progress']);
        $movable = $coming()->where('status', 'scheduled')
            ->whereNull('schedule_slot_at')
            ->whereDoesntHave('attendanceRecords')
            ->whereDoesntHave('homeworkChecks')
            ->whereDoesntHave('offlineAssessments')
            ->orderBy('starts_at')
            ->lockForUpdate()
            ->get();

        return [$movable, $coming()->count() - $movable->count()];
    }

    /** @param  list<array<string, mixed>>  $conflicts */
    private function refuseConflicts(array $conflicts): void
    {
        if ($conflicts !== []) {
            throw AttendanceRefused::conflict('SCHEDULE_CONFLICT', $conflicts[0]['message'], ['conflicts' => $conflicts]);
        }
    }
}
