<?php

namespace App\Domain\Identity\Otp;

use Illuminate\Support\Facades\Log;

/** Development/testing only. Fails closed elsewhere: a code nobody can receive must not be issued. */
class LogOtpSender implements OtpSender
{
    public function send(string $phone, string $code, array $context = []): OtpSendResult
    {
        if (! app()->environment(['local', 'testing'])) {
            return OtpSendResult::failed('otp_gateway_not_configured');
        }

        Log::info('identity.otp (dev only)', ['phone' => $phone, 'code' => $code] + $context);

        return OtpSendResult::sent();
    }
}
