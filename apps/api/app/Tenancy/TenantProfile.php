<?php

namespace App\Tenancy;

use App\Models\Tenant;

/**
 * Read-only view of `config/tenant_profiles.php` for one tenant type (ADR-002, ADR-012).
 *
 * Unknown types fall back to the strictest school rules (parent required, no forced modules),
 * so a missing config entry never relaxes a requirement.
 */
final class TenantProfile
{
    public const CONTENT_CREATOR = 'content_creator';

    public static function types(): array
    {
        return array_keys(config('tenant_profiles.types', []));
    }

    public static function exists(?string $type): bool
    {
        return $type !== null && config("tenant_profiles.types.{$type}") !== null;
    }

    public static function parentRequired(?string $type): bool
    {
        return (bool) config("tenant_profiles.types.{$type}.parent_required", true);
    }

    public static function learnerProfile(?string $type): string
    {
        return (string) config("tenant_profiles.types.{$type}.learner_profile", 'school');
    }

    /** @return string[] */
    public static function allowedServices(?string $type): array
    {
        return config("tenant_profiles.types.{$type}.allowed_services", ['online', 'offline']);
    }

    /** @return string[] */
    public static function defaultServices(?string $type): array
    {
        return config("tenant_profiles.types.{$type}.default_services", ['online', 'offline']);
    }

    /** @return string[] */
    public static function forcedDisabledModules(?string $type): array
    {
        return config("tenant_profiles.types.{$type}.forced_disabled_modules", []);
    }

    /**
     * Remove the modules this type may never enable.
     *
     * @param  string[]  $modules
     * @return string[]
     */
    public static function filterModules(?string $type, array $modules): array
    {
        return array_values(array_diff($modules, self::forcedDisabledModules($type)));
    }

    public static function forTenant(Tenant $tenant): array
    {
        return [
            'parent_required' => self::parentRequired($tenant->type),
            'learner_profile' => self::learnerProfile($tenant->type),
            'labels' => config("tenant_profiles.types.{$tenant->type}.labels", []),
        ];
    }

    /** The type of the tenant in the current request context (null outside a tenant). */
    public static function currentType(): ?string
    {
        return app(TenantContext::class)->getTenant()?->type;
    }

    public static function isCreator(?string $type): bool
    {
        return $type === self::CONTENT_CREATOR;
    }
}
