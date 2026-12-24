<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\ClassSession;
use App\Tenancy\TenantContext;
use Carbon\CarbonImmutable;

/**
 * The one rule for when a session accepts attendance, whatever the way it is recorded (by hand, in bulk or by scan).
 *
 * - From the start minus the grace period, until the end plus it. No end time: config `attendance.open_ended_hours`.
 * - `open` timing: no lower limit, but a session that has ended refuses like any other.
 * - A reopened session accepts attendance until `reopened_until`.
 * - Never on a completed or cancelled session, nor in an archived class.
 */
class SessionAttendanceWindow
{
    public function __construct(private readonly TenantContext $context) {}

    public function graceMinutes(ClassSession $session): int
    {
        return (int) ($session->grace_period_minutes
            ?? $this->context->getTenant()?->brand_settings['attendance_grace_minutes']
            ?? config('attendance.default_grace_minutes'));
    }

    /** Null: open from any time (`open` timing). */
    public function opensAt(ClassSession $session): ?CarbonImmutable
    {
        if ($session->timing_mode === 'open' || ! $session->starts_at) {
            return null;
        }

        return CarbonImmutable::instance($session->starts_at)->subMinutes($this->graceMinutes($session));
    }

    public function closesAt(ClassSession $session): CarbonImmutable
    {
        $closes = $session->ends_at
            ? CarbonImmutable::instance($session->ends_at)->addMinutes($this->graceMinutes($session))
            : CarbonImmutable::instance($session->starts_at ?? $session->created_at ?? now())->addHours((int) config('attendance.open_ended_hours'));

        return $session->reopened_until && $session->reopened_until->gt($closes)
            ? CarbonImmutable::instance($session->reopened_until)
            : $closes;
    }

    public function hasEnded(ClassSession $session): bool
    {
        return now()->gt($this->closesAt($session));
    }

    /** Why attendance cannot be recorded now, or null when it can. */
    public function refusal(ClassSession $session): ?AttendanceRefused
    {
        if (in_array($session->status, ['completed', 'cancelled'], true)) {
            return new AttendanceRefused('SESSION_CLOSED', 'الحصة منتهية أو ملغاة ولا يمكن تسجيل الحضور بها.', extra: ['status' => $session->status]);
        }
        if ($session->schoolClass?->status === 'archived') {
            return new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن تسجيل الحضور بها.');
        }

        $opens = $this->opensAt($session);
        $early = $opens !== null && now()->lt($opens);
        if (! $early && ! $this->hasEnded($session)) {
            return null;
        }

        return new AttendanceRefused(
            'SESSION_OUTSIDE_WINDOW',
            $early ? 'لم يبدأ وقت تسجيل حضور هذه الحصة بعد.' : 'انتهى وقت تسجيل حضور هذه الحصة. التعديل يكون من «تصحيح الحضور».',
            extra: [
                'reason' => $early ? 'not_started' : 'ended',
                'window_start' => $opens?->toIso8601String(),
                'window_end' => $this->closesAt($session)->toIso8601String(),
            ],
        );
    }

    /** @throws AttendanceRefused */
    public function assertOpen(ClassSession $session): void
    {
        $refusal = $this->refusal($session);
        if ($refusal) {
            throw $refusal;
        }
    }

    /** @return array{open: bool, code: ?string, reason: ?string, message: ?string, opens_at: ?string, closes_at: string} for the screens */
    public function describe(ClassSession $session): array
    {
        $refusal = $this->refusal($session);

        return [
            'open' => $refusal === null,
            'code' => $refusal?->getErrorCode(),
            'reason' => $refusal?->getExtra()['reason'] ?? null,
            'message' => $refusal?->getMessage(),
            'opens_at' => $this->opensAt($session)?->toIso8601String(),
            'closes_at' => $this->closesAt($session)->toIso8601String(),
        ];
    }
}
