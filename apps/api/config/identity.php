<?php

/*
|--------------------------------------------------------------------------
| Global identity and workspace switcher (ADR-003, OD-25, G-11)
|--------------------------------------------------------------------------
| The feature is built but CLOSED: every /identity/* route answers 404 until IDENTITY_ENABLED=true.
| The OTP goes over WhatsApp only, through an `OtpSender` the owner supplies later:
|   OTP_DRIVER=log   development/testing only (writes the code to the log; refuses elsewhere)
|   OTP_DRIVER=http  the owner's own gateway: OTP_GATEWAY_URL + OTP_GATEWAY_TOKEN (empty for now)
*/
return [
    'enabled' => (bool) env('IDENTITY_ENABLED', false),

    'otp' => [
        'driver' => env('OTP_DRIVER', 'log'),
        'gateway_url' => env('OTP_GATEWAY_URL', ''),
        'gateway_token' => env('OTP_GATEWAY_TOKEN', ''),
        'length' => 6,
        'ttl_seconds' => 300,
        'max_attempts' => 5,
        'resend_cooldown_seconds' => 60,
    ],

    // Lifetime of the platform-level session (it only lists workspaces; each workspace gets its own tenant token).
    'session_minutes' => (int) env('IDENTITY_SESSION_MINUTES', 60),
    'workspace_token_minutes' => (int) env('IDENTITY_WORKSPACE_TOKEN_MINUTES', 480),
];
