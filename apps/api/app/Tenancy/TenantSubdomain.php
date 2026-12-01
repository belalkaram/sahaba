<?php

namespace App\Tenancy;

/**
 * The default subdomain an academy gets at provisioning time: `<slug>.<platform.tenant_subdomain_base>`.
 * One place for it, so no code path hard-codes a development host such as `.localhost`.
 */
final class TenantSubdomain
{
    public static function base(): string
    {
        $base = trim((string) config('platform.tenant_subdomain_base', ''), '.');

        return $base !== '' ? $base : 'localhost';
    }

    public static function for(string $slug): string
    {
        return strtolower($slug).'.'.self::base();
    }
}
