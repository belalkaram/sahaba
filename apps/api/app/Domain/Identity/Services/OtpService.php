<?php

namespace App\Domain\Identity\Services;

use App\Domain\Identity\Otp\OtpSender;
use App\Models\IdentityOtp;
use Illuminate\Support\Facades\DB;

/**
 * ADR-003: issue and check one-time codes for a verified phone. The code is never stored in clear
 * (keyed hash), lives `ttl_seconds`, accepts `max_attempts` guesses and works once.
 */
class OtpService
{
    public const SENT = 'sent';

    public const THROTTLED = 'throttled';

    public const UNAVAILABLE = 'unavailable';

    public function __construct(private readonly OtpSender $sender) {}

    /** @return self::SENT|self::THROTTLED|self::UNAVAILABLE */
    public function issue(string $phone, string $purpose = 'login'): string
    {
        $cooldown = (int) config('identity.otp.resend_cooldown_seconds', 60);
        $recent = IdentityOtp::where('phone', $phone)->where('created_at', '>', now()->subSeconds($cooldown))->exists();
        if ($recent) {
            return self::THROTTLED;
        }

        $length = (int) config('identity.otp.length', 6);
        $code = str_pad((string) random_int(0, (10 ** $length) - 1), $length, '0', STR_PAD_LEFT);

        $otp = IdentityOtp::create([
            'phone' => $phone,
            'code_hash' => $this->hash($phone, $code),
            'expires_at' => now()->addSeconds((int) config('identity.otp.ttl_seconds', 300)),
            'attempts' => 0,
            'created_at' => now(),
        ]);

        $result = $this->sender->send($phone, $code, ['purpose' => $purpose]);
        if (! $result->ok) {
            $otp->update(['consumed_at' => now()]); // nobody received it: it must not stay usable
            report(new \RuntimeException('Identity OTP not delivered: '.$result->error));

            return self::UNAVAILABLE;
        }

        return self::SENT;
    }

    public function verify(string $phone, string $code): bool
    {
        return DB::transaction(function () use ($phone, $code) {
            $otp = IdentityOtp::where('phone', $phone)
                ->whereNull('consumed_at')
                ->where('expires_at', '>', now())
                ->orderByDesc('created_at')
                ->lockForUpdate()
                ->first();

            if (! $otp || $otp->attempts >= (int) config('identity.otp.max_attempts', 5)) {
                return false;
            }

            $otp->increment('attempts');
            if (! hash_equals($otp->code_hash, $this->hash($phone, $code))) {
                return false;
            }

            $otp->update(['consumed_at' => now()]);

            return true;
        });
    }

    private function hash(string $phone, string $code): string
    {
        return hash_hmac('sha256', $phone.'|'.$code, (string) config('app.key'));
    }
}
