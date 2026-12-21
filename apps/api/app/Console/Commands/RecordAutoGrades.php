<?php

namespace App\Console\Commands;

use App\Domain\Assessment\Services\AutoGradeRecorder;
use App\Models\ExamAttempt;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Console\Command;
use Throwable;

/**
 * One-off catch-up: exams the system graded before it recorded the result have a score but no grade. Safe to repeat;
 * a grade that already exists is never touched.
 */
class RecordAutoGrades extends Command
{
    protected $signature = 'lms:grades:record-auto';

    protected $description = 'Record the missing grades of automatically graded exam attempts in every active tenant';

    public function handle(TenantRunner $runner, AutoGradeRecorder $grades): int
    {
        $failed = false;
        foreach (Tenant::where('status', 'active')->get() as $tenant) {
            try {
                $count = $runner->run($tenant, function () use ($grades) {
                    $count = 0;
                    ExamAttempt::whereIn('status', ['submitted', 'graded'])->whereNotNull('score')
                        ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('grades')
                            ->whereColumn('grades.student_id', 'exam_attempts.student_id')
                            ->whereColumn('grades.gradable_id', 'exam_attempts.exam_id')
                            ->where('grades.gradable_type', 'exam'))
                        ->pluck('id')
                        ->each(function (string $id) use ($grades, &$count) {
                            $count += $grades->recordExam(ExamAttempt::findOrFail($id)) ? 1 : 0;
                        });

                    return $count;
                });
                $this->info("{$tenant->slug}: {$count}");
            } catch (Throwable $e) {
                $failed = true;
                $this->error("{$tenant->slug}: {$e->getMessage()}");
            }
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
