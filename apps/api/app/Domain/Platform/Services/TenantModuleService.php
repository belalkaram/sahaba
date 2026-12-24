<?php

namespace App\Domain\Platform\Services;

use App\Models\Tenant;
use App\Models\TenantFeature;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * DAC-1: which modules an organization has. The catalog (`authorization.modules`) is defined in code;
 * the database only stores on/off per tenant (`tenant_features`).
 */
class TenantModuleService
{
    /** Always on: users, roles and settings live here. */
    public const LOCKED_MODULE = 'core';

    public const REQUIRED_BY_AUTH_MODE = 'MODULE_REQUIRED_BY_AUTH_MODE';

    public const CREDENTIALS_REQUIRED_MESSAGE = 'لا يمكن قفل وحدة أكواد الدخول لأن الدخول في هذه المؤسسة بالكود فقط. غيّر طريقة الدخول أولاً.';

    public const COUPON_NEEDS_CREDENTIALS_MESSAGE = 'لا يمكن جعل الدخول بالكود فقط لأن وحدة أكواد الدخول مقفولة في هذه المؤسسة. فعّل الوحدة أولاً.';

    /** @return string[] */
    public static function keys(): array
    {
        return array_keys(config('authorization.modules', []));
    }

    /** @return list<array{key: string, label: string, description: string, locked: bool, disallowed_types: string[]}> */
    public function catalog(): array
    {
        return array_map(fn (string $key) => [
            'key' => $key,
            'label' => (string) config("authorization.modules.{$key}.label"),
            'description' => (string) config("authorization.modules.{$key}.description"),
            'locked' => $key === self::LOCKED_MODULE,
            'disallowed_types' => array_values(array_filter(
                TenantProfile::types(),
                fn (string $type) => in_array($key, TenantProfile::forcedDisabledModules($type), true)
            )),
        ], self::keys());
    }

    /**
     * An unknown name would be ignored silently, so the caller would believe something changed.
     *
     * @param  string[]  $modules
     *
     * @throws ValidationException
     */
    public static function assertKnown(array $modules): void
    {
        $unknown = array_diff($modules, self::keys());
        if ($unknown) {
            throw ValidationException::withMessages([
                'modules' => ['وحدات غير معروفة: '.implode(', ', array_unique($unknown))],
            ]);
        }
    }

    /**
     * Switch the listed modules on and every other catalog module off, all or nothing.
     *
     * @param  string[]  $modules
     *
     * @throws ValidationException unknown module, or one this tenant type may never enable
     * @throws \DomainException self::REQUIRED_BY_AUTH_MODE
     */
    public function update(string $tenantId, array $modules): Tenant
    {
        self::assertKnown($modules);

        [$tenant, $before, $after] = DB::transaction(function () use ($tenantId, $modules) {
            $tenant = Tenant::whereKey($tenantId)->lockForUpdate()->firstOrFail();

            $forced = array_intersect($modules, TenantProfile::forcedDisabledModules($tenant->type));
            if ($forced) {
                throw ValidationException::withMessages([
                    'modules' => ['لا يمكن تفعيل هذه الوحدات لهذا النوع من الحسابات: '.implode(', ', $forced)],
                ]);
            }

            $before = $this->enabled($tenant);
            $after = array_values(array_intersect(self::keys(), [self::LOCKED_MODULE, ...$modules]));

            if ($tenant->auth_mode === 'coupon' && in_array('credentials', array_diff($before, $after), true)) {
                throw new \DomainException(self::REQUIRED_BY_AUTH_MODE);
            }

            foreach (self::keys() as $key) {
                TenantFeature::updateOrCreate(
                    ['tenant_id' => $tenant->id, 'feature_key' => $key],
                    ['enabled' => in_array($key, $after, true)]
                );
            }

            return [$tenant, $before, $after];
        });

        AuditLogger::log(
            action: 'tenant.modules_updated',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: ['before' => $before, 'after' => $after],
            actorType: 'platform_admin'
        );

        return $tenant;
    }

    /** Sign-in by code only needs the module that issues the codes. Saving an unchanged mode is never refused. */
    public function allowsAuthMode(Tenant $tenant, ?string $authMode): bool
    {
        return $authMode !== 'coupon' || $tenant->auth_mode === 'coupon' || $tenant->hasFeature('credentials');
    }

    /** @return string[] */
    private function enabled(Tenant $tenant): array
    {
        return array_values(array_filter(self::keys(), fn (string $key) => $tenant->featureEnabled($key)));
    }
}
