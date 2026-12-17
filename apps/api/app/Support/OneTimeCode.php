<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * A 6-digit code mailed to a person: kept in the cache as a keyed hash, one resend a minute,
 * gone after a few wrong tries or when it is used.
 */
class OneTimeCode
{
    public const TTL_MINUTES = 10;

    public const RESEND_COOLDOWN_SECONDS = 60;

    private const MAX_ATTEMPTS = 5;

    /** The new code, or null when one was issued for this subject less than a minute ago. */
    public function issue(string $subject): ?string
    {
        if (! Cache::add($this->key('cooldown', $subject), 1, self::RESEND_COOLDOWN_SECONDS)) {
            return null;
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put($this->key('code', $subject), [
            'hash' => $this->hash($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes(self::TTL_MINUTES)->getTimestamp(),
        ], now()->addMinutes(self::TTL_MINUTES));

        return $code;
    }

    /** Takes back a code that could not be delivered, so the person can ask again at once. */
    public function revoke(string $subject): void
    {
        Cache::forget($this->key('cooldown', $subject));
        Cache::forget($this->key('code', $subject));
    }

    /** True once for the right code; false when wrong, expired or tried too often. */
    public function redeem(string $subject, string $code): bool
    {
        $key = $this->key('code', $subject);

        return Cache::lock($key.':lock', 10)->block(5, function () use ($key, $code) {
            $entry = Cache::get($key);
            if (! $entry) {
                return false;
            }

            if (hash_equals($entry['hash'], $this->hash($code))) {
                Cache::forget($key);

                return true;
            }

            $entry['attempts']++;
            if ($entry['attempts'] >= self::MAX_ATTEMPTS) {
                Cache::forget($key);
            } else {
                Cache::put($key, $entry, max(1, $entry['expires_at'] - now()->getTimestamp()));
            }

            return false;
        });
    }

    private function hash(string $value): string
    {
        return hash_hmac('sha256', $value, (string) config('app.key'));
    }

    private function key(string $kind, string $subject): string
    {
        return "one-time-code:{$kind}:".$this->hash($subject);
    }
}
