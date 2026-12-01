<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Http\Controllers\Controller;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class ClassController extends Controller
{
    /**
     * List classes with scoping.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        // Learners (student / parent) get their classes without the roster of other students (R-AUD-1).
        $relations = ScopeResolver::isLearnerScope($user->permissionScope('classes.view'))
            ? ['teacher.user', 'branch']
            : ['teacher.user', 'students', 'branch'];

        $query = SchoolClass::with($relations)->withCount('students');
        $query = ScopeResolver::scopeClasses($query, $user, 'classes.view');

        if ($request->filled('branch_id')) {
            $query->where('branch_id', $request->query('branch_id'));
        }

        $classes = $query->orderBy('name')->get();

        return ApiResponse::success(['classes' => $classes]);
    }

    /**
     * Create a class.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'branch_id' => 'nullable|uuid|exists:tenant.branches,id',
            'teacher_staff_id' => 'nullable|uuid|exists:tenant.staff,id',
            'status' => 'nullable|string|in:active,archived',
        ]);

        /** @var TenantUser $user */
        $user = $request->user();

        $this->guardTeacherChoice($user, $validated['teacher_staff_id'] ?? null);
        $this->guardBranchChoice($user, $validated['branch_id'] ?? null);

        $class = SchoolClass::create([
            'teacher_staff_id' => $validated['teacher_staff_id'] ?? $user->staff?->id,
            'branch_id' => $validated['branch_id'] ?? null,
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'status' => $validated['status'] ?? 'active',
        ]);

        return ApiResponse::success(['class' => $class->load(['teacher.user', 'branch'])], Response::HTTP_CREATED);
    }

    /**
     * Show class details.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($user, 'classes.view', $class, 'لا يمكنك عرض فصل خارج نطاقك.');

        $relations = [
            'teacher.user',
            'branch',
            'sessions' => fn ($q) => $q->orderBy('starts_at', 'desc')->with('classroom'),
        ];
        if (! ScopeResolver::isLearnerScope($user->permissionScope('classes.view'))) {
            $relations[] = 'students.user';
        }

        return ApiResponse::success(['class' => $class->load($relations)->loadCount('students')]);
    }

    /**
     * Update a class.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        ScopeResolver::authorize($user, 'classes.update', $class, 'لا يمكنك تعديل فصل مدرس آخر.');

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'nullable|string|max:50',
            'branch_id' => 'nullable|uuid|exists:tenant.branches,id',
            'teacher_staff_id' => 'nullable|uuid|exists:tenant.staff,id',
            'status' => 'nullable|string|in:active,archived',
        ]);

        if (array_key_exists('teacher_staff_id', $validated) && $validated['teacher_staff_id'] !== $class->teacher_staff_id) {
            $this->guardTeacherChoice($user, $validated['teacher_staff_id']);
        }
        if (array_key_exists('branch_id', $validated) && $validated['branch_id'] !== $class->branch_id) {
            $this->guardBranchChoice($user, $validated['branch_id']);
        }

        $class->update($validated);

        return ApiResponse::success(['class' => $class->fresh()->load(['teacher.user', 'branch'])]);
    }

    /**
     * Delete a class.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.update', $class, 'لا يمكنك حذف فصل مدرس آخر.');

        AuditLogger::log(action: 'class.deleted', entityType: 'SchoolClass', entityId: $class->id, payload: ['name' => $class->name]);
        $class->delete();

        return ApiResponse::success(['message' => 'Class deleted successfully.']);
    }

    /**
     * Enroll student into class.
     */
    public function enrollStudent(Request $request, string $id): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.manage_students', $class, 'لا يمكنك تعديل طلاب فصل مدرس آخر.');

        $validated = $request->validate([
            'student_id' => 'required|uuid|exists:tenant.students,id',
        ]);

        $class->students()->syncWithoutDetaching([
            $validated['student_id'] => [
                'id' => (string) Str::uuid(),
                'status' => 'active',
                'enrolled_at' => now(),
            ],
        ]);

        return ApiResponse::success(['message' => 'Student enrolled into class successfully.'], Response::HTTP_CREATED);
    }

    /**
     * Remove student from class roster.
     */
    public function removeStudent(Request $request, string $id, string $studentId): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.manage_students', $class, 'لا يمكنك تعديل طلاب فصل مدرس آخر.');
        $class->students()->detach($studentId);

        return ApiResponse::success(['message' => 'Student removed from class successfully.']);
    }

    /**
     * A teacher (classes.update scope "own") can only make classes for themself; admins can pick any teacher.
     */
    private function guardTeacherChoice(TenantUser $user, ?string $teacherStaffId): void
    {
        if ($teacherStaffId === null || in_array($user->permissionScope('classes.update'), ['branch', 'tenant'], true)) {
            return;
        }

        if ($teacherStaffId !== $user->staff?->id) {
            throw new AuthorizationException('لا يمكنك إسناد الفصل لمدرس آخر.');
        }
    }

    /**
     * A branch-scoped manager can only place classes in their own branches.
     */
    private function guardBranchChoice(TenantUser $user, ?string $branchId): void
    {
        if ($user->permissionScope('classes.create') !== 'branch' && $user->permissionScope('classes.update') !== 'branch') {
            return;
        }

        $branchIds = $user->staff?->branches()->pluck('branches.id') ?? collect();
        if ($branchId === null || ! $branchIds->contains($branchId)) {
            throw new AuthorizationException('يجب اختيار فرع من الفروع المسندة إليك.');
        }
    }
}
