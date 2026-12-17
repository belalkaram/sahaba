<?php

namespace App\Domain\Assessment\Services;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Student;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The authenticated student's assignments and exams across every course they are actively enrolled in
 * (GET /me/assignments, GET /me/exams).
 *
 * Isolation, all enforced in the query (fail closed):
 *  - courses: only the student's own `active` enrollments (the same rule as the `self` courses.view scope);
 *    published-but-not-enrolled courses never contribute;
 *  - items: the learner visibility scopes the per-course lists use (Assignment/Exam::visibleToStudents);
 *  - own work only: submissions / attempts are eager loaded with `student_id = this student`;
 *  - release: score and feedback only once released (AssignmentSubmission::isGradeReleased,
 *    Exam::isScoreReleasedToStudents); before that the status never says "graded".
 *
 * Query count is constant in the number of courses: count + page + course + own work (+ questions count inline).
 *
 * @phpstan-type Filters array{course_id?: string|null, upcoming?: bool|null, per_page?: int|null}
 */
class StudentAssessmentFeed
{
    public const DEFAULT_PER_PAGE = 50;

    public const MAX_PER_PAGE = 100;

    /** @param  Filters  $filters */
    public function assignments(Student $student, array $filters): LengthAwarePaginator
    {
        $query = Assignment::query()
            ->visibleToStudents()
            ->whereIn('course_id', $this->activeCourseIds($student))
            ->with([
                'course:id,title,code',
                'submissions' => fn ($q) => $q->where('student_id', $student->id)->orderByDesc('attempt_number'),
            ]);

        $this->filterCourse($query, $filters);

        if (! empty($filters['upcoming'])) {
            $query->where('due_at', '>', now())->orderBy('due_at');
        } else {
            $query->latest();
        }

        return $query->orderBy('id')
            ->paginate($this->perPage($filters))
            ->through(fn (Assignment $assignment) => $this->presentAssignment($assignment));
    }

    /** @param  Filters  $filters */
    public function exams(Student $student, array $filters): LengthAwarePaginator
    {
        $query = Exam::query()
            ->visibleToStudents()
            ->whereIn('course_id', $this->activeCourseIds($student))
            ->withCount('questions')
            ->with([
                'course:id,title,code',
                'attempts' => fn ($q) => $q->where('student_id', $student->id)->orderByDesc('attempt_number'),
            ]);

        $this->filterCourse($query, $filters);

        if (! empty($filters['upcoming'])) {
            $query->where(fn (Builder $q) => $q->whereNull('closes_at')->orWhere('closes_at', '>', now()))
                ->orderByRaw('closes_at asc nulls last');
        } else {
            $query->latest();
        }

        return $query->orderBy('id')
            ->paginate($this->perPage($filters))
            ->through(fn (Exam $exam) => $this->presentExam($exam));
    }

    /** Sub-query, so the course list never leaves the database and the query count does not grow with it. */
    private function activeCourseIds(Student $student): Builder
    {
        return Enrollment::query()
            ->select('course_id')
            ->where('student_id', $student->id)
            ->where('status', 'active');
    }

    /** @param  Filters  $filters */
    private function filterCourse(Builder $query, array $filters): void
    {
        if (! empty($filters['course_id'])) {
            $query->where('course_id', $filters['course_id']);
        }
    }

    /** @param  Filters  $filters */
    private function perPage(array $filters): int
    {
        return min(self::MAX_PER_PAGE, max(1, (int) ($filters['per_page'] ?? self::DEFAULT_PER_PAGE)));
    }

    /** @return array<string, mixed> */
    private function presentAssignment(Assignment $assignment): array
    {
        /** @var AssignmentSubmission|null $latest */
        $latest = $assignment->submissions->first();

        return [
            'id' => $assignment->id,
            'course_id' => $assignment->course_id,
            'lesson_id' => $assignment->lesson_id,
            'title' => $assignment->title,
            'description' => $assignment->description,
            'points_possible' => $assignment->points_possible,
            'due_at' => $assignment->due_at?->toIso8601String(),
            'allow_late' => $assignment->allow_late,
            'late_penalty_percent' => $assignment->late_penalty_percent,
            'allow_resubmission' => $assignment->allow_resubmission,
            'max_file_size_mb' => $assignment->max_file_size_mb,
            'allowed_file_types' => $assignment->allowed_file_types,
            'status' => $assignment->status,
            'course' => $this->presentCourse($assignment),
            'my_status' => $latest === null ? 'pending' : ($latest->isGradeReleased() ? 'graded' : 'submitted'),
            'my_submission' => $latest === null ? null : $this->presentSubmission($latest),
        ];
    }

    /** @return array<string, mixed> */
    private function presentSubmission(AssignmentSubmission $submission): array
    {
        $released = $submission->isGradeReleased();

        return [
            'id' => $submission->id,
            'assignment_id' => $submission->assignment_id,
            'attempt_number' => $submission->attempt_number,
            'submitted_at' => $submission->submitted_at?->toIso8601String(),
            'is_late' => $submission->is_late,
            // "graded" only once released: an unreleased grade must not be inferable from the status.
            'status' => $released ? 'graded' : 'submitted',
            'is_grade_published' => $released,
            'score' => $released ? $submission->score : null,
            'feedback' => $released ? $submission->feedback : null,
        ];
    }

    /** @return array<string, mixed> */
    private function presentExam(Exam $exam): array
    {
        /** @var ExamAttempt|null $latest */
        $latest = $exam->attempts->first();
        $released = $exam->isScoreReleasedToStudents();
        $attemptsCount = $exam->attempts->count();

        $myStatus = match (true) {
            $latest === null => 'not_started',
            $latest->status === 'in_progress' => 'in_progress',
            $released && $latest->score !== null => 'graded',
            default => 'submitted',
        };

        return [
            'id' => $exam->id,
            'course_id' => $exam->course_id,
            'title' => $exam->title,
            'description' => $exam->description,
            'opens_at' => $exam->opens_at?->toIso8601String(),
            'closes_at' => $exam->closes_at?->toIso8601String(),
            'duration_minutes' => $exam->duration_minutes,
            'max_attempts' => $exam->max_attempts,
            'total_points' => $exam->total_points,
            'passing_score' => $exam->passing_score,
            'show_results' => $exam->show_results,
            'allow_split_sessions' => $exam->allow_split_sessions,
            'status' => $exam->status,
            'is_published' => $exam->is_published,
            'is_grades_published' => $exam->is_grades_published,
            'questions_count' => $exam->questions_count,
            'course' => $this->presentCourse($exam),
            'my_status' => $myStatus,
            'my_attempts_count' => $attemptsCount,
            'can_attempt' => $exam->isOpen() && $attemptsCount < $exam->max_attempts,
            'my_attempt' => $latest === null ? null : [
                'id' => $latest->id,
                'attempt_number' => $latest->attempt_number,
                'status' => $latest->status,
                'started_at' => $latest->started_at?->toIso8601String(),
                'submitted_at' => $latest->submitted_at?->toIso8601String(),
                'score' => $released && $latest->status !== 'in_progress' ? $latest->score : null,
            ],
        ];
    }

    /** @return array{id: string, title: string, code: string|null}|null */
    private function presentCourse(Assignment|Exam $item): ?array
    {
        $course = $item->course;

        return $course === null ? null : ['id' => $course->id, 'title' => $course->title, 'code' => $course->code];
    }
}
