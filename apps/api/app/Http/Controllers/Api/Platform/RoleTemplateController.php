<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Access\AccessRegistry;
use App\Domain\Authorization\Services\RoleGrantGuard;
use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Http\Controllers\Controller;
use App\Jobs\SyncTenantRoles;
use App\Models\PlatformRoleTemplate;
use App\Models\Tenant;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\PermissionCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/** DAC-6: the built-in roles as the super admin wants them, for one tenant type or all of them. */
class RoleTemplateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success(['roles' => $this->roles($this->type($request))]);
    }

    /** The full wanted set comes in; only its differences from the catalog are stored. `reset` removes them. */
    public function update(Request $request, string $role): JsonResponse
    {
        $type = $this->type($request);
        $current = collect($this->roles($type))->firstWhere('name', $role) ?? abort(Response::HTTP_NOT_FOUND);
        $data = $request->validate([
            'version' => 'required|integer|min:0',
            'reason' => 'required|string|min:5|max:500',
            'reset' => 'sometimes|boolean',
            'label' => 'nullable|string|max:120',
            'permissions' => 'present_unless:reset,true|array',
            'permissions.*' => 'string',
            'hidden_pages' => 'sometimes|array',
            'hidden_pages.*' => ['string', Rule::in(AccessRegistry::hideable())],
        ]);
        if ($role === RoleGrantGuard::OWNER) {
            return ApiResponse::error('OWNER_ROLE_FIXED', 'دور المالك ثابت. لتقليل ما تقدر عليه المؤسسة كلها استخدم سقف الصلاحيات.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        $reset = (bool) ($data['reset'] ?? false);
        $base = $current['default_permissions'];
        $wanted = $reset ? $base : $data['permissions'];
        $this->assertAllowed($role, $wanted, $base);

        $saved = DB::transaction(function () use ($role, $type, $data, $reset, $base, $wanted) {
            // Serialises two people saving the same role, also when there is no row yet to lock.
            DB::select('select pg_advisory_xact_lock(hashtext(?))', ["role-template:{$type}:{$role}"]);
            $template = PlatformRoleTemplate::firstOrNew(['role' => $role, 'tenant_type' => $type]);
            if ((int) $template->version !== (int) $data['version']) {
                return null;
            }
            $template->fill([
                'label' => $reset ? null : ($data['label'] ?? null),
                'permissions' => array_diff_assoc($wanted, $base) + array_fill_keys(array_keys(array_diff_key($base, $wanted)), null),
                'hidden_pages' => $reset ? null : ($data['hidden_pages'] ?? $template->hidden_pages),
                'version' => (int) $template->version + 1,
            ])->save();

            return $template;
        });
        if ($saved === null) {
            return ApiResponse::error('ACCESS_VERSION_CONFLICT', 'شخص آخر عدّل هذا الدور الآن. حدّث الصفحة وراجع.', Response::HTTP_CONFLICT);
        }

        AuditLogger::log(
            action: 'platform.role_template.updated',
            entityType: 'PlatformRoleTemplate',
            entityId: (string) $saved->id,
            payload: ['role' => $role, 'tenant_type' => $type, 'reason' => $data['reason'], 'before' => $current['permissions'], 'after' => $wanted, 'hidden_pages' => $saved->hidden_pages ?? []],
            actorType: 'platform',
            actorId: (string) $request->attributes->get('platform_actor_id'),
        );
        $tenants = $this->tenants($type)->pluck('id');
        $tenants->each(fn (string $id) => SyncTenantRoles::dispatch($id));

        return ApiResponse::success(['role' => collect($this->roles($type))->firstWhere('name', $role), 'tenants' => $tenants->count()]);
    }

    /** @return list<array<string, mixed>> */
    private function roles(string $type): array
    {
        $names = $type === '*' ? array_keys(PermissionCatalog::roles()) : config("tenant_profiles.types.{$type}.roles");
        $now = array_intersect_key(RoleSynchronizer::rolesFor($type === '*' ? null : $type), array_flip($names));
        $defaults = RoleSynchronizer::rolesFor($type === '*' ? null : $type, exceptTemplate: $type);
        $templates = PlatformRoleTemplate::where('tenant_type', $type)->get()->keyBy('role');
        $tenants = $this->tenants($type)->count();

        return array_values(array_map(fn (array $role, string $name) => [
            'name' => $name,
            'label' => $role['label'],
            'editable' => $name !== RoleGrantGuard::OWNER,
            'permissions' => $role['permissions'],
            'default_permissions' => $defaults[$name]['permissions'],
            'hidden_pages' => $role['hidden_pages'] ?? [],
            'customized' => isset($templates[$name]) && ($templates[$name]->permissions || $templates[$name]->hidden_pages || $templates[$name]->label),
            'version' => (int) ($templates[$name]->version ?? 0),
            'tenants' => $tenants,
        ], $now, array_keys($now)));
    }

    private function type(Request $request): string
    {
        return $request->validate(['tenant_type' => ['required', Rule::in(['*', ...array_keys(config('tenant_profiles.types'))])]])['tenant_type'];
    }

    private function tenants(string $type)
    {
        return Tenant::query()->where('status', 'active')->when($type !== '*', fn ($q) => $q->where('type', $type));
    }

    /** Students and parents can only lose access: their data rules are built on exactly the default scopes. */
    private function assertAllowed(string $role, array $wanted, array $base): void
    {
        $learner = in_array($role, ['student', 'parent'], true);
        foreach ($wanted as $name => $scope) {
            if (($base[$name] ?? null) === $scope) {
                continue;
            }
            if ($learner || ! PermissionCatalog::isScopeAllowed((string) $name, $scope) || in_array($scope, ['self', 'linked'], true)) {
                throw ValidationException::withMessages(['permissions' => ["صلاحية أو نطاق غير مسموح لهذا الدور: {$name} ({$scope})"]]);
            }
        }
    }
}
