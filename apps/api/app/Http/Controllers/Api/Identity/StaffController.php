<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Services\AccountMailer;
use App\Domain\Identity\Services\UserManagementService;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class StaffController extends Controller
{
    private const VIEW = ['staff.view', 'users.view'];

    public function __construct(
        protected UserManagementService $userService
    ) {}

    /**
     * List all staff members.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('staff.view') && ! $user->hasPermissionTo('users.view')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view staff.');
        }

        $validated = $request->validate([
            'staff_type' => 'nullable|string|in:teacher,assistant,admin,finance,receptionist',
            'branch_id' => 'nullable|uuid',
        ]);

        $query = ScopeResolver::scopeStaff(Staff::with(['user.roles', 'branches', 'assignments']), $user, self::VIEW);

        if (! empty($validated['staff_type'])) {
            $query->where('staff_type', $validated['staff_type']);
        }

        if (! empty($validated['branch_id'])) {
            $branchId = $validated['branch_id'];
            $query->whereHas('branches', function ($q) use ($branchId) {
                $q->where('branches.id', $branchId);
            });
        }

        $staff = $query->get();

        return ApiResponse::success(['staff' => $staff]);
    }

    /**
     * Show a staff member.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('staff.view') && ! $user->hasPermissionTo('users.view')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view staff.');
        }

        $staff = ScopeResolver::scopeStaff(Staff::with(['user.roles', 'branches', 'assignments', 'courses', 'classes']), $user, self::VIEW)->findOrFail($id);

        return ApiResponse::success(['staff' => $staff]);
    }

    /**
     * Create a new staff member.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('staff.create')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage staff.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'password' => 'nullable|string|min:6',
            'staff_type' => 'required|string|in:teacher,assistant,admin,finance,receptionist',
            'roles' => 'nullable|array',
            'roles.*' => 'string',
            'role_ids' => 'nullable|array',
            'role_ids.*' => 'string',
            'branch_ids' => 'nullable|array',
            'branch_ids.*' => 'string',
            'assignments' => 'nullable|array',
            'assignments.*.assignable_type' => 'required|string|in:class,course,student',
            'assignments.*.assignable_id' => 'required|string',
            'assignments.*.role_context' => 'nullable|string|max:50',
            'status' => 'nullable|string|in:active,suspended',
        ]);

        // A branch manager adds staff to their own branches, never to the whole academy.
        if (ScopeResolver::branchIdsFor($user, ['staff.create']) !== null) {
            foreach ($validated['branch_ids'] ?? [null] ?: [null] as $branchId) {
                ScopeResolver::authorizeBranch($user, ['staff.create'], $branchId);
            }
        }

        $staff = $this->userService->createStaff($validated, $user);
        app(AccountMailer::class)->welcome($staff->user->email, $staff->user->name, app(TenantContext::class)->getTenantOrFail(), selfSignup: false);

        return ApiResponse::success(['staff' => $staff], Response::HTTP_CREATED);
    }

    /**
     * Add assignments to a staff member.
     */
    public function assign(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('staff.update')) {
            throw new AuthorizationException('Forbidden. You do not have permission to manage staff assignments.');
        }

        $staff = ScopeResolver::scopeStaff(Staff::query(), $user, ['staff.update'])->findOrFail($id);

        $validated = $request->validate([
            'assignments' => 'required|array|min:1',
            'assignments.*.assignable_type' => 'required|string|in:class,course,student',
            'assignments.*.assignable_id' => 'required|string',
            'assignments.*.role_context' => 'nullable|string|max:50',
        ]);

        $this->userService->assignStaff($staff, $validated['assignments'], $user);

        return ApiResponse::success([
            'staff' => $staff->fresh(['assignments']),
            'message' => 'Assignments updated successfully.',
        ]);
    }
}
