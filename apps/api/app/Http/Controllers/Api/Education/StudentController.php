<?php

namespace App\Http\Controllers\Api\Education;

use App\Domain\Identity\Services\AccountMailer;
use App\Domain\Identity\Services\UserManagementService;
use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\StudentAnalyticsSnapshot;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantProfile;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class StudentController extends Controller
{
    public function __construct(
        protected UserManagementService $userService
    ) {}

    /**
     * List all students in the tenant.
     * Requires 'students.view' permission.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('students.view')) {
            throw new AuthorizationException('Forbidden. You do not have permission to view student data.');
        }

        $validated = $request->validate([
            'grade_level' => 'nullable|string|max:50',
            'status' => 'nullable|string|in:active,suspended,graduated,inactive',
            'without_parent' => 'nullable|boolean',
            'teacher_id' => 'nullable|uuid',
            'search' => 'nullable|string|max:120',
            'page' => 'nullable|integer|min:1',
            'per_page' => 'nullable|integer|min:1',
            'include' => 'nullable|string|in:analytics',
            'fields' => 'nullable|string|in:options',
        ]);

        // `fields=options`: what a picker shows. The full list carries parents and enrolments (2.6 MB for 2000 students).
        $options = ($validated['fields'] ?? null) === 'options';
        $with = $options ? ['user:id,name,email,phone'] : ['user', 'parents.user', 'enrollments.course'];
        $query = ScopeResolver::scopeStudents(Student::with($with), $user, 'students.view')
            ->when($options, fn ($q) => $q->select(['students.id', 'students.user_id', 'student_code', 'grade_level', 'students.status', 'students.created_at']));

        if (! empty($validated['grade_level'])) {
            $query->where('grade_level', $validated['grade_level']);
        }

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (! empty($validated['teacher_id'])) {
            $teacher = $validated['teacher_id'];
            $query->where(fn ($q) => $q->whereHas('classes', fn ($c) => $c->where('teacher_staff_id', $teacher))
                ->orWhereHas('enrollments.course', fn ($c) => $c->where('teacher_staff_id', $teacher)));
        }

        if ($request->boolean('without_parent')) {
            $query->doesntHave('parents');
        }

        if (! empty($validated['search'])) {
            $search = $validated['search'];
            $query->where(function ($q) use ($search) {
                $q->where('student_code', 'like', "%{$search}%")
                    ->orWhereHas('user', function ($uq) use ($search) {
                        $uq->where('name', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        // Progressive loading: with `page` / `per_page` the list is paged (max 100 per page) and the response keeps the
        // same `data.students` shape plus `meta.pagination`. Without them the legacy full list is returned.
        if (array_key_exists('page', $validated) || array_key_exists('per_page', $validated)) {
            $perPage = max(1, min(100, (int) ($validated['per_page'] ?? 20)));
            $page = $query->orderBy('created_at')->orderBy('id')->paginate($perPage);
            $students = $page->getCollection();
            $this->attachAnalytics($request, $user, $students);

            return ApiResponse::success(['students' => $students], 200, [
                'pagination' => [
                    'total' => $page->total(),
                    'page' => $page->currentPage(),
                    'per_page' => $page->perPage(),
                    'last_page' => $page->lastPage(),
                ],
            ]);
        }

        $students = $query->get();
        $this->attachAnalytics($request, $user, $students);

        return ApiResponse::success(['students' => $students]);
    }

    /**
     * `include=analytics`: attach each student's pre-computed overall snapshot in ONE query (instead of one dashboard
     * request per student). Only for students the caller may see analytics for (same scope rule as the dashboard).
     *
     * @param  Collection<int, Student>  $students
     */
    private function attachAnalytics(Request $request, TenantUser $user, $students): void
    {
        if ($request->input('include') !== 'analytics' || $students->isEmpty() || ! $user->hasPermissionTo('analytics.view')) {
            return;
        }

        $ids = $students->pluck('id')->all();
        $allowed = ScopeResolver::scopeStudents(Student::query()->whereIn('id', $ids), $user, 'analytics.view')->pluck('id')->flip();
        $snapshots = StudentAnalyticsSnapshot::whereIn('student_id', $allowed->keys()->all())->whereNull('course_id')->get()->keyBy('student_id');

        foreach ($students as $student) {
            $student->setAttribute('analytics', $allowed->has($student->id) ? $snapshots->get($student->id) : null);
        }
    }

    /**
     * Show student profile and details.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $student = Student::with(['user', 'parents.user', 'enrollments.course'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        $isSelf = $user->student && $user->student->id === $student->id;

        if (! $isSelf && ! ScopeResolver::canAccess($user, 'students.view', $student)) {
            throw new AuthorizationException('Forbidden. You do not have permission to view student data.');
        }

        return ApiResponse::success(['student' => $student]);
    }

    /**
     * Create a new student.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('students.create')) {
            throw new AuthorizationException('Forbidden. You do not have permission to create students.');
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'password' => 'nullable|string|min:6',
            'grade_level' => 'nullable|string|max:50',
            'student_code' => 'nullable|string|max:50',
            'country' => 'nullable|string|size:2|alpha',
            'parent_id' => 'nullable|string',
            'parent_name' => 'nullable|string|max:255',
            'parent_phone' => 'nullable|string|max:30',
            'relation_type' => 'nullable|string|in:father,mother,guardian',
        ]);

        $parentRequired = TenantProfile::parentRequired(TenantProfile::currentType());
        $hasParent = ! empty($validated['parent_id']) || ! empty($validated['parent_name']) || ! empty($validated['parent_phone']);
        if ($parentRequired && empty($validated['parent_id']) && (empty($validated['parent_name']) || empty($validated['parent_phone']))) {
            throw ValidationException::withMessages([
                'parent' => ['بيانات ولي الأمر إلزامية (يرجى اختيار ولي أمر موجود، أو إدخال اسم ورقم هاتف ولي الأمر).'],
            ]);
        }
        if (! $parentRequired && $hasParent) {
            // ADR-012: a content creator's learners are adults; parent data is refused, not stored.
            throw ValidationException::withMessages(['parent' => ['هذا الحساب لا يستخدم أولياء الأمور.']]);
        }

        $student = $this->userService->createStudent($validated, $user);
        app(AccountMailer::class)->welcome($student->user->email, $student->user->name, app(TenantContext::class)->getTenantOrFail(), selfSignup: false);

        return ApiResponse::success(['student' => $student], Response::HTTP_CREATED);
    }

    /**
     * Update an existing student.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('students.update')) {
            throw new AuthorizationException('Forbidden. You do not have permission to update students.');
        }

        $student = Student::with('user')->findOrFail($id);
        $this->assertInScope($user, $student);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'grade_level' => 'nullable|string|max:50',
            'status' => 'sometimes|string|in:active,suspended',
        ]);

        $updated = $this->userService->updateStudent($student, $validated, $user);

        return ApiResponse::success(['student' => $updated]);
    }

    /**
     * Suspend a student.
     */
    public function suspend(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('students.update') && ! $user->hasPermissionTo('users.suspend')) {
            throw new AuthorizationException('Forbidden. You do not have permission to suspend students.');
        }

        $student = Student::with('user')->findOrFail($id);
        $this->assertInScope($user, $student);
        $updated = $this->userService->setStudentStatus($student, 'suspended', $user);

        return ApiResponse::success(['student' => $updated, 'message' => 'Student suspended successfully.']);
    }

    /**
     * Activate a student.
     */
    public function activate(Request $request, string $id): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('students.update') && ! $user->hasPermissionTo('users.suspend')) {
            throw new AuthorizationException('Forbidden. You do not have permission to activate students.');
        }

        $student = Student::with('user')->findOrFail($id);
        $this->assertInScope($user, $student);
        $updated = $this->userService->setStudentStatus($student, 'active', $user);

        return ApiResponse::success(['student' => $updated, 'message' => 'Student activated successfully.']);
    }

    /**
     * Holding an update permission is not enough: the student must be inside the holder's scope.
     */
    private function assertInScope(TenantUser $user, Student $student): void
    {
        $allowed = ScopeResolver::canAccess($user, 'students.update', $student)
            || ScopeResolver::canAccess($user, 'users.suspend', $student);

        if (! $allowed) {
            throw new AuthorizationException('Forbidden. This student is outside your scope.');
        }
    }
}
