<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Services\UserManagementService;
use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    public function __construct(
        protected UserManagementService $userService
    ) {}

    /**
     * List users with filtering and pagination.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('users.view')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view users.');
        }

        $filters = $request->validate([
            'persona' => 'nullable|string|in:staff,student,parent',
            'role' => 'nullable|string|max:100',
            'status' => 'nullable|string|in:active,suspended,pending,inactive',
            'branch_id' => 'nullable|uuid',
            'search' => 'nullable|string|max:120',
            'page' => 'nullable|integer|min:1',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        $users = $this->userService->listUsers($filters, $user);

        return ApiResponse::paginated($users);
    }

    /**
     * Show a user with full profile and permissions.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if ($user->id !== $id && ! $user->hasPermissionTo('users.view')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view this user.');
        }

        $query = $user->id === $id ? TenantUser::query() : ScopeResolver::scopeUsers(TenantUser::query(), $user, ['users.view']);
        $targetUser = $query->with([
            'roles.permissions',
            'student.parents.user',
            'student.classes',
            'staff.branches',
            'staff.assignments',
            'parentProfile.students.user',
        ])->findOrFail($id);

        return ApiResponse::success(['user' => $targetUser]);
    }

    /**
     * Reset password for a tenant user.
     */
    public function resetPassword(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('users.update')) {
            throw new AuthorizationException('Forbidden. You do not have permission to reset user passwords.');
        }

        $targetUser = ScopeResolver::scopeUsers(TenantUser::query(), $user, ['users.update'])->findOrFail($id);
        $validated = $request->validate([
            'password' => 'nullable|string|min:6',
        ]);

        $tempPassword = $this->userService->resetPassword(
            $targetUser,
            $validated['password'] ?? null,
            $user
        );

        return ApiResponse::success([
            'message' => 'Password reset successfully.',
            'temporary_password' => $tempPassword,
        ]);
    }
}
