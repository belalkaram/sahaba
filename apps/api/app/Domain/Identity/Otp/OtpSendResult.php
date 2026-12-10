<?php

namespace App\Domain\Identity\Otp;

final class OtpSendResult
{
    private function __construct(public readonly bool $ok, public readonly ?string $error = null) {}

    public static function sent(): self
    {
        return new self(true);
    }

    public static function failed(string $reason): self
    {
        return new self(false, $reason);
    }
}
