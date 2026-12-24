<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\ClassSession;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * scheduled -> in_progress -> completed; cancelled only from the first two. A completed or cancelled session comes back
 * only through reopen(). Repeating a transition that already happened is not an error and has no second effect.
 */
class SessionLifecycle
{
    public function __construct(
        private readonly SessionAttendanceWindow $window,
        private readonly AttendanceRecorder $recorder,
        private readonly ScheduleConflictService $conflicts,
        private readonly ClassNotifier $notifier,
    ) {}

    public function start(ClassSession $session): ClassSession
    {
        return $this->locked($session, function (ClassSession $session) {
            if ($session->status === 'in_progress') {
                return $session;
            }
            $this->assertFrom($session, ['scheduled'], 'لا يمكن بدء حصة منتهية أو ملغاة. أعد فتحها أولاً.');
            if ($session->schoolClass?->status === 'archived') {
                throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن بدء حصصها.');
            }
            if ($this->window->hasEnded($session)) {
                throw new AttendanceRefused('SESSION_OUTSIDE_WINDOW', 'انتهى وقت هذه الحصة ولا يمكن بدؤها الآن.', extra: ['reason' => 'ended']);
            }
            $session->update(['status' => 'in_progress']);
            AuditLogger::log(action: 'session.started', entityType: 'ClassSession', entityId: $session->id, payload: ['status' => 'in_progress']);

            return $session;
        });
    }

    /** @return array{session: ClassSession, marked_absent: int} */
    public function end(ClassSession $session, ?TenantUser $actor, bool $markAbsentRemaining): array
    {
        $absent = 0;
        $session = $this->locked($session, function (ClassSession $session) use ($actor, $markAbsentRemaining, &$absent) {
            if ($session->status === 'completed') {
                return $session;
            }
            $this->assertFrom($session, ['scheduled', 'in_progress'], 'لا يمكن إنهاء حصة ملغاة.');
            if ($session->status === 'scheduled' && $session->starts_at?->isFuture()) {
                throw AttendanceRefused::conflict('SESSION_NOT_STARTED', 'لم تبدأ الحصة بعد. ابدأها أو ألغِها.');
            }

            $session->update(['status' => 'completed', 'ends_at' => $session->ends_at ?? now(), 'reopened_until' => null]);
            if ($markAbsentRemaining && $session->schoolClass) {
                $absent = $this->recorder->recordAbsences($session, $actor);
            }
            AuditLogger::log(
                action: $actor ? 'session.ended' : 'session.auto_ended',
                entityType: 'ClassSession',
                entityId: $session->id,
                payload: ['status' => 'completed', 'marked_absent_count' => $absent],
            );

            return $session;
        });

        return ['session' => $session, 'marked_absent' => $absent];
    }

    public function cancel(ClassSession $session): ClassSession
    {
        return $this->locked($session, function (ClassSession $session) {
            if ($session->status === 'cancelled') {
                return $session;
            }
            $this->assertFrom($session, ['scheduled', 'in_progress'], 'لا يمكن إلغاء حصة منتهية.');
            $session->update(['status' => 'cancelled']);
            AuditLogger::log(action: 'session.cancelled', entityType: 'ClassSession', entityId: $session->id, payload: ['status' => 'cancelled']);
            $this->notifier->sessionCancelled($session);

            return $session;
        });
    }

    /** Back to scheduled (still ahead) or in_progress. Past its time, it stays open for $minutes. Attendance is untouched. */
    public function reopen(ClassSession $session, string $reason, ?int $minutes = null): ClassSession
    {
        return $this->locked($session, function (ClassSession $session) use ($reason, $minutes) {
            $this->assertFrom($session, ['completed', 'cancelled'], 'الحصة مفتوحة بالفعل.');
            $class = $session->schoolClass;
            if ($class?->status === 'archived') {
                throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن إعادة فتح حصصها.');
            }

            $from = $session->status;
            $ahead = $session->starts_at?->isFuture() ?? false;
            if ($from === 'cancelled' && $ahead && $class) {
                $check = $this->conflicts->detectForSlot($class, $session->classroom_id, $session->starts_at, $session->ends_at, $session->id);
                if ($check['conflicts'] !== []) {
                    throw AttendanceRefused::conflict('SCHEDULE_CONFLICT', $check['conflicts'][0]['message'], ['conflicts' => $check['conflicts']]);
                }
            }

            $session->fill(['status' => $ahead ? 'scheduled' : 'in_progress', 'reopened_until' => null]);
            if ($this->window->hasEnded($session)) {
                $session->reopened_until = now()->addMinutes($minutes ?? (int) config('attendance.reopen_minutes'));
            }
            $session->save();
            AuditLogger::log(action: 'session.reopened', entityType: 'ClassSession', entityId: $session->id, payload: [
                'from' => $from,
                'status' => $session->status,
                'reason' => $reason,
                'reopened_until' => $session->reopened_until?->toIso8601String(),
            ]);
            if ($from === 'cancelled' && $ahead) {
                $this->notifier->sessionScheduled($session);
            }

            return $session;
        });
    }

    /** @param  callable(ClassSession): ClassSession  $transition */
    private function locked(ClassSession $session, callable $transition): ClassSession
    {
        return DB::connection('tenant')->transaction(fn () => $transition(
            ClassSession::with('schoolClass')->whereKey($session->id)->lockForUpdate()->firstOrFail(),
        ));
    }

    /** @param  list<string>  $allowed */
    private function assertFrom(ClassSession $session, array $allowed, string $message): void
    {
        if (! in_array($session->status, $allowed, true)) {
            throw AttendanceRefused::conflict('SESSION_STATE_INVALID', $message, ['status' => $session->status]);
        }
    }
}
