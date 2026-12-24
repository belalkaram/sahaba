<?php

namespace App\Http\Controllers\Api\Education;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Domain\Platform\Billing\TenantPlanService;
use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\AbacEngine;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class CourseController extends Controller
{
    /** ORG-5: the management creates a subject for a teacher or moves it to another one; a teacher cannot. */
    private function chosenTeacher(TenantUser $user, ?string $staffId): ?string
    {
        if ($staffId === null || $staffId === $user->staff?->id) {
            return $staffId;
        }
        if ($user->permissionScope('courses.update') !== 'tenant') {
            throw new AuthorizationException('اختيار مدرس المادة لإدارة المؤسسة فقط.');
        }
        $teacher = Staff::find($staffId);
        if (! $teacher || ! $teacher->isTeacher() || $teacher->status !== 'active') {
            throw ValidationException::withMessages(['teacher_staff_id' => ['اختر مدرس حسابه مفعّل.']]);
        }

        return $teacher->id;
    }

    /**
     * Authorize action on a course based on role scope.
     */
    protected function authorizeCourse(TenantUser $user, Course $course, string $permission): void
    {
        if (! $user->hasPermissionTo($permission)) {
            throw new AuthorizationException("You do not have permission [$permission] to perform this action.");
        }

        $abacEngine = app(AbacEngine::class);
        if (! $abacEngine->authorize($user, $permission, $course)) {
            throw new AuthorizationException('Forbidden. Denied by ABAC policy.');
        }

        $scope = ScopeResolver::resolveScope($user, $permission);
        if ($scope === 'own') {
            if (! $user->staff || $course->teacher_staff_id !== $user->staff->id) {
                throw new AuthorizationException('You can only modify courses that belong to you.');
            }
        }
    }

    /**
     * List courses accessible to the authenticated user.
     */
    public function index(Request $request, ContentAccessPolicy $policy): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if ($user->hasPermissionTo('courses.view')) {
            // Counters for the course cards: the list never loads modules, so the page must not count relations.
            $query = Course::query()->with(['teacher.user', 'lessons'])->withCount([
                'modules',
                'lessons',
                'lessons as published_lessons_count' => fn ($q) => $q->where('status', 'published'),
                'enrollments' => fn ($q) => $q->where('status', 'active'),
                'exams',
                'assignments',
            ]);
            $query = ScopeResolver::scopeCourses($query, $user, 'courses.view');
            $courses = $query->get();

            $policy->preloadForCourses($user, $courses);
            $coursesWithAccess = $courses->map(function ($course) use ($policy, $user) {
                $courseArray = $course->toArray();
                $courseArray['access'] = $policy->canAccessCourse($user, $course)->toArray();
                $courseArray['has_cover'] = ! empty($course->cover_path);

                return $courseArray;
            });

            return ApiResponse::success(['courses' => $coursesWithAccess]);
        }

        // For student, show enrolled courses and published courses
        if ($user->student) {
            $studentId = $user->student->id;
            $courses = Course::with(['teacher.user', 'lessons' => fn ($q) => $q->where('status', 'published')])
                ->where('status', 'published')
                ->orWhereHas('enrollments', function ($query) use ($studentId) {
                    $query->where('student_id', $studentId)->where('status', 'active');
                })
                ->get();

            $policy->preloadForCourses($user, $courses);
            $coursesWithAccess = $courses->map(function ($course) use ($policy, $user) {
                $courseArray = $course->toArray();
                $courseArray['lessons'] = $course->lessons->map(fn (Lesson $lesson) => $policy->lessonFor($user, $lesson, $course));
                $courseArray['access'] = $policy->canAccessCourse($user, $course)->toArray();

                return $courseArray;
            });

            return ApiResponse::success(['courses' => $coursesWithAccess]);
        }

        return ApiResponse::success(['courses' => []]);
    }

    /**
     * Create a new course.
     */
    public function store(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('courses.create')) {
            throw new AuthorizationException('You do not have permission to create courses.');
        }

        // ADR-012 §5: no new content while the platform invoice is overdue.
        app(TenantPlanService::class)->assertCanGrow((string) app(TenantContext::class)->getTenantId());

        $validated = $request->validate([
            'title' => 'nullable|string|max:255',
            'code' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'level' => 'nullable|string|in:beginner,intermediate,advanced',
            'status' => 'nullable|string|in:draft,published,archived',
            'is_free' => 'nullable|boolean',
            'units_in_order' => 'nullable|boolean',
            'teacher_staff_id' => 'nullable|uuid',
        ]);

        $course = Course::create([
            'teacher_staff_id' => $this->chosenTeacher($user, $validated['teacher_staff_id'] ?? null) ?? $user->staff?->id,
            'title' => $validated['title'] ?? 'New Course',
            'code' => $validated['code'] ?? null,
            'description' => $validated['description'] ?? null,
            'level' => $validated['level'] ?? null,
            'status' => $validated['status'] ?? 'draft',
            'is_free' => $validated['is_free'] ?? false,
            'units_in_order' => $validated['units_in_order'] ?? false,
            'published_at' => ($validated['status'] ?? 'draft') === 'published' ? now() : null,
        ]);

        return ApiResponse::success([
            'message' => 'Course created successfully.',
            'course' => $course->load(['teacher.user']),
        ]);
    }

    /**
     * Show a course.
     */
    public function show(Request $request, string $id, ContentAccessPolicy $policy): JsonResponse
    {
        $course = Course::with(['teacher.user', 'modules.lessons'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        $decision = $policy->canAccessCourse($user, $course);

        if (! $decision->isAllowed() && $user->student) {
            return ApiResponse::error(
                'ACCESS_REQUIRES_SUBSCRIPTION',
                'Access to this course requires an active subscription.',
                Response::HTTP_FORBIDDEN,
                [
                    'access' => $decision->toArray(),
                    'required_package_ids' => $decision->requiredPackageIds,
                    'reason' => $decision->reason,
                ]
            );
        }

        if (! $decision->isAllowed()) {
            throw new AuthorizationException('You are not authorized to view this course.');
        }

        $courseData = $course->toArray();
        if ($user->student) {
            $courseData['modules'] = $course->modules->where('status', 'published')->values()->map(fn ($module) => [
                'lessons' => $module->lessons->where('status', 'published')->values()->map(fn (Lesson $lesson) => $policy->lessonFor($user, $lesson, $course)),
            ] + $module->toArray());
        }
        $courseData['access'] = $decision->toArray();

        return ApiResponse::success(['course' => $courseData]);
    }

    /**
     * Get hierarchical course outline with modules, lessons, materials, access, and progress.
     */
    public function outline(Request $request, string $id, ContentAccessPolicy $policy): JsonResponse
    {
        $course = Course::with([
            'teacher.user',
            'modules' => fn ($q) => $q->orderBy('sort_order', 'asc'),
            'modules.lessons' => fn ($q) => $q->orderBy('sort_order', 'asc'),
            'modules.lessons.materials' => fn ($q) => $q->orderBy('sort_order', 'asc'),
            'modules.lessons.mediaAssets',
            // Lessons created without a module (e.g. «+ درس سريع») belong to the course directly.
            'lessons' => fn ($q) => $q->whereNull('module_id')->orderBy('sort_order', 'asc'),
            'lessons.materials' => fn ($q) => $q->orderBy('sort_order', 'asc'),
            'lessons.mediaAssets',
        ])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $isStudent = (bool) $user->student;

        // Fetch student progress if student
        $progressMap = [];
        if ($isStudent) {
            $lessonIds = $course->modules->flatMap->lessons->pluck('id')->merge($course->lessons->pluck('id'));
            $progressMap = LessonProgress::where('student_id', $user->student->id)
                ->whereIn('lesson_id', $lessonIds)
                ->get()
                ->keyBy('lesson_id');
        }

        $courseDecision = $policy->canAccessCourse($user, $course);

        $mapLesson = function ($lesson) use ($policy, $user, $course, $isStudent, $progressMap) {
            $lessonArray = $isStudent ? $policy->lessonFor($user, $lesson, $course) : $lesson->toArray();
            if ($isStudent) {
                $prog = $progressMap->get($lesson->id);
                $lessonArray['progress'] = $prog ? [
                    'percent' => $prog->percent,
                    'last_position_seconds' => $prog->last_position_seconds,
                    'completed_at' => $prog->completed_at?->toIso8601String(),
                    'watch_seconds' => $prog->watch_seconds,
                ] : [
                    'percent' => 0,
                    'last_position_seconds' => 0,
                    'completed_at' => null,
                    'watch_seconds' => 0,
                ];
            }

            return $lessonArray;
        };

        $visible = fn ($item) => ! $isStudent || $item->status === 'published';
        $modulesData = $course->modules->filter($visible)->values()->map(function ($module) use ($mapLesson, $visible) {
            $lessons = $module->lessons->filter($visible)->values();
            $moduleArray = $module->withoutRelations()->toArray();
            $moduleArray['lessons'] = $lessons->map($mapLesson);

            return $moduleArray;
        });

        // A student only sees published module-less lessons; staff see drafts too.
        $unassigned = $course->lessons
            ->filter($visible)
            ->values()
            ->map($mapLesson);

        return ApiResponse::success([
            'course' => [
                'id' => $course->id,
                'title' => $course->title,
                'code' => $course->code,
                'description' => $course->description,
                'has_cover' => (bool) $course->cover_path,
                'level' => $course->level,
                'status' => $course->status,
                'is_free' => (bool) $course->is_free,
                'is_public' => (bool) $course->is_public,
                'units_in_order' => (bool) $course->units_in_order,
                'teacher' => $course->teacher,
                'access' => $courseDecision->toArray(),
                'modules' => $modulesData,
                'unassigned_lessons' => $unassigned,
            ],
        ]);
    }

    /**
     * Update an existing course with ownership boundary.
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $course = Course::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeCourse($user, $course, 'courses.update');

        $validated = $request->validate([
            'title' => 'sometimes|required|string|max:255',
            'code' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'level' => 'nullable|string|in:beginner,intermediate,advanced',
            'status' => 'nullable|string|in:draft,published,archived',
            'is_free' => 'nullable|boolean',
            'is_public' => 'nullable|boolean',
            'units_in_order' => 'nullable|boolean',
            'teacher_staff_id' => 'nullable|uuid',
        ]);
        if (($validated['teacher_staff_id'] ?? $course->teacher_staff_id) !== $course->teacher_staff_id) {
            $this->chosenTeacher($user, $validated['teacher_staff_id']);
            AuditLogger::log(action: 'course.teacher_changed', entityType: 'Course', entityId: $course->id, payload: ['from' => $course->teacher_staff_id, 'to' => $validated['teacher_staff_id']]);
            // The subject's sections go with it, except those another teacher already takes.
            SchoolClass::where('course_id', $course->id)->where('teacher_staff_id', $course->teacher_staff_id)
                ->update(['teacher_staff_id' => $validated['teacher_staff_id']]);
        }

        if (isset($validated['status']) && $validated['status'] === 'published' && ! $course->published_at) {
            $validated['published_at'] = now();
        }

        $course->update(array_filter($validated, fn ($val) => $val !== null));

        return ApiResponse::success([
            'message' => 'Course updated successfully.',
            'course' => $course->fresh()->load('teacher.user'),
        ]);
    }

    /**
     * Publish course.
     */
    public function publish(Request $request, string $id): JsonResponse
    {
        $course = Course::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeCourse($user, $course, 'courses.publish');

        $course->update([
            'status' => 'published',
            'published_at' => now(),
        ]);

        return ApiResponse::success([
            'message' => 'Course published successfully.',
            'course' => $course->fresh(),
        ]);
    }

    /**
     * Unpublish course (set to draft).
     */
    public function unpublish(Request $request, string $id): JsonResponse
    {
        $course = Course::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeCourse($user, $course, 'courses.publish');

        $course->update([
            'status' => 'draft',
        ]);

        return ApiResponse::success([
            'message' => 'Course unpublished successfully.',
            'course' => $course->fresh(),
        ]);
    }

    /**
     * Delete a course.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $course = Course::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeCourse($user, $course, 'courses.delete');

        $course->delete();

        return ApiResponse::success([
            'message' => 'Course deleted successfully.',
        ]);
    }
}
