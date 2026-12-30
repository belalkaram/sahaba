<?php

namespace App\Models;

use App\Domain\Access\AccessRuleSet;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Tenant extends Model
{
    use HasFactory, HasUuids;

    protected $table = 'tenants';

    protected $fillable = [
        'type',
        'organization_kind',
        'auth_mode',
        'status',
        'accepts_registrations',
        'is_listed',
        'is_featured',
        'seat_quota',
        'name',
        'slug',
        'logo_url',
        'primary_color',
        'secondary_color',
        'brand_tagline',
        'city',
        'contact_phone',
        'onboarding_source',
        'brand_settings',
        'public_labels',
    ];

    protected $casts = [
        'accepts_registrations' => 'boolean',
        'is_listed' => 'boolean',
        'is_featured' => 'boolean',
        'brand_settings' => 'array',
        'public_labels' => 'array',
    ];

    protected $appends = [
        'services',
    ];

    /**
     * The logo as every page reads it (OD-73). An uploaded file wins over a pasted link, and its `v`
     * changes with each upload so browsers never keep the old one. The path is relative to the API.
     */
    public function getLogoUrlAttribute(?string $value): ?string
    {
        $path = $this->brand_settings['logo_path'] ?? null;

        return $path ? '/api/v1/public/academy/logo?tenant='.$this->slug.'&v='.substr(md5($path), 0, 8) : $value;
    }

    /**
     * Check if tenant allows a specific authentication mode.
     */
    public function allowsAuthMode(string $mode): bool
    {
        $tenantMode = $this->auth_mode ?? 'hybrid';
        if ($tenantMode === 'hybrid') {
            return true;
        }

        return $tenantMode === $mode;
    }

    /**
     * Domains registered for this tenant.
     */
    public function domains(): HasMany
    {
        return $this->hasMany(TenantDomain::class, 'tenant_id');
    }

    /**
     * Database allocation for this tenant.
     */
    public function databaseConfig(): HasOne
    {
        return $this->hasOne(TenantDatabase::class, 'tenant_id');
    }

    /**
     * Feature toggles configured for this tenant.
     */
    public function features(): HasMany
    {
        return $this->hasMany(TenantFeature::class, 'tenant_id');
    }

    /**
     * Determine if tenant is active.
     */
    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    private ?AccessRuleSet $accessRules = null;

    /** DAC-3: loaded with the tenant by PostgresFastPath; read once per instance otherwise. */
    public function accessRules(): AccessRuleSet
    {
        return $this->accessRules ??= AccessRuleSet::forTenant($this);
    }

    public function setAccessRules(?AccessRuleSet $rules): static
    {
        $this->accessRules = $rules;

        return $this;
    }

    /** The module is on for this tenant and no platform or type rule closes it. */
    public function hasFeature(string $featureKey): bool
    {
        return $this->featureEnabled($featureKey)
            && ($featureKey === 'core' || ! $this->accessRules()->closes('modules', $featureKey));
    }

    /**
     * What is stored for the tenant itself (`tenant_features`), before any access rule.
     */
    public function featureEnabled(string $featureKey): bool
    {
        $this->loadMissing('features');
        $feature = $this->features->firstWhere('feature_key', $featureKey);

        if ($feature !== null) {
            return (bool) $feature->enabled;
        }

        $module = config("authorization.modules.{$featureKey}");

        return $module ? (bool) ($module['is_default'] ?? true) : false;
    }

    /**
     * Determine active services (OD-31): online, offline, or both.
     *
     * @return string[]
     */
    public function getServicesAttribute(): array
    {
        // Same rule as `tenant.module:<key>` (hasFeature), and only the real modules count: legacy rows
        // (`courses`, `attendance`) stayed enabled when the super admin switched `online` / `offline` off,
        // so the UI kept showing a disabled service (G-1).
        $hasOnline = $this->hasFeature('online');
        $hasOffline = $this->hasFeature('offline');

        $services = [];
        if ($hasOnline) {
            $services[] = 'online';
        }
        if ($hasOffline) {
            $services[] = 'offline';
        }

        return ! empty($services) ? $services : ['online', 'offline'];
    }

    /**
     * Active services accessor helper.
     *
     * @return string[]
     */
    public function services(): array
    {
        return $this->getServicesAttribute();
    }

    /**
     * Active services accessor helper.
     *
     * @return string[]
     */
    public function activeServices(): array
    {
        return $this->getServicesAttribute();
    }

    /** Keys of the platform-set public labels (see public_labels). */
    public const PUBLIC_LABEL_KEYS = ['kind', 'city', 'online', 'offline'];

    /**
     * Normalises platform input: trims each label and drops blanks, so a cleared field falls back
     * to the default wording on the public pages. Returns null when nothing is set.
     *
     * @param  array<string, mixed>|null  $labels
     * @return array<string, string>|null
     */
    public static function normalizePublicLabels(?array $labels): ?array
    {
        if ($labels === null) {
            return null;
        }

        $clean = [];
        foreach (self::PUBLIC_LABEL_KEYS as $key) {
            $value = isset($labels[$key]) ? trim((string) $labels[$key]) : '';
            if ($value !== '') {
                $clean[$key] = $value;
            }
        }

        return $clean ?: null;
    }

    /**
     * The four public labels with null for each unset key (the public page fills the defaults).
     *
     * @return array{kind: ?string, city: ?string, online: ?string, offline: ?string}
     */
    public function publicLabels(): array
    {
        $stored = is_array($this->public_labels) ? $this->public_labels : [];

        return [
            'kind' => $stored['kind'] ?? null,
            'city' => $stored['city'] ?? null,
            'online' => $stored['online'] ?? null,
            'offline' => $stored['offline'] ?? null,
        ];
    }
}
