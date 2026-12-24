<?php

namespace App\Http\Controllers\Api\Authorization;

use App\Domain\Access\AccessPayload;
use App\Domain\Access\AccessRegistry;
use App\Domain\Authorization\Services\RoleGrantGuard;
use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\PermissionCatalog;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** DAC-6: one employee's access — from their roles, then what is allowed, denied or hidden for them alone. */
class UserAccessController extends Controller
{
    public function __construct(private readonly RoleGrantGuard $guard) {}

    public function show(string $id, TenantContext $context): JsonResponse
    {
        return ApiResponse::success($this->describe(TenantUser::with('roles.permissions')->findOrFail($id), $context));
    }

    public function update(Request $request, string $id, TenantContext $context): JsonResponse
    {
        /** @var TenantUser $caller */
        $caller = $request->user();
        $target = TenantUser::with('roles.permissions')->findOrFail($id);
        if ($caller->id === $target->id) {
            throw new AuthorizationException('You cannot change your own access.');
        }
        $this->guard->assertCanManage($caller, $target);
        if ($target->type !== 'staff' || $target->hasRole(RoleGrantGuard::OWNER)) {
            throw ValidationException::withMessages(['user' => ['الصلاحيات الخاصة للموظفين فقط، وليست للمالك.']]);
        }

        $data = $request->validate([
            'permissions' => 'present|array',
            'permissions.*.effect' => 'required|in:allow,deny',
            'permissions.*.scope' => 'nullable|string',
            'hidden_pages' => 'present|array',
            'hidden_pages.*' => ['string', Rule::in(AccessRegistry::hideable())],
            'expires_at' => 'nullable|date|after:now',
        ]);
        $allowed = [];
        $rules = [];
        foreach ($data['permissions'] as $name => $rule) {
            $scope = $rule['scope'] ?? '';
            if (! PermissionCatalog::has((string) $name)) {
                throw ValidationException::withMessages(["permissions.{$name}" => ['صلاحية غير معروفة.']]);
            }
            if ($rule['effect'] === 'allow') {
                if (! PermissionCatalog::isScopeAllowed($name, $scope) || in_array($scope, ['self', 'linked'], true)) {
                    throw ValidationException::withMessages(["permissions.{$name}" => ['اختر نطاقاً مسموحاً لهذه الصلاحية.']]);
                }
                $allowed[$name] = $scope;
            }
            $rules[$name] = $rule['effect'] === 'allow' ? ['effect' => 'allow', 'scope' => $scope] : ['effect' => 'deny'];
        }
        $this->guard->assertCanGrant($caller, $allowed);

        $before = $target->access_override;
        $hidden = array_values(array_unique($data['hidden_pages']));
        $target->access_override = $rules === [] && $hidden === [] ? null : [
            'permissions' => $rules,
            'hidden_pages' => $hidden,
            'expires_at' => $request->date('expires_at')?->utc()->toIso8601String(),
        ];
        $target->save();
        AuditLogger::log(action: 'user_access.updated', entityType: 'TenantUser', entityId: (string) $target->id, payload: ['before' => $before, 'after' => $target->access_override]);

        return ApiResponse::success($this->describe($target, $context));
    }

    /** @return array<string, mixed> */
    private function describe(TenantUser $user, TenantContext $context): array
    {
        $tenant = $context->getTenantOrFail();

        return [
            'user' => ['id' => $user->id, 'name' => $user->name, 'type' => $user->type, 'is_owner' => $user->hasRole(RoleGrantGuard::OWNER)],
            'roles' => $user->roles->map(fn ($r) => ['id' => $r->id, 'name' => $r->name, 'label' => $r->label ?? $r->name, 'hidden_pages' => $r->hidden_pages ?? []])->values(),
            'role_permissions' => (object) $user->rolePermissions(),
            'permissions' => (object) $user->getPermissionsWithScope(),
            'ceiling' => $tenant->accessRules()->closedPermissions(),
            'override' => $user->access_override,
            'override_active' => $user->activeOverride() !== [],
            'access' => AccessPayload::for($user, $tenant),
        ];
    }
}
