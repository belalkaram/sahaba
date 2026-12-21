<?php

namespace App\Domain\Assessment\Services;

use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Grade;

/**
 * Writes the result of automatic grading to the grade book. Work with an essay answer still ungraded is left for the
 * teacher (the manual grading endpoints write that grade). A student's best result is kept across attempts.
 */
class AutoGradeRecorder
{
    public function recordExam(ExamAttempt $attempt): ?Grade
    {
        $exam = $attempt->exam()->first();
        if (! $exam instanceof Exam || $attempt->score === null || $attempt->answers()->whereNull('awarded_points')->exists()) {
            return null;
        }

        return $this->write('exam', $exam->id, $attempt->student_id, (float) $attempt->score, (float) $exam->total_points, $exam->isScoreReleasedToStudents());
    }

    public function recordAssignment(AssignmentSubmission $submission, Assignment $assignment, bool $overwrite = false): ?Grade
    {
        if ($submission->score === null) {
            return null;
        }

        return $this->write('assignment', $assignment->id, $submission->student_id, (float) $submission->score, (float) $assignment->points_possible, (bool) $submission->is_grade_published, $overwrite);
    }

    private function write(string $type, string $id, string $studentId, float $score, float $max, bool $published, bool $overwrite = false): Grade
    {
        $max = $max > 0 ? $max : 100.0;
        $existing = Grade::where('student_id', $studentId)->where('gradable_type', $type)->where('gradable_id', $id)->first();
        if ($existing && ! $overwrite && (float) $existing->score >= $score) {
            return $existing;
        }

        return Grade::updateOrCreate(
            ['student_id' => $studentId, 'gradable_type' => $type, 'gradable_id' => $id],
            [
                'score' => $score,
                'max_score' => $max,
                'percentage' => round(($score / $max) * 100, 2),
                'is_published' => $published || (bool) $existing?->is_published,
                'graded_at' => now(),
            ],
        );
    }
}
