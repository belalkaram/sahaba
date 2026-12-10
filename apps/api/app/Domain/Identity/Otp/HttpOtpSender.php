<?php

namespace App\Domain\Identity\Otp;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Slot for the owner's own WhatsApp gateway. Contract (adjust here when the service exists):
 * POST {OTP_GATEWAY_URL}  Authorization: Bearer {OTP_GATEWAY_TOKEN}  JSON {"phone": "05…", "code": "123456"}  → 2xx = sent.
 * Empty URL or token = not configured = nothing is sent.
 */
class HttpOtpSender implements OtpSender
{
    public function __construct(private readonly string $url, private readonly string $token) {}

    public function send(string $phone, string $code, array $context = []): OtpSendResult
    {
        if ($this->url === '' || $this->token === '') {
            return OtpSendResult::failed('otp_gateway_not_configured');
        }

        try {
            $response = Http::withToken($this->token)->timeout(10)->acceptJson()->post($this->url, ['phone' => $phone, 'code' => $code]);
        } catch (Throwable $e) {
            Log::warning('identity.otp gateway error', ['exception' => $e::class]);

            return OtpSendResult::failed('otp_gateway_unreachable');
        }

        return $response->successful() ? OtpSendResult::sent() : OtpSendResult::failed('otp_gateway_rejected');
    }
}
