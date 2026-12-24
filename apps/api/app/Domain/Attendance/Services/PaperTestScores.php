<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Jobs\ComputeStudentAnalytics;
use App\Models\Grade;
use App\Models\OfflineAssessment;
use App\Models\OfflineAssessmentScore;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Writes the scores of a paper test and mirrors them into the student's published grades. A new score is announced once;
 * a changed one is announced as a correction; saving the same numbers again says nothing.
 */
class PaperTestScores
{
    public function __construct(
        private readonly PaperWorkRoster $roster,
        private readonly NotificationFanOut $fanOut,
        private readonly TenantContext $context,
    ) {}

    /**
     * @param  list<array{student_id: string, score?: float|int|string|null, is_absent?: ?bool, notes?: ?string}>  $items
     * @return array{scores: list<OfflineAssessmentScore>, skipped: list<string>}
     *
     * @throws AttendanceRefused
     */
    public function record(OfflineAssessment $assessment, array $items, TenantUser $actor): array
    {
        $max = (float) $assessment->max_score;
        $items = collect($items)->keyBy('student_id');
        $above = $items->filter(fn (array $item) => empty($item['is_absent']) && (float) ($item['score'] ?? 0) > $max)->keys();
        if ($above->isNotEmpty()) {
            throw new AttendanceRefused('SCORE_ABOVE_MAX', "الدرجة أكبر من الدرجة العظمى ({$assessment->max_score}).", extra: ['max_score' => $max, 'student_ids' => $above->all()]);
        }

        $allowed = $this->roster->allowed($assessment->schoolClass, $assessment->session_id);
        [$mine, $skipped] = $items->partition(fn (array $item, string $studentId) => $allowed->has($studentId));

        [$scores, $published, $updated] = DB::connection('tenant')->transaction(function () use ($assessment, $mine, $actor) {
            OfflineAssessment::whereKey($assessment->id)->lockForUpdate()->first(); // one save at a time, so "changed" is true
            $existing = OfflineAssessmentScore::where('offline_assessment_id', $assessment->id)->get()->keyBy('student_id');
            $scores = $published = $updated = [];

            foreach ($mine as $studentId => $item) {
                $absent = (bool) ($item['is_absent'] ?? false);
                $score = $absent || ! isset($item['score']) ? null : round((float) $item['score'], 2);
                $before = $existing->get($studentId);
                if (! $before && $score === null && ! $absent) {
                    continue; // an empty cell of the sheet
                }
                $hadScore = $before?->score !== null;
                $scores[] = $this->write($assessment, $studentId, $score, $absent, $item['notes'] ?? null, $actor);

                if ($score !== null && ! $hadScore) {
                    $published[] = $studentId;
                } elseif ($hadScore && ($score === null || (float) $before->score !== $score)) {
                    $updated[] = $studentId;
                }
            }

            return [$scores, collect($published), collect($updated)];
        });
        $this->announce($assessment, $published, $updated);

        return ['scores' => $scores, 'skipped' => $skipped->keys()->all()];
    }

    private function write(OfflineAssessment $assessment, string $studentId, ?float $score, bool $absent, ?string $notes, TenantUser $actor): OfflineAssessmentScore
    {
        $row = OfflineAssessmentScore::updateOrCreate(
            ['offline_assessment_id' => $assessment->id, 'student_id' => $studentId],
            ['score' => $score, 'is_absent' => $absent, 'notes' => $notes, 'recorded_by_staff_id' => $actor->staff?->id, 'recorded_at' => now()],
        );

        $grade = ['student_id' => $studentId, 'gradable_type' => 'OfflineAssessment', 'gradable_id' => $assessment->id];
        if ($score === null) {
            Grade::where($grade)->delete(); // absent or cleared: the old number must not stay in the transcript
        } else {
            $max = (float) $assessment->max_score;
            Grade::updateOrCreate($grade, [
                'score' => $score,
                'max_score' => $assessment->max_score,
                'percentage' => $max > 0 ? round($score / $max * 100, 2) : 0,
                'is_published' => true,
                'graded_at' => now(),
            ]);
        }

        return $row;
    }

    /**
     * @param  Collection<int, string>  $published
     * @param  Collection<int, string>  $updated
     */
    private function announce(OfflineAssessment $assessment, Collection $published, Collection $updated): void
    {
        $params = ['title' => $assessment->title];
        if ($published->isNotEmpty()) {
            $this->fanOut->toStudents(NotificationCatalog::GRADE_PUBLISHED, $published, $params, '/student/grades');
        }
        if ($updated->isNotEmpty()) {
            $this->fanOut->toStudents(NotificationCatalog::GRADE_UPDATED, $updated, $params, '/student/grades');
        }

        $tenantId = $this->context->getTenantId();
        if ($tenantId) {
            $published->concat($updated)->each(fn (string $id) => ComputeStudentAnalytics::dispatch($tenantId, $id));
        }
    }
}
