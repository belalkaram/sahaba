<?php

namespace App\Domain\Identity\Otp;

/**
 * ADR-003 decision 2: the one-time code is delivered over WhatsApp by a gateway the owner supplies later.
 * Platform-level (no tenant), so the tenant `MessagingChannel` is not reused. AGENTS §3: provider behind an interface.
 */
interface OtpSender
{
    /** @param array<string, mixed> $context purpose etc., for logs only (never the code) */
    public function send(string $phone, string $code, array $context = []): OtpSendResult;
}
