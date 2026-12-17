<?php

namespace App\Domain\Dashboard\Support;

use App\Models\TenantUser;
use App\Support\Authorization\AbacEngine;
use App\Support\Authorization\ScopeResolver;

/**
 * Does the caller hold a permission as staff? Same gate as the `tenant.can:` middleware (RBAC + ABAC), and the
 * scope must not be a learner scope: a student's `self` or a parent's `linked` grant never yields staff counts.
 */
class StaffPermission
{
    public function __construct(private readonly AbacEngine $abac) {}

    public function grants(TenantUser $user, string $permission): bool
    {
        if (! $this->abac->authorize($user, $permission)) {
            return false;
        }

        $scope = $user->permissionScope($permission);

        return $scope !== null && ! ScopeResolver::isLearnerScope($scope);
    }

    /** @param  list<string>  $permissions */
    public function grantsAny(TenantUser $user, array $permissions): bool
    {
        foreach ($permissions as $permission) {
            if ($this->grants($user, $permission)) {
                return true;
            }
        }

        return false;
    }
}
