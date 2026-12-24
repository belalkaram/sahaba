<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Models\ClassSession;
use App\Models\OfflineHomeworkCheck;
use App\Models\TenantUser;
use Illuminate\Support\Facades\DB;

/** Marks who did the paper homework of a session. "Not done" tells the student and the parents once per session. */
class HomeworkCheckRecorder
{
    public function __construct(
        private readonly PaperWorkRoster $roster,
        private readonly NotificationFanOut $fanOut,
    ) {}

    /**
     * @param  list<array{student_id: string, status: string, note?: ?string}>  $items
     * @return array{checks: list<OfflineHomeworkCheck>, skipped: list<string>} skipped: students who are not in this session
     */
    public function record(ClassSession $session, array $items, TenantUser $actor): array
    {
        $allowed = $this->roster->allowed($session->schoolClass, $session->id);
        $items = collect($items)->keyBy('student_id'); // the last mark for a student wins
        [$mine, $skipped] = $items->partition(fn (array $item, string $studentId) => $allowed->has($studentId));

        $checks = DB::connection('tenant')->transaction(fn () => $mine->map(fn (array $item) => OfflineHomeworkCheck::updateOrCreate(
            ['session_id' => $session->id, 'student_id' => $item['student_id']],
            [
                'status' => $item['status'],
                'note' => $item['note'] ?? null,
                'checked_by_staff_id' => $actor->staff?->id,
                'checked_at' => now(),
            ],
        ))->values());

        $missing = $checks->where('status', 'not_done')->pluck('student_id');
        if ($missing->isNotEmpty()) {
            $this->fanOut->toStudents(
                NotificationCatalog::HOMEWORK_MISSING,
                $missing,
                ['title' => $session->title ?: ($session->schoolClass->name ?? 'الحصة')],
                '/student/attendance',
                'homework_missing:'.$session->id,
            );
        }

        return ['checks' => $checks->all(), 'skipped' => $skipped->keys()->all()];
    }
}
