<?php

namespace App\Domain\Billing\Services;

use App\Domain\Billing\ValueObjects\ContentAccessDecision;
use App\Models\Course;
use App\Models\CourseModule;
use App\Models\Enrollment;
use App\Models\Entitlement;
use App\Models\Exam;
use App\Models\Lesson;
use App\Models\Meeting;
use App\Models\Package;
use App\Models\PackageEntitlement;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Support\Collection;

class ContentAccessPolicy
{
    /**
     * Per-instance (= per-request) lookups. Listing N courses used to cost 4 queries per course; the lookups below are
     * loaded once by preloadForCourses() and the decisions are memoised, so a list costs a constant number of queries.
     * Everything falls back to the original per-course queries when nothing was preloaded.
     */
    /** @var array<string, ContentAccessDecision> */
    private array $decisions = [];

    /** @var array<string, Enrollment|null> studentId|courseId => active enrollment */
    private array $enrollments = [];

    /** @var array<string, Collection<int, Entitlement>> studentId => entitlements (relevant keys) */
    private array $entitlements = [];

    /** @var Collection<int, PackageEntitlement>|null */
    private ?Collection $packageEntitlements = null;

    /** @var array<string, array<string, true>> studentId|courseId => ids of the units still locked */
    private array $lockedUnits = [];

    /** @var string[]|null */
    private ?array $activePackageIds = null;

    /**
     * Load everything canAccessCourse() needs for these courses in a constant number of queries.
     *
     * @param  iterable<Course>  $courses
     */
    public function preloadForCourses(?TenantUser $user, iterable $courses): void
    {
        $courses = collect($courses);
        if ($courses->isEmpty() || ! $user?->student) {
            return;
        }

        $studentId = $user->student->id;
        $courseIds = $courses->pluck('id')->all();
        $keys = array_merge(['all_courses', 'ONLINE_ACCESS'], array_map(fn ($id) => 'course:'.$id, $courseIds));

        $active = Enrollment::where('student_id', $studentId)->where('status', 'active')->whereIn('course_id', $courseIds)->get();
        foreach ($courseIds as $id) {
            $this->enrollments[$studentId.'|'.$id] = $active->firstWhere('course_id', $id);
        }

        $this->entitlements[$studentId] = Entitlement::where('student_id', $studentId)->whereIn('entitlement_key', $keys)->get();
        $this->packageEntitlements = PackageEntitlement::whereIn('entitlement_key', $keys)->get(['entitlement_key', 'package_id']);
    }

    /** Drop preloaded state (use when the same instance outlives a data change). */
    public function flush(): void
    {
        $this->decisions = $this->enrollments = $this->entitlements = $this->lockedUnits = [];
        $this->packageEntitlements = $this->activePackageIds = null;
    }

    /**
     * Check if user can access a specific course.
     */
    public function canAccessCourse(?TenantUser $user, Course $course): ContentAccessDecision
    {
        if ($user === null) {
            return ContentAccessDecision::deny('unauthenticated');
        }

        $memo = $user->id.'|'.$course->id;

        return $this->decisions[$memo] ??= $this->decideCourseAccess($user, $course);
    }

    private function decideCourseAccess(TenantUser $user, Course $course): ContentAccessDecision
    {

        // 1. Staff: the course must be in their scope (own course, assigned, branch or tenant) — R-AUD-1.
        if ($user->staff || $user->type === 'staff') {
            return ScopeResolver::canAccess($user, 'courses.view', $course) || ScopeResolver::canAccess($user, 'courses.update', $course)
                ? ContentAccessDecision::allow()
                : ContentAccessDecision::deny('forbidden');
        }

        // 2. Student check
        if (! $user->student) {
            return ContentAccessDecision::deny('forbidden');
        }

        // Draft courses not visible to students
        if ($course->status !== 'published') {
            return ContentAccessDecision::deny('draft');
        }

        // Free courses require active enrollment only
        if ($course->is_free) {
            $enrollment = $this->activeEnrollment($user->student->id, $course->id);

            if (! $enrollment) {
                return ContentAccessDecision::deny('not_enrolled', $this->getPackageIdsForCourse($course));
            }

            if ($enrollment->mode === 'offline') {
                return ContentAccessDecision::deny('offline_mode_restricted');
            }

            return ContentAccessDecision::allow();
        }

        $packageIds = $this->getPackageIdsForCourse($course);

        // Check active enrollment
        $enrollment = $this->activeEnrollment($user->student->id, $course->id);

        if (! $enrollment) {
            return ContentAccessDecision::deny('not_enrolled', $packageIds);
        }

        if ($enrollment->mode === 'offline') {
            return ContentAccessDecision::deny('offline_mode_restricted');
        }

        // Check active entitlement covering this course
        return $this->evaluateEntitlement($user->student->id, $course, $packageIds);
    }

    /**
     * Check if user can access a specific lesson.
     *
     * Callers listing a course's lessons (outline, lesson list) pass the course they already hold, so N lessons cost
     * no query per lesson (PERF-03). A course that is not the lesson's own is ignored and the real one is loaded.
     */
    public function canAccessLesson(?TenantUser $user, Lesson $lesson, ?Course $course = null): ContentAccessDecision
    {
        if ($course === null || $course->getKey() !== $lesson->course_id) {
            $course = $lesson->course ?? Course::find($lesson->course_id);
        }
        if (! $course) {
            return ContentAccessDecision::deny('not_found');
        }

        // 0. A learner sees a lesson only while it is published and inside the dates the teacher chose (ORG-1).
        if ($user === null || ! ($user->staff || $user->type === 'staff')) {
            $schedule = $this->lessonSchedule($lesson);
            if ($schedule !== null) {
                return ContentAccessDecision::deny($schedule);
            }
        }

        // 1. A free preview lesson is open without a subscription, but only once its course is published:
        //    a draft course stays hidden from learners (staff still reach it through the course decision).
        if ($lesson->is_free_preview && $course->status === 'published') {
            return ContentAccessDecision::allow();
        }

        if ($user === null) {
            return ContentAccessDecision::deny('unauthenticated');
        }

        // 2. Staff and learners alike follow the course decision (staff: course in scope — R-AUD-1).

        $decision = $this->canAccessCourse($user, $course);
        if ($decision->isAllowed() && $user->student && $lesson->module_id && $course->units_in_order
            && isset($this->lockedUnitsOf($user->student->id, $course)[$lesson->module_id])) {
            return ContentAccessDecision::deny('previous_unit');
        }

        return $decision;
    }

    private function lessonSchedule(Lesson $lesson): ?string
    {
        return match (true) {
            $lesson->status !== null && $lesson->status !== 'published' => 'draft',
            $lesson->available_from?->isFuture() ?? false => 'not_open_yet',
            $lesson->available_until?->isPast() ?? false => 'closed',
            default => null,
        };
    }

    /**
     * ORG-5: with `units_in_order`, a unit opens after every published lesson of the units before it is finished.
     * A lesson whose dates are over holds nobody back. Two queries per course, whatever the number of lessons.
     *
     * @return array<string, true>
     */
    private function lockedUnitsOf(string $studentId, Course $course): array
    {
        return $this->lockedUnits[$studentId.'|'.$course->id] ??= (function () use ($studentId, $course) {
            $open = CourseModule::query()->where('course_id', $course->id)->where('status', 'published')
                ->orderBy('sort_order')->orderBy('created_at')->orderBy('id')->pluck('id');
            $unfinished = Lesson::query()->where('course_id', $course->id)->where('status', 'published')->whereNotNull('module_id')
                ->where(fn ($q) => $q->whereNull('available_until')->orWhere('available_until', '>', now()))
                ->whereNotExists(fn ($q) => $q->from('lesson_progress')->whereColumn('lesson_progress.lesson_id', 'lessons.id')
                    ->where('lesson_progress.student_id', $studentId)->whereNotNull('completed_at'))
                ->distinct()->pluck('module_id')->flip();

            $locked = [];
            $held = false;
            foreach ($open as $id) {
                if ($held) {
                    $locked[$id] = true;
                }
                $held = $held || $unfinished->has($id);
            }

            return $locked;
        })();
    }

    /**
     * What a learner may read of a lesson: without access, its title and its place in the plan only. A video's address
     * is never here; `GET /media/{id}/embed` gives it after the same decision.
     *
     * @return array<string, mixed>
     */
    public function lessonFor(TenantUser $user, Lesson $lesson, Course $course): array
    {
        $decision = $this->canAccessLesson($user, $lesson, $course);
        $data = $lesson->toArray();
        if (! $decision->isAllowed() && ! $user->staff) {
            $data = ['content' => null, 'ref_id' => null] + $data;
            foreach (['materials', 'media_assets'] as $relation) {
                if (array_key_exists($relation, $data)) {
                    $data[$relation] = [];
                }
            }
        }

        return ['access' => $decision->toArray()] + $data;
    }

    /**
     * Check if user can attempt an exam.
     */
    public function canAttemptExam(?TenantUser $user, Exam $exam): ContentAccessDecision
    {
        if ($user === null) {
            return ContentAccessDecision::deny('unauthenticated');
        }

        if (($user->staff || $user->type === 'staff') && ($user->hasPermissionTo('exams.view') || $user->hasPermissionTo('exams.grade'))) {
            return ContentAccessDecision::allow();
        }

        $course = $exam->course ?? ($exam->course_id ? Course::find($exam->course_id) : null);
        if ($course) {
            $courseDecision = $this->canAccessCourse($user, $course);
            if (! $courseDecision->isAllowed()) {
                return $courseDecision;
            }
        }

        // If exam requires EXAM_ACCESS entitlement specifically
        if ($user->student) {
            $examEntitlement = Entitlement::where('student_id', $user->student->id)
                ->whereIn('entitlement_key', ['EXAM_ACCESS', 'all_courses'])
                ->get();

            if ($examEntitlement->isNotEmpty() && $examEntitlement->every(fn ($e) => ! $e->isValid())) {
                return ContentAccessDecision::deny('expired');
            }
        }

        return ContentAccessDecision::allow();
    }

    /**
     * Check if user can join a live meeting.
     */
    public function canJoinMeeting(?TenantUser $user, Meeting $meeting): ContentAccessDecision
    {
        if ($user === null) {
            return ContentAccessDecision::deny('unauthenticated');
        }

        // Staff: only lives they host or whose course / class is in their scope (R-AUD-1).
        if ($user->staff || $user->type === 'staff') {
            return ScopeResolver::canAccess($user, 'meetings.view', $meeting) || ScopeResolver::canAccess($user, 'meetings.manage', $meeting)
                ? ContentAccessDecision::allow()
                : ContentAccessDecision::deny('forbidden');
        }

        // Learners: a course live follows the course's paid / enrolled access.
        $course = $meeting->course ?? ($meeting->course_id ? Course::find($meeting->course_id) : null);
        if ($course) {
            return $this->canAccessCourse($user, $course);
        }

        // A class-session live is for the students of that class only.
        if ($meeting->session_id) {
            return ScopeResolver::canAccess($user, 'meetings.view', $meeting)
                ? ContentAccessDecision::allow()
                : ContentAccessDecision::deny('not_in_class');
        }

        // A live linked to nothing has no audience: fail closed.
        return ContentAccessDecision::deny('not_linked');
    }

    /**
     * Evaluate entitlement keys for a student against a course.
     */
    protected function evaluateEntitlement(string $studentId, Course $course, array $packageIds): ContentAccessDecision
    {
        $keys = [
            'course:'.$course->id,
            'all_courses',
            'ONLINE_ACCESS',
        ];

        $entitlements = isset($this->entitlements[$studentId])
            ? $this->entitlements[$studentId]->whereIn('entitlement_key', $keys)->values()
            : Entitlement::where('student_id', $studentId)->whereIn('entitlement_key', $keys)->get();

        if ($entitlements->isEmpty()) {
            return ContentAccessDecision::deny('no_entitlement', $packageIds);
        }

        $hasValid = $entitlements->contains(fn (Entitlement $e) => $e->isValid());

        if ($hasValid) {
            return ContentAccessDecision::allow();
        }

        return ContentAccessDecision::deny('expired', $packageIds);
    }

    /**
     * Find packages that unlock this course.
     *
     * @return string[]
     */
    public function getPackageIdsForCourse(Course $course): array
    {
        $keys = [
            'course:'.$course->id,
            'all_courses',
            'ONLINE_ACCESS',
        ];

        $packageIds = ($this->packageEntitlements !== null
            ? $this->packageEntitlements->whereIn('entitlement_key', $keys)->pluck('package_id')
            : PackageEntitlement::whereIn('entitlement_key', $keys)->pluck('package_id'))
            ->unique()
            ->values()
            ->all();

        if (empty($packageIds)) {
            // Default to all active packages if none explicitly bound
            return $this->activePackageIds ??= Package::where('status', 'active')->pluck('id')->values()->all();
        }

        return $packageIds;
    }

    private function activeEnrollment(string $studentId, string $courseId): ?Enrollment
    {
        $key = $studentId.'|'.$courseId;
        if (array_key_exists($key, $this->enrollments)) {
            return $this->enrollments[$key];
        }

        return Enrollment::where('student_id', $studentId)->where('course_id', $courseId)->where('status', 'active')->first();
    }
}
