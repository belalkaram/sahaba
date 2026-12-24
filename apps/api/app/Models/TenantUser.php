<?php

namespace App\Models;

use App\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Collection;

class TenantUser extends Authenticatable
{
    use HasFactory, HasUuids, Notifiable;

    protected $connection = 'tenant';

    protected $table = 'tenant_users';

    protected $fillable = [
        'name',
        'phone',
        'email',
        'password',
        'type',
        'status',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'access_override',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'access_override' => 'array',
        ];
    }

    public function student(): HasOne
    {
        return $this->hasOne(Student::class, 'user_id');
    }

    public function staff(): HasOne
    {
        return $this->hasOne(Staff::class, 'user_id');
    }

    public function parentProfile(): HasOne
    {
        return $this->hasOne(ParentProfile::class, 'user_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_roles', 'user_id', 'role_id');
    }

    public function tokens(): HasMany
    {
        return $this->hasMany(TenantToken::class, 'user_id');
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function hasRole(string|array $roles): bool
    {
        $roles = is_array($roles) ? $roles : [$roles];

        return $this->roles->pluck('name')->intersect($roles)->isNotEmpty();
    }

    public function hasPermissionTo(string $permission): bool
    {
        return isset($this->getPermissionsWithScope()[$permission]);
    }

    public const SCOPE_HIERARCHY = [
        'self' => 1,
        'linked' => 2,
        'own' => 3,
        'assigned' => 4,
        'branch' => 5,
        'tenant' => 6,
    ];

    /** @var array<string, string>|null name => scope, for the roles collection and ceiling below */
    private ?array $effective = null;

    private mixed $effectiveFor = null;

    /** The widest scope the user has for the permission, or null when they do not have it. */
    public function permissionScope(string $permission): ?string
    {
        return $this->getPermissionsWithScope()[$permission] ?? null;
    }

    /**
     * What the user may do, name => scope: their roles (widest scope wins), then what is allowed or denied to them
     * alone, then the tenant's ceiling. A personal denial and the ceiling win over any role (DAC-3, DAC-6).
     *
     * @return array<string, string>
     */
    public function getPermissionsWithScope(): array
    {
        $this->loadMissing('roles.permissions');
        $ceiling = app(TenantContext::class)->getTenant()?->accessRules()->closedPermissions() ?? [];
        $basis = [spl_object_id($this->roles), $this->attributes['access_override'] ?? null, $ceiling];
        if ($this->effective !== null && $this->effectiveFor === $basis) {
            return $this->effective;
        }

        $result = $this->rolePermissions();
        foreach ($this->activeOverride()['permissions'] ?? [] as $name => $rule) {
            if (($rule['effect'] ?? 'deny') === 'allow' && isset(self::SCOPE_HIERARCHY[$rule['scope'] ?? ''])) {
                $result[$name] = $rule['scope'];
            } else {
                unset($result[$name]);
            }
        }
        $this->effectiveFor = $basis;

        return $this->effective = array_diff_key($result, array_flip($ceiling));
    }

    /** @return array<string, string> from the roles alone */
    public function rolePermissions(): array
    {
        $this->loadMissing('roles.permissions');
        $result = [];
        foreach ($this->roles as $role) {
            foreach ($role->permissions as $permission) {
                $scope = $permission->pivot->scope ?? 'tenant';
                if ((self::SCOPE_HIERARCHY[$scope] ?? 0) > (self::SCOPE_HIERARCHY[$result[$permission->name] ?? ''] ?? 0)) {
                    $result[$permission->name] = $scope;
                }
            }
        }

        return $result;
    }

    /** Denied to this person alone, or above the tenant's ceiling: no policy rule may allow it either. */
    public function isPermissionBlocked(string $permission): bool
    {
        return (($this->activeOverride()['permissions'][$permission]['effect'] ?? null) === 'deny')
            || (app(TenantContext::class)->getTenant()?->accessRules()->closes('permissions', $permission) ?? false);
    }

    /** @return array{permissions?: array<string, array{effect: string, scope?: string}>, hidden_pages?: list<string>, expires_at?: ?string} */
    public function activeOverride(): array
    {
        $override = $this->access_override;
        if (! is_array($override) || $this->hasRole('owner')) {
            return [];
        }
        $expires = $override['expires_at'] ?? null;

        return $expires !== null && CarbonImmutable::parse($expires)->isPast() ? [] : $override;
    }

    /** @return list<string> pages all of the user's roles hide, and pages hidden for them alone */
    public function hiddenPages(): array
    {
        if ($this->hasRole('owner')) {
            return [];
        }
        $byRole = $this->roles->map(fn (Role $role) => $role->hidden_pages ?? [])->all();
        $shared = $byRole === [] ? [] : array_intersect(...array_values($byRole));

        return array_values(array_unique([...$shared, ...($this->activeOverride()['hidden_pages'] ?? [])]));
    }

    /**
     * Names of every permission the user has.
     *
     * @return Collection<int, string>
     */
    public function getAllPermissions(): Collection
    {
        return collect(array_keys($this->getPermissionsWithScope()));
    }
}
