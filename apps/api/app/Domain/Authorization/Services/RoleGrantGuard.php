<?php

namespace App\Domain\Authorization\Services;

use App\Models\Role;
use App\Models\TenantUser;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;

/**
 * DAC-2: the one place that decides who may hand out which access. Every path that gives a role, changes a role or
 * takes over an account (new staff, user roles, role editor, password reset) asks here.
 *
 * An owner is limited only by the tenant itself. Anyone else can give at most what they hold.
 */
class RoleGrantGuard
{
    public const OWNER = 'owner';

    /** Scopes that reach only what is personally given to the holder. */
    private const PERSONAL_SCOPES = ['self', 'linked', 'own', 'assigned'];

    /**
     * @param  array<string, string>  $permissions  name => scope
     *
     * @throws AuthorizationException
     */
    public function assertCanGrant(TenantUser $caller, array $permissions): void
    {
        $this->assertNotSupport($caller);
        if ($caller->hasRole(self::OWNER)) {
            return;
        }

        $held = $caller->getPermissionsWithScope();
        foreach ($permissions as $permission => $scope) {
            if (! isset($held[$permission])) {
                throw new AuthorizationException("Privilege escalation: You cannot grant permission [{$permission}] because you do not possess it.");
            }
            if ($this->rank($scope) > $this->rank($held[$permission])) {
                throw new AuthorizationException("Privilege escalation: You cannot grant scope [{$scope}] for [{$permission}] because your highest scope is [{$held[$permission]}].");
            }
        }
    }

    /**
     * @param  Collection<int, Role>  $roles
     *
     * @throws AuthorizationException
     */
    public function assertCanAssign(TenantUser $caller, Collection $roles): void
    {
        $this->assertNotSupport($caller);
        if ($caller->hasRole(self::OWNER)) {
            return;
        }
        if ($roles->contains('name', self::OWNER)) {
            throw new AuthorizationException('Privilege escalation: only an owner can give the owner role.');
        }

        foreach ($roles as $role) {
            $this->assertCanGrant($caller, $this->permissionsToCheck($role));
        }
    }

    /**
     * Changing someone's roles or password is taking over what they can do, so it needs at least the same access.
     *
     * @throws AuthorizationException
     */
    public function assertCanManage(TenantUser $caller, TenantUser $target): void
    {
        $target->loadMissing('roles.permissions');
        if ($target->hasRole(self::OWNER) && ! $caller->hasRole(self::OWNER)) {
            throw new AuthorizationException('Only an owner can manage an owner account.');
        }
        $this->assertCanAssign($caller, $target->roles);
        $this->assertCanGrant($caller, array_map(
            fn (array $rule) => $rule['scope'],
            array_filter($target->activeOverride()['permissions'] ?? [], fn (array $rule) => $rule['effect'] === 'allow')
        ));
    }

    /**
     * A built-in role is defined by the platform, and its personal scopes reach only the holder's own work. So a
     * centre director who adds teachers may give the teacher role without teaching. Custom roles get no such allowance.
     *
     * @return array<string, string>
     */
    private function permissionsToCheck(Role $role): array
    {
        $permissions = $role->permissions->mapWithKeys(fn ($p) => [$p->name => $p->pivot->scope ?? 'tenant'])->all();

        return $role->is_system
            ? array_filter($permissions, fn (string $scope) => ! in_array($scope, self::PERSONAL_SCOPES, true))
            : $permissions;
    }

    /** A support session looks and helps; it never changes who can do what, whatever role it was given. */
    private function assertNotSupport(TenantUser $caller): void
    {
        if ($caller->type === 'support') {
            throw new AuthorizationException('A support session cannot change permissions.');
        }
    }

    private function rank(string $scope): int
    {
        return TenantUser::SCOPE_HIERARCHY[$scope] ?? 0;
    }
}
