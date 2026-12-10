<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * R5-4: ends a session and, on request, marks every student with no attendance record as absent.
 *
 * PERF-08 / ADR-012: absences are written in bulk and the absence notifications (student and/or parents, OD-33 /
 * P9) are handed to the queued fan-out, so the cost of the request no longer grows per student.
 */
class SessionClosingService
{
    private const INSERT_CHUNK = 500;

    public function __construct(private readonly NotificationFanOut $fanOut) {}

    /** @return int Number of students marked absent */
    public function end(ClassSession $session, ?TenantUser $actor, bool $markAbsentRemaining): int
    {
        return DB::connection('tenant')->transaction(function () use ($session, $actor, $markAbsentRemaining) {
            $session->update([
                'status' => 'completed',
                'ends_at' => $session->ends_at ?? now(),
            ]);

            $class = $session->schoolClass;
            if (! $markAbsentRemaining || ! $class) {
                return 0;
            }

            $absentIds = $class->students()
                ->whereNotIn('students.id', AttendanceRecord::where('session_id', $session->id)->select('student_id'))
                ->pluck('students.id')
                ->map(fn ($id) => (string) $id);
            if ($absentIds->isEmpty()) {
                return 0;
            }

            $this->recordAbsences($session, $absentIds->all(), $actor?->id ?? $class->teacher_staff_id);

            if (TenantSetting::getValue(TenantSetting::NOTIFY_PARENTS_ON_ABSENCE, true)) {
                // Queued after the transaction commits (DeliverNotificationBatch::afterCommit).
                $this->fanOut->toStudents(
                    NotificationCatalog::ATTENDANCE_ABSENT,
                    $absentIds,
                    ['title' => $session->title],
                    '/student/attendance',
                    'attendance_absent:'.$session->id,
                );
            }

            return $absentIds->count();
        });
    }

    /** @param  array<int, string>  $studentIds */
    private function recordAbsences(ClassSession $session, array $studentIds, ?string $recordedBy): void
    {
        $now = now();

        foreach (array_chunk($studentIds, self::INSERT_CHUNK) as $chunk) {
            AttendanceRecord::insert(array_map(fn (string $studentId) => [
                'id' => (string) Str::uuid7(),
                'session_id' => $session->id,
                'student_id' => $studentId,
                'recorded_by_user_id' => $recordedBy,
                'status' => 'absent',
                'attendance_mode' => 'system',
                'notes' => 'تغيب تلقائي عند إنهاء الجلسة',
                'recorded_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ], $chunk));
        }
    }
}
