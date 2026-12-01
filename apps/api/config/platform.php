<?php

return [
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
    | Base domain of every academy's default subdomain (`<slug>.<base>`), stored in tenant_domains when an
    | academy is provisioned. Defaults to the host of WEB_APP_URL without "www." (production:
    | sahabaplatform.com, local development: localhost). Set TENANT_SUBDOMAIN_BASE to override.
    */
    'tenant_subdomain_base' => strtolower((string) (env('TENANT_SUBDOMAIN_BASE')
        ?: preg_replace('/^www\./i', '', (string) (parse_url((string) env('WEB_APP_URL', 'http://localhost:3000'), PHP_URL_HOST) ?: 'localhost')))),
];
