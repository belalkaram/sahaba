<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\ClassSession;
use App\Support\Audit\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/** Moves one session that has not started, when the new time is free, and tells the class. */
class SessionRescheduler
{
    public function __construct(
        private readonly RecurringScheduleService $schedules,
        private readonly ScheduleConflictService $conflicts,
        private readonly ClassNotifier $notifier,
    ) {}

    /** Without an end, the session keeps its length. */
    public function move(ClassSession $session, CarbonImmutable $startsAt, ?CarbonImmutable $endsAt, ?string $classroomId): ClassSession
    {
        try {
            return $this->schedules->serialised(fn () => DB::connection('tenant')->transaction(
                fn () => $this->moveLocked(ClassSession::with('schoolClass')->whereKey($session->id)->lockForUpdate()->firstOrFail(), $startsAt, $endsAt, $classroomId),
            ));
        } catch (UniqueConstraintViolationException) {
            throw AttendanceRefused::conflict('SCHEDULE_CONFLICT', 'يوجد حصة من نفس الموعد الأسبوعي في هذا الوقت.');
        }
    }

    private function moveLocked(ClassSession $session, CarbonImmutable $startsAt, ?CarbonImmutable $endsAt, ?string $classroomId): ClassSession
    {
        if ($session->status !== 'scheduled' || $session->attendanceRecords()->exists()) {
            throw AttendanceRefused::conflict('SESSION_STATE_INVALID', 'يمكن نقل الحصص المجدولة التي لم تبدأ ولم يُسجَّل حضورها فقط.', ['status' => $session->status]);
        }
        if ($startsAt->isPast()) {
            throw new AttendanceRefused('SESSION_IN_PAST', 'الموعد الجديد لازم يكون في المستقبل.');
        }
        if ($endsAt === null && $session->ends_at) {
            $endsAt = $startsAt->addSeconds((int) abs($session->starts_at->diffInSeconds($session->ends_at)));
        }

        $old = ['starts_at' => $session->starts_at->toIso8601String(), 'classroom_id' => $session->classroom_id];
        if ($session->starts_at->eq($startsAt) && $session->classroom_id === $classroomId && $session->ends_at?->getTimestamp() === $endsAt?->getTimestamp()) {
            return $session;
        }
        $check = $this->conflicts->detectForSlot($session->schoolClass, $classroomId, $startsAt, $endsAt, $session->id);
        if ($check['conflicts'] !== []) {
            throw AttendanceRefused::conflict('SCHEDULE_CONFLICT', $check['conflicts'][0]['message'], ['conflicts' => $check['conflicts']]);
        }

        $session->update([
            'schedule_slot_at' => $session->schedule_id ? ($session->schedule_slot_at ?? $session->starts_at) : null,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'classroom_id' => $classroomId,
        ]);
        AuditLogger::log(action: 'session.rescheduled', entityType: 'ClassSession', entityId: $session->id, payload: [
            'from' => $old,
            'to' => ['starts_at' => $startsAt->toIso8601String(), 'classroom_id' => $classroomId],
        ]);
        $this->notifier->sessionMoved($session);

        return $session;
    }
}
