<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class BranchController extends Controller
{
    /** Either permission lets a user see branches; each is limited to its own scope. */
    private const VIEW_PERMISSIONS = ['branches.manage', 'classrooms.manage'];

    /** A branch with its rooms and the numbers the branches page shows. */
    private function withDetails(Builder $query): Builder
    {
        return $query
            ->with(['classrooms' => fn ($q) => $q->orderBy('name')->withCount([
                'sessions as upcoming_sessions_count' => fn ($s) => $s->where('starts_at', '>=', now())->where('status', '!=', 'cancelled'),
            ])])
            ->withCount(['classrooms', 'classes'])
            ->withSum(['classrooms as total_capacity' => fn ($q) => $q->where('status', 'active')], 'capacity');
    }

    /**
     * List all branches.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage') && ! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view branches.');
        }

        $query = $this->withDetails(Branch::query());

        // A branch manager (classrooms.manage at `branch` scope) sees only their own branches.
        $branchIds = ScopeResolver::branchIdsFor($user, self::VIEW_PERMISSIONS);
        if ($branchIds !== null) {
            $query->whereIn('id', $branchIds);
        }

        $branches = $query->orderBy('name')->get();

        return ApiResponse::success(['branches' => $branches]);
    }

    /**
     * Show a branch with its classrooms.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage') && ! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view branches.');
        }

        $branch = $this->withDetails(Branch::query())->findOrFail($id);
        ScopeResolver::authorizeBranch($user, self::VIEW_PERMISSIONS, $branch->id);

        return ApiResponse::success(['branch' => $branch]);
    }

    /**
     * Create a new branch.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage branches.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'status' => 'nullable|string|in:active,inactive',
            'ownership' => 'nullable|string|in:owned,rented,external_center',
            'host_name' => 'nullable|string|max:255',
            'address' => 'nullable|string|max:500',
            'city' => 'nullable|string|max:100',
            'map_url' => 'nullable|url|max:500',
            'contact_phone' => 'nullable|string|max:40',
            'manager_name' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'working_hours' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:2000',
        ]);

        $branch = Branch::create($validated);

        AuditLogger::log(
            action: 'branch.created',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Branch',
            entityId: $branch->id,
            payload: $validated,
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['branch' => $this->withDetails(Branch::query())->findOrFail($branch->id)], Response::HTTP_CREATED);
    }

    /**
     * Update a branch.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage branches.');
        }

        $branch = Branch::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'code' => 'nullable|string|max:50',
            'status' => 'sometimes|string|in:active,inactive',
            'ownership' => 'sometimes|string|in:owned,rented,external_center',
            'host_name' => 'nullable|string|max:255',
            'address' => 'nullable|string|max:500',
            'city' => 'nullable|string|max:100',
            'map_url' => 'nullable|url|max:500',
            'contact_phone' => 'nullable|string|max:40',
            'manager_name' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'working_hours' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:2000',
        ]);

        $branch->update($validated);

        AuditLogger::log(
            action: 'branch.updated',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Branch',
            entityId: $branch->id,
            payload: $validated,
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['branch' => $this->withDetails(Branch::query())->findOrFail($branch->id)]);
    }

    /**
     * Delete a branch.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to delete branches.');
        }

        $branch = Branch::withCount('classrooms')->findOrFail($id);

        if ($branch->classrooms_count > 0) {
            return ApiResponse::error(
                'BRANCH_NOT_EMPTY',
                'Cannot delete branch that has classrooms attached.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        $branch->delete();

        AuditLogger::log(
            action: 'branch.deleted',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Branch',
            entityId: $id,
            payload: ['name' => $branch->name],
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['message' => 'Branch deleted successfully.']);
    }

    /**
     * List classrooms in a branch.
     */
    public function classrooms(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('branches.manage') && ! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view classrooms.');
        }

        $branch = Branch::with('classrooms')->findOrFail($id);
        ScopeResolver::authorizeBranch($user, self::VIEW_PERMISSIONS, $branch->id);

        return ApiResponse::success(['classrooms' => $branch->classrooms]);
    }

    /**
     * Create a classroom in a branch.
     */
    public function storeClassroom(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage classrooms.');
        }

        $branch = Branch::findOrFail($id);
        ScopeResolver::authorizeBranch($user, ['classrooms.manage'], $branch->id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'capacity' => 'nullable|integer|min:1',
            'room_type' => 'nullable|string|max:50',
            'status' => 'nullable|string|in:active,inactive',
            ...ClassroomController::DETAIL_RULES,
        ]);

        $validated['branch_id'] = $branch->id;
        $classroom = Classroom::create($validated);

        AuditLogger::log(
            action: 'classroom.created',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Classroom',
            entityId: $classroom->id,
            payload: $validated,
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['classroom' => $classroom->fresh()], Response::HTTP_CREATED);
    }
}
