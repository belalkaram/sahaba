<?php

namespace App\Tenancy;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Platform\Capacity\TenantCapacityService;
use App\Domain\Platform\Services\TenantLandingService;
use App\Domain\Platform\Services\TenantModuleService;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantFeature;
use App\Models\TenantLandingSettings;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class TenantProvisioningService
{
    public function __construct(
        protected TenantDatabaseManager $dbManager,
        protected RoleSynchronizer $roleSynchronizer
    ) {}

    /**
     * Provision a complete tenant: control records + DB migration + roles sync + owner user + modules.
     * Guaranteed atomic rollback on any failure.
     */
    public function provision(array $data, string $actorType = 'platform_admin', ?string $actorId = null): Tenant
    {
        // 1. Validate slug uniqueness
        $slug = strtolower(trim($data['slug']));
        if (Tenant::where('slug', $slug)->exists()) {
            throw ValidationException::withMessages(['slug' => ['اسم النطاق (slug) مستخدم بالفعل.']]);
        }

        TenantModuleService::assertKnown($data['modules'] ?? []);

        // No account has this code, so a schema with its name holds the data of an old one. Never open it to a new
        // owner, and never drop it as part of a failed creation (checked before the try/cleanup below).
        if ($this->dbManager->schemaExists($this->dbManager->schemaName('tenant_'.$slug))) {
            throw ValidationException::withMessages(['slug' => ['يوجد بيانات قديمة محفوظة بهذا الكود، اختر كوداً آخر.']]);
        }

        $tenant = null;

        try {
            // 2. Create control records
            DB::beginTransaction();

            $type = $data['type'] ?? 'individual_teacher';
            $organizationKind = $type === 'organization'
                ? ($data['organization_kind'] ?? $data['brand_settings']['organization_kind'] ?? 'center')
                : null;

            $city = $data['city'] ?? $data['brand_settings']['city'] ?? null;
            $contactPhone = $data['contact_phone'] ?? $data['owner']['phone'] ?? null;
            $onboardingSource = $data['onboarding_source'] ?? ($actorType === 'self_registration' ? 'landing' : 'direct');

            $brandSettings = $data['brand_settings'] ?? [];
            if ($organizationKind) {
                $brandSettings['organization_kind'] = $organizationKind;
            }
            if ($city) {
                $brandSettings['city'] = $city;
            }

            $tenant = Tenant::create([
                'name' => $data['name'],
                'slug' => $slug,
                'type' => $type,
                'organization_kind' => $organizationKind,
                'city' => $city,
                'contact_phone' => $contactPhone,
                'onboarding_source' => $onboardingSource,
                'auth_mode' => $data['auth_mode'] ?? 'hybrid',
                // ADR-006: new academies start with the platform default seat quota.
                'seat_quota' => TenantCapacityService::defaultQuota(),
                'status' => 'active',
                'logo_url' => $data['logo_url'] ?? null,
                'primary_color' => $data['primary_color'] ?? null,
                'secondary_color' => $data['secondary_color'] ?? null,
                'brand_tagline' => $data['brand_tagline'] ?? null,
                'brand_settings' => ! empty($brandSettings) ? $brandSettings : null,
            ]);

            TenantDatabase::create([
                'tenant_id' => $tenant->id,
                'connection_identifier' => 'tenant_'.$slug,
                'status' => 'ready',
            ]);

            $defaultDomain = TenantSubdomain::for($slug);

            TenantDomain::create([
                'tenant_id' => $tenant->id,
                'domain' => $defaultDomain,
                'type' => 'subdomain',
                'active' => true,
            ]);

            if (! empty($data['domain'])) {
                $customDomain = strtolower(trim($data['domain']));
                if ($customDomain !== $defaultDomain) {
                    TenantDomain::create([
                        'tenant_id' => $tenant->id,
                        'domain' => $customDomain,
                        'type' => 'custom',
                        'active' => true,
                    ]);
                }
            }

            // Save requested modules (or derived from OD-31 services)
            // ADR-012: a type may restrict its services (a content creator is online only).
            $services = ! empty($data['services']) && is_array($data['services'])
                ? $data['services']
                : (TenantProfile::isCreator($type) ? TenantProfile::defaultServices($type) : null);
            if ($services !== null && array_diff($services, TenantProfile::allowedServices($type))) {
                throw ValidationException::withMessages(['services' => ['هذه الخدمة غير متاحة لهذا النوع من الحسابات.']]);
            }

            if ($services !== null) {
                $resolvedModules = config('tenant_profiles.services.core.modules', []);
                foreach ($services as $serviceKey) {
                    $svcModules = config("tenant_profiles.services.{$serviceKey}.modules", []);
                    $resolvedModules = array_merge($resolvedModules, $svcModules);
                }
                $enabledModules = array_values(array_unique($resolvedModules));
            } else {
                $enabledModules = $data['modules'] ?? array_keys(config('authorization.modules', []));
            }

            // ADR-012: modules this type may never enable (creator: offline, parents, credentials).
            $enabledModules = TenantProfile::filterModules($type, $enabledModules);

            $allModulesToRecord = array_values(array_unique(array_merge(
                array_keys(config('authorization.modules', [])),
                $enabledModules
            )));

            foreach ($allModulesToRecord as $moduleKey) {
                TenantFeature::create([
                    'tenant_id' => $tenant->id,
                    'feature_key' => $moduleKey,
                    'enabled' => in_array($moduleKey, $enabledModules, true),
                ]);
            }

            DB::commit();

            // 3. Migrate tenant DB
            $this->dbManager->migrateTenant($tenant);

            // 4. Synchronize standard system roles for this archetype (OD-24)
            $this->dbManager->configureConnection($tenant);
            app(TenantContext::class)->setTenant($tenant);
            $allowedRoles = config("tenant_profiles.types.{$type}.roles");
            $this->roleSynchronizer->sync($allowedRoles, $type);

            // 5. Create Owner user in tenant DB if owner details provided
            if (! empty($data['owner'])) {
                $ownerData = $data['owner'];
                $ownerUser = TenantUser::create([
                    'name' => $ownerData['name'],
                    'email' => isset($ownerData['email']) ? strtolower(trim($ownerData['email'])) : null,
                    'phone' => $ownerData['phone'] ?? null,
                    'password' => $ownerData['password'],
                    'type' => 'staff',
                    'status' => 'active',
                ]);

                $staff = Staff::create([
                    'user_id' => $ownerUser->id,
                    'staff_type' => $type === 'organization' ? 'admin' : 'teacher',
                    'status' => 'active',
                ]);

                $ownerRole = Role::where('name', 'owner')->first();
                if ($ownerRole) {
                    $ownerUser->roles()->attach($ownerRole->id);
                }
            }

            // OD-74: what the platform typed for a new account is the contact on its own public page. A person who
            // registered themselves did not choose to publish it (OD-43), so theirs stays private.
            if ($actorType === 'platform_admin' && $onboardingSource === 'direct') {
                $contact = [];
                if (! empty($data['owner']['email'])) {
                    $contact += ['email' => strtolower(trim($data['owner']['email'])), 'email_published' => true];
                }
                if (! empty($data['contact_phone'])) {
                    $contact += ['phone' => $data['contact_phone'], 'phone_published' => true,
                        'whatsapp' => $data['contact_phone'], 'whatsapp_published' => true];
                }
                if ($contact !== []) {
                    app(TenantLandingService::class)->setContact($tenant, $contact);
                }
            }

            // 6. Audit log
            AuditLogger::log(
                action: 'tenant.created',
                tenantId: $tenant->id,
                entityType: 'Tenant',
                entityId: $tenant->id,
                payload: [
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'modules' => $enabledModules,
                    'has_owner' => ! empty($data['owner']),
                ],
                actorId: $actorId,
                actorType: $actorType
            );

            return $tenant->load(['domains', 'databaseConfig', 'features']);
        } catch (Throwable $e) {
            // Roll back control DB transaction if still active
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }

            // Clean up any persisted records and tenant DB file
            if ($tenant && $tenant->exists) {
                $this->cleanupFailedTenant($tenant);
            }

            throw $e;
        }
    }

    /**
     * Clean up all artifacts of a failed tenant provisioning.
     */
    protected function cleanupFailedTenant(Tenant $tenant): void
    {
        try {
            // Delete DB file
            $this->dbManager->deleteDatabase($tenant);

            // Delete control records
            TenantFeature::where('tenant_id', $tenant->id)->delete();
            TenantDomain::where('tenant_id', $tenant->id)->delete();
            TenantDatabase::where('tenant_id', $tenant->id)->delete();
            TenantLandingSettings::where('tenant_id', $tenant->id)->delete();
            $tenant->delete();
        } catch (Throwable) {
            // Best-effort cleanup
        }
    }
}
