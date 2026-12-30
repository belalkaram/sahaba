<?php

return [
    // Public web app origin, used in links inside emails sent before any tenant exists.
    'web_url' => rtrim((string) env('WEB_APP_URL', 'http://localhost:3000'), '/'),

    /*
    | Sign-up requires proof of the email address (a mailed 6-digit code). On by default; the test suite and
    | the e2e CI job turn it off. Turn it off in production only if outgoing mail is down.
    */
    'email_verification' => (bool) env('EMAIL_VERIFICATION_REQUIRED', true),

    /*
    |--------------------------------------------------------------------------
    | Platform Admin Token (Interim — R0-1 / OD-10)
    |--------------------------------------------------------------------------
    |
    | A static bearer token used to authenticate requests to the Platform
    | Administration API endpoints (tenant CRUD, support access, audit logs).
    |
    | Set PLATFORM_ADMIN_TOKEN in .env to a long random string.
    | An empty value disables all platform routes (deny-by-default).
    |
    | This interim mechanism will be replaced by real platform_users accounts
    | with individual tokens in R1-A9.
    |
    */
    'admin_token' => env('PLATFORM_ADMIN_TOKEN', ''),

    /*
    | ADR-006 (CAP-1): seat quota enforcement (student = code). On by default; the test suite turns it off so
    | unrelated tests can create students freely, and the capacity tests turn it back on.
    */
    'capacity_enforced' => (bool) env('CAPACITY_ENFORCED', true),

    /*
    | Number that receives seat transfers from Egypt. Shown on /admin/capacity to visitors from Egypt only (OD-72);
    | the bank details of the platform's pricing are shown to everyone. Empty = not shown.
    */
    'egypt_transfer_phone' => (string) env('PLATFORM_EGYPT_TRANSFER_PHONE', '+201019033661'),

    /*
    | Sign-in / public-form rate limit (the `auth` limiter), per minute. Production keeps the defaults; only
    | the e2e CI job raises them, because its suite signs the same seeded users in from one IP many times.
    */
    'auth_rate_limit' => [
        'per_identity' => (int) env('AUTH_RATE_LIMIT_PER_IDENTITY', 10),
        'per_ip' => (int) env('AUTH_RATE_LIMIT_PER_IP', 30),
    ],

    /* General API limiter (`api`), per minute: per bearer token when signed in, per IP otherwise. */
    'api_rate_limit' => [
        'per_token' => (int) env('API_RATE_LIMIT_PER_TOKEN', 300),
        'per_ip' => (int) env('API_RATE_LIMIT_PER_IP', 60),
    ],

    /*
    | Base domain of every academy's default subdomain (`<slug>.<base>`), stored in tenant_domains when an
    | academy is provisioned. Defaults to the host of WEB_APP_URL without "www." (production:
    | sahabaplatform.com, local development: localhost). Set TENANT_SUBDOMAIN_BASE to override.
    */
    'tenant_subdomain_base' => strtolower((string) (env('TENANT_SUBDOMAIN_BASE')
        ?: preg_replace('/^www\./i', '', (string) (parse_url((string) env('WEB_APP_URL', 'http://localhost:3000'), PHP_URL_HOST) ?: 'localhost')))),
];
