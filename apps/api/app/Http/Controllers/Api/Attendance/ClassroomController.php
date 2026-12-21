<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Http\Controllers\Controller;
use App\Models\Classroom;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ClassroomController extends Controller
{
    /** Optional room details, shared by create (BranchController) and update. */
    public const DETAIL_RULES = [
        'code' => 'nullable|string|max:50',
        'floor' => 'nullable|string|max:50',
        'equipment' => 'nullable|array|max:20',
        'equipment.*' => 'string|max:50',
        'notes' => 'nullable|string|max:2000',
    ];

    /**
     * List all classrooms.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view classrooms.');
        }

        $query = Classroom::with('branch');
        $branchIds = ScopeResolver::branchIdsFor($user, ['classrooms.manage']);
        if ($branchIds !== null) {
            $query->whereIn('branch_id', $branchIds);
        }
        $classrooms = $query->get();

        return ApiResponse::success(['classrooms' => $classrooms]);
    }

    /**
     * Show a classroom.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classrooms.manage') && ! $user->hasPermissionTo('branches.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view classrooms.');
        }

        $classroom = Classroom::with('branch')->findOrFail($id);
        ScopeResolver::authorizeBranch($user, ['classrooms.manage', 'branches.manage'], $classroom->branch_id);

        return ApiResponse::success(['classroom' => $classroom]);
    }

    /**
     * Update a classroom.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage classrooms.');
        }

        $classroom = Classroom::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'capacity' => 'nullable|integer|min:1',
            'room_type' => 'nullable|string|max:50',
            'status' => 'sometimes|string|in:active,inactive',
            'branch_id' => 'nullable|string',
            ...self::DETAIL_RULES,
        ]);

        // Both the classroom's branch and, when it moves, the target branch must be in scope.
        ScopeResolver::authorizeBranch($user, ['classrooms.manage'], $classroom->branch_id);
        if (array_key_exists('branch_id', $validated) && $validated['branch_id'] !== $classroom->branch_id) {
            ScopeResolver::authorizeBranch($user, ['classrooms.manage'], $validated['branch_id']);
        }

        $classroom->update($validated);

        AuditLogger::log(
            action: 'classroom.updated',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Classroom',
            entityId: $classroom->id,
            payload: $validated,
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['classroom' => $classroom]);
    }

    /**
     * Delete a classroom.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classrooms.manage')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage classrooms.');
        }

        $classroom = Classroom::findOrFail($id);
        ScopeResolver::authorizeBranch($user, ['classrooms.manage'], $classroom->branch_id);
        $classroom->delete();

        AuditLogger::log(
            action: 'classroom.deleted',
            tenantId: TenantContext::getActiveTenant()?->id ?? 'unknown',
            entityType: 'Classroom',
            entityId: $id,
            payload: ['name' => $classroom->name],
            actorId: $user->id,
            actorType: 'tenant_user'
        );

        return ApiResponse::success(['message' => 'Classroom deleted successfully.']);
    }
}
