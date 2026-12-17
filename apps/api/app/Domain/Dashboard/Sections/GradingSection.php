<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Domain\Dashboard\Support\StaffPermission;
use App\Models\AssignmentSubmission;
use App\Models\Course;
use App\Models\ExamAttempt;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;

/**
 * Work waiting to be graded in the caller's courses (same rules as `GET /grading/pending`): assignment
 * submissions under `assignments.grade`, exam attempts under `exams.grade`. Each part is counted only when its
 * permission is held.
 */
class GradingSection implements DashboardSection
{
    public function __construct(private readonly StaffPermission $permission) {}

    public function key(): string
    {
        return 'grading';
    }

    public function module(): ?string
    {
        return 'assessment';
    }

    public function permissions(): array
    {
        return ['assignments.grade', 'exams.grade'];
    }

    public function compute(TenantUser $user): array
    {
        $submissions = $this->permission->grants($user, 'assignments.grade')
            ? AssignmentSubmission::query()
                ->pendingGrading()
                ->whereHas('assignment', fn (Builder $q) => $q->whereIn('course_id', $this->gradableCourses($user, 'assignments.grade')))
                ->count()
            : 0;

        $attempts = $this->permission->grants($user, 'exams.grade')
            ? ExamAttempt::query()
                ->pendingGrading()
                ->whereHas('exam', fn (Builder $q) => $q->whereIn('course_id', $this->gradableCourses($user, 'exams.grade')))
                ->count()
            : 0;

        return [
            'pending_count' => $submissions + $attempts,
            'pending_submissions' => $submissions,
            'pending_attempts' => $attempts,
        ];
    }

    private function gradableCourses(TenantUser $user, string $permission): Builder
    {
        return ScopeResolver::scopeCourses(Course::query(), $user, $permission)->select('courses.id');
    }
}
