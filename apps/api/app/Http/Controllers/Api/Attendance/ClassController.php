<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Services\ClassArchiver;
use App\Domain\Attendance\Services\ClassMembership;
use App\Domain\Attendance\Services\ClassSubjectRules;
use App\Http\Controllers\Controller;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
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
            ? ['teacher.user', 'branch', 'course:id,title,teacher_staff_id']
            : ['teacher.user', 'students', 'branch', 'course:id,title,teacher_staff_id'];

        $query = SchoolClass::with($relations)->withCount('students');
        $query = ScopeResolver::scopeClasses($query, $user, 'classes.view');

        $filters = $request->validate([
            'branch_id' => 'nullable|uuid',
            'course_id' => 'nullable|uuid',
            'teacher_staff_id' => 'nullable|uuid',
            'status' => 'nullable|string|in:active,archived',
        ]);
        foreach (array_filter($filters) as $column => $value) {
            $query->where($column, $value);
        }

        $classes = $query->orderBy('name')->get();

        return ApiResponse::success(['classes' => $classes]);
    }

    /**
     * Create a class.
     */
    public function store(Request $request, ClassSubjectRules $rules): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'branch_id' => 'nullable|uuid|exists:tenant.branches,id',
            'teacher_staff_id' => 'nullable|uuid|exists:tenant.staff,id',
            'course_id' => 'nullable|uuid|exists:tenant.courses,id',
            'capacity' => 'nullable|integer|min:1|max:5000',
            'status' => 'nullable|string|in:active,archived',
        ]);

        /** @var TenantUser $user */
        $user = $request->user();

        $this->guardBranchChoice($user, $validated['branch_id'] ?? null);

        $class = SchoolClass::create($rules->resolve($user, $validated) + [
            'branch_id' => $validated['branch_id'] ?? null,
            'capacity' => $validated['capacity'] ?? null,
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'status' => $validated['status'] ?? 'active',
        ]);

        return ApiResponse::success(['class' => $class->load(['teacher.user', 'branch', 'course:id,title,teacher_staff_id'])], Response::HTTP_CREATED);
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
            'course:id,title,teacher_staff_id',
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
    public function update(Request $request, string $id, ClassSubjectRules $rules, ClassArchiver $archiver): JsonResponse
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
            'course_id' => 'nullable|uuid|exists:tenant.courses,id',
            'capacity' => 'nullable|integer|min:1|max:5000',
            'status' => 'nullable|string|in:active,archived',
        ]);

        if (array_key_exists('branch_id', $validated) && $validated['branch_id'] !== $class->branch_id) {
            $this->guardBranchChoice($user, $validated['branch_id']);
        }

        $archive = ($validated['status'] ?? null) === 'archived' && $class->status !== 'archived';
        $class->update($rules->resolve($user, $validated, $class) + array_filter($validated, fn ($value, $key) => $key !== 'status' || $value !== null, ARRAY_FILTER_USE_BOTH));
        if ($archive) {
            $archiver->archive($class);
        }

        return ApiResponse::success(['class' => $class->fresh()->load(['teacher.user', 'branch', 'course:id,title,teacher_staff_id'])]);
    }

    /**
     * Delete a class. One that has sessions or paper tests is archived instead, so no attendance is ever lost.
     */
    public function destroy(Request $request, string $id, ClassArchiver $archiver): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.delete', $class, 'لا يمكنك حذف فصل مدرس آخر.');

        if ($class->hasHistory()) {
            $archiver->archive($class);
            AuditLogger::log(action: 'class.archived', entityType: 'SchoolClass', entityId: $class->id, payload: ['name' => $class->name]);

            return ApiResponse::success(['archived' => true, 'message' => 'للشعبة حصص مسجّلة، فتمت أرشفتها بدل حذفها وكل سجلاتها محفوظة.']);
        }

        AuditLogger::log(action: 'class.deleted', entityType: 'SchoolClass', entityId: $class->id, payload: ['name' => $class->name]);
        $class->delete();

        return ApiResponse::success(['archived' => false, 'message' => 'Class deleted successfully.']);
    }

    /**
     * Enroll student into class.
     */
    public function enrollStudent(Request $request, string $id, ClassMembership $membership): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.manage_students', $class, 'لا يمكنك تعديل طلاب فصل مدرس آخر.');

        $validated = $request->validate([
            'student_id' => 'required|uuid|exists:tenant.students,id',
            'mode' => ['nullable', 'string', Rule::in(ClassMembership::MODES)],
            'override_capacity' => 'nullable|boolean',
            'reason' => 'required_if:override_capacity,true,1|nullable|string|min:3|max:500',
        ]);

        $membership->add(
            $class,
            Student::findOrFail($validated['student_id']),
            $request->user(),
            $validated['mode'] ?? null,
            $request->boolean('override_capacity'),
            $validated['reason'] ?? null,
        );

        return ApiResponse::success(['message' => 'Student enrolled into class successfully.'], Response::HTTP_CREATED);
    }

    /**
     * How a member studies: online, offline or both (OD-32).
     */
    public function updateStudent(Request $request, string $id, string $studentId, ClassMembership $membership): JsonResponse
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.manage_students', $class, 'لا يمكنك تعديل طلاب فصل مدرس آخر.');
        $validated = $request->validate(['mode' => ['required', 'string', Rule::in(ClassMembership::MODES)]]);

        $student = $class->students()->findOrFail($studentId);
        $membership->setMode($class, $student, $validated['mode']);

        return ApiResponse::success(['student_id' => $student->id, 'mode' => $validated['mode']]);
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
