<?php

namespace App\Domain\Identity\Services;

use App\Jobs\SendNotificationEmail;
use App\Support\OneTimeCode;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Proves that a person owns an email address before an account or application is created with it.
 * A 6-digit code is mailed; the right code is traded for a short-lived token that the sign-up form sends back.
 * Nothing is stored in a database table: codes and tokens live in the cache, hashed, and expire on their own.
 */
class EmailVerificationService
{
    public const CODE_TTL_MINUTES = OneTimeCode::TTL_MINUTES;

    public const TOKEN_TTL_MINUTES = 60;

    public const RESEND_COOLDOWN_SECONDS = OneTimeCode::RESEND_COOLDOWN_SECONDS;

    public function __construct(private readonly OneTimeCode $codes) {}

    public static function required(): bool
    {
        return (bool) config('platform.email_verification');
    }

    /** @return 'sent'|'cooldown'|'failed' */
    public function sendCode(string $email): string
    {
        $email = $this->normalize($email);
        if (app()->isProduction() && in_array(config('mail.mailers.'.config('mail.default').'.transport', config('mail.default')), ['log', 'array'], true)) {
            // A log mailer "succeeds" without delivering: the person would wait for a code that never comes.
            Log::error('email_verification.mailer_not_deliverable', ['mailer' => config('mail.default')]);

            return 'failed';
        }

        $code = $this->codes->issue('signup:'.$email);
        if ($code === null) {
            return 'cooldown';
        }

        try {
            // Sent in the request, not queued: the person is waiting and must hear about a failure.
            SendNotificationEmail::dispatchSync(
                $email,
                '',
                AccountMailer::PLATFORM,
                'رمز تأكيد الإيميل',
                'اكتب الرمز ده في صفحة التسجيل. الرمز صالح لمدة '.self::CODE_TTL_MINUTES.' دقايق. لو ما طلبتوش، تجاهل الرسالة.',
                code: $code,
            );
        } catch (Throwable $e) {
            // Neither the address nor the code goes to the log.
            Log::warning('email_verification.send_failed', ['exception' => $e::class]);
            $this->codes->revoke('signup:'.$email);

            return 'failed';
        }

        return 'sent';
    }

    /** The token for a correct code, or null (wrong, expired or too many tries). */
    public function confirm(string $email, string $code): ?string
    {
        $email = $this->normalize($email);
        if (! $this->codes->redeem('signup:'.$email, $code)) {
            return null;
        }

        $token = Str::random(40);
        Cache::put($this->tokenKey($token), $email, now()->addMinutes(self::TOKEN_TTL_MINUTES));

        return $token;
    }

    /** Refuses the sign-up (422 on `email_token`) unless the token proves this address. No-op when switched off. */
    public function assertVerified(string $email, mixed $token): void
    {
        if (! self::required()) {
            return;
        }

        if (! is_string($token) || $token === '' || Cache::get($this->tokenKey($token)) !== $this->normalize($email)) {
            throw ValidationException::withMessages(['email_token' => ['أكّد الإيميل برمز التحقق الأول.']]);
        }
    }

    /** Call after the account or application was created: a token is good for one sign-up. */
    public function consume(mixed $token): void
    {
        if (is_string($token) && $token !== '') {
            Cache::forget($this->tokenKey($token));
        }
    }

    private function normalize(string $email): string
    {
        return strtolower(trim($email));
    }

    private function tokenKey(string $token): string
    {
        return 'email-verify:token:'.hash('sha256', $token);
    }
}
