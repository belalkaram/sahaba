<?php

namespace App\Domain\Attendance\Services;

use App\Models\ClassSession;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Closes the current tenant's sessions whose attendance time is over (end plus grace). */
class DueSessionCloser
{
    private const BATCH = 200;

    public function __construct(
        private readonly SessionAttendanceWindow $window,
        private readonly SessionLifecycle $lifecycle,
    ) {}

    /** @return int sessions closed */
    public function run(): int
    {
        $closed = 0;
        // chunkById: closing a row takes it out of the filter, and an offset would then skip the next one.
        ClassSession::with('schoolClass')
            ->whereIn('status', ['scheduled', 'in_progress'])
            ->where('starts_at', '<', now())
            ->chunkById(self::BATCH, function ($sessions) use (&$closed) {
                foreach ($sessions as $session) {
                    if (! $this->window->hasEnded($session)) {
                        continue;
                    }
                    try {
                        $this->lifecycle->end($session, null, $this->marksAbsences($session));
                        $closed++;
                    } catch (Throwable $e) {
                        Log::warning('Auto-closing a session failed', ['session_id' => $session->id, 'error' => $e->getMessage()]);
                    }
                }
            });

        return $closed;
    }

    /** Not for an archived class, nor for sessions forgotten long ago: their parents should not hear about them today. */
    private function marksAbsences(ClassSession $session): bool
    {
        return $session->schoolClass?->status !== 'archived'
            && $this->window->closesAt($session)->gt(now()->subHours((int) config('attendance.auto_absent_within_hours')));
    }
}
