<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Communication\FanOut\AudienceResolver;
use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Jobs\ComputeStudentAnalytics;
use App\Models\AttendanceRecord;
use App\Models\AttendanceRecordChange;
use App\Models\ClassSession;
use App\Models\Student;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Writes attendance. A record is created once and never replaced: a change goes through correct(), which keeps the
 * history. The unique (session, student) index decides between two people recording at the same moment.
 */
class AttendanceRecorder
{
    private const INSERT_CHUNK = 500;

    public function __construct(
        private readonly SessionAttendanceWindow $window,
        private readonly MakeupAttendance $makeups,
        private readonly NotificationFanOut $fanOut,
        private readonly TenantContext $context,
    ) {}

    /**
     * @return array{record: AttendanceRecord, created: bool}
     *
     * @throws AttendanceRefused
     */
    public function record(ClassSession $session, Student $student, string $status, TenantUser $actor, string $mode, ?string $notes = null, bool $makeup = false, ?string $missedSessionId = null): array
    {
        $this->window->assertOpen($session);
        $missed = $this->place($session, $student, $makeup, $missedSessionId);
        if ($missed && ! in_array($status, AttendanceRecord::ATTENDED, true)) {
            throw new AttendanceRefused('MAKEUP_NOT_ALLOWED', 'الحضور التعويضي يُسجَّل للحاضر فقط.');
        }

        $created = $this->insert($session, [$student->id], $status, $actor->id, $mode, $notes, $missed?->id) === 1;
        $record = AttendanceRecord::where('session_id', $session->id)->where('student_id', $student->id)->first();
        if (! $record) {
            // The insert was ignored by the make-up index: the same missed session was made up a moment ago elsewhere.
            throw AttendanceRefused::conflict('MAKEUP_ALREADY_USED', 'تم تعويض هذه الحصة من قبل.');
        }

        if ($created) {
            $this->markStarted($session);
            AuditLogger::log(
                action: $mode === 'qr' ? 'attendance.scanned' : 'attendance.recorded',
                entityType: 'AttendanceRecord',
                entityId: $record->id,
                payload: ['session_id' => $session->id, 'student_id' => $student->id, 'status' => $status, 'mode' => $mode]
                    + ($missed ? ['makeup_for_session_id' => $missed->id] : []),
            );
            $this->refreshAnalytics($student->id);
            if ($mode !== 'qr') {
                $this->notifyParents($session, $student, $status);
            }
        }

        return ['record' => $record, 'created' => $created];
    }

    /**
     * One status for the members who have no record yet: all of them, or only $studentIds.
     *
     * @param  list<string>|null  $studentIds
     * @return array{created: int, skipped: int}
     *
     * @throws AttendanceRefused
     */
    public function recordRemaining(ClassSession $session, string $status, TenantUser $actor, ?array $studentIds = null, ?string $notes = null): array
    {
        $this->window->assertOpen($session);

        $ids = $this->unrecorded($session)
            ->when($studentIds !== null, fn ($q) => $q->whereIn('students.id', $studentIds))
            // Someone who only studies online is not expected in the hall, unless named.
            ->when($studentIds === null, fn ($q) => $q->where('class_students.mode', '!=', 'online'))
            ->pluck('students.id')->map(fn ($id) => (string) $id);
        $created = $this->writeMany($session, $ids, $status, $actor->id, 'manual', $notes);
        if ($created->isNotEmpty()) {
            $this->markStarted($session);
            AuditLogger::log(action: 'attendance.bulk_recorded', entityType: 'ClassSession', entityId: $session->id, payload: ['status' => $status, 'count' => $created->count()]);
        }

        return ['created' => $created->count(), 'skipped' => $studentIds === null ? 0 : count(array_unique($studentIds)) - $created->count()];
    }

    /**
     * Absences for everyone expected who has no record, when a session closes. Students making this session up in another
     * class are not absent.
     */
    public function recordAbsences(ClassSession $session, ?TenantUser $actor): int
    {
        $ids = $this->unrecorded($session)
            ->wherePivot('mode', '!=', 'online')
            ->whereNotIn('students.id', AttendanceRecord::where('makeup_for_session_id', $session->id)->select('student_id'))
            ->pluck('students.id')->map(fn ($id) => (string) $id);

        return $this->writeMany($session, $ids, 'absent', $actor?->id, 'system', 'تغيب تلقائي عند إنهاء الجلسة')->count();
    }

    /** Change a recorded status. Stays available after the session ended. */
    public function correct(AttendanceRecord $record, string $status, string $reason, TenantUser $actor, string $via = 'manual'): AttendanceRecord
    {
        $old = DB::connection('tenant')->transaction(function () use ($record, $status, $reason, $actor) {
            $locked = AttendanceRecord::whereKey($record->id)->lockForUpdate()->firstOrFail();
            $old = $locked->status;
            if ($old === $status) {
                return null; // pressed twice, or somebody else already corrected it
            }
            AttendanceRecordChange::create([
                'attendance_record_id' => $locked->id,
                'changed_by_user_id' => $actor->id,
                'old_status' => $old,
                'new_status' => $status,
                'reason' => $reason,
                'created_at' => now(),
            ]);
            $locked->update(['status' => $status, 'notes' => $reason]);

            return $old;
        });

        if ($old !== null) {
            AuditLogger::log(
                action: 'attendance.corrected',
                entityType: 'AttendanceRecord',
                entityId: $record->id,
                payload: ['old_status' => $old, 'new_status' => $status, 'reason' => $reason, 'mode' => $via],
            );
            $this->refreshAnalytics($record->student_id);
            // Parents hear of a correction to absent or late while it is news, not when an old session is tidied up.
            $recent = $this->window->closesAt($record->session)->gt(now()->subHours((int) config('attendance.auto_absent_within_hours')));
            if ($via !== 'undo' && $recent) {
                $this->notifyParents($record->session, $record->student, $status);
            }
        }

        return $record->refresh();
    }

    /**
     * Take back a record made by mistake a moment ago: only its recorder, only for a short time, only while the session is
     * open. An absence turned into "late" by a scan goes back to absent, with its history.
     *
     * @throws AttendanceRefused
     */
    public function undo(AttendanceRecord $record, TenantUser $actor, string $reason): void
    {
        if ($this->window->refusal($record->session) !== null) {
            throw $this->undoRefused();
        }
        $since = now()->subSeconds((int) config('attendance.undo_seconds'));
        $change = $record->changes()->first();

        if ($change) {
            if ($change->changed_by_user_id !== $actor->id || $change->created_at->lt($since) || $change->new_status !== $record->status) {
                throw $this->undoRefused();
            }
            $this->correct($record, $change->old_status, $reason, $actor, 'undo');

            return;
        }

        $deleted = AttendanceRecord::whereKey($record->id)
            ->where('recorded_by_user_id', $actor->id)
            ->where('recorded_at', '>=', $since)
            ->whereDoesntHave('changes')
            ->delete();
        if ($deleted === 0) {
            throw $this->undoRefused();
        }
        // The row is gone; the audit log keeps everything it held.
        AuditLogger::log(action: 'attendance.deleted', entityType: 'AttendanceRecord', entityId: $record->id, payload: [
            'session_id' => $record->session_id,
            'student_id' => $record->student_id,
            'status' => $record->status,
            'mode' => $record->attendance_mode,
            'recorded_at' => $record->recorded_at?->toIso8601String(),
            'makeup_for_session_id' => $record->makeup_for_session_id,
            'reason' => $reason,
        ]);
        $this->refreshAnalytics($record->student_id);
    }

    private function undoRefused(): AttendanceRefused
    {
        return AttendanceRefused::conflict('UNDO_NOT_ALLOWED', 'انتهت مهلة التراجع. استخدم «تصحيح الحضور» مع كتابة السبب.');
    }

    /** The missed session when it is a make-up, null for a member. */
    private function place(ClassSession $session, Student $student, bool $makeup, ?string $missedSessionId): ?ClassSession
    {
        if ($student->status !== 'active') {
            throw new AttendanceRefused('STUDENT_INACTIVE', 'حساب الطالب غير نشط أو معلق.');
        }
        if ($session->schoolClass?->activeStudents()->where('students.id', $student->id)->exists()) {
            return null;
        }
        if ($makeup) {
            return $this->makeups->resolve($session, $student, $missedSessionId);
        }

        $options = $this->makeups->options($session, $student);
        throw new AttendanceRefused('STUDENT_NOT_IN_CLASS', 'الطالب غير مسجل في هذه المجموعة/الفصل الدراسي.', extra: [
            'student_id' => $student->id,
            'student_name' => $student->user?->name,
            'student_code' => $student->student_code,
            'class_name' => $session->schoolClass?->name,
            'makeup_allowed' => $options !== [],
            'missed_sessions' => $options,
        ]);
    }

    private function unrecorded(ClassSession $session)
    {
        return $session->schoolClass->activeStudents()
            ->whereNotIn('students.id', AttendanceRecord::where('session_id', $session->id)->select('student_id'));
    }

    /**
     * @param  Collection<int, string>  $studentIds
     * @return Collection<int, string> the students this call recorded (a parallel request may have taken some)
     */
    private function writeMany(ClassSession $session, Collection $studentIds, string $status, ?string $recordedBy, string $mode, ?string $notes): Collection
    {
        if ($studentIds->isEmpty()) {
            return $studentIds;
        }
        $before = AttendanceRecord::where('session_id', $session->id)->pluck('id')->flip();
        $this->insert($session, $studentIds->all(), $status, $recordedBy, $mode, $notes);
        $created = AttendanceRecord::where('session_id', $session->id)
            ->whereIn('student_id', $studentIds)
            ->where('status', $status)->where('attendance_mode', $mode)
            ->where('recorded_by_user_id', $recordedBy)
            ->get(['id', 'student_id'])
            ->reject(fn (AttendanceRecord $r) => $before->has($r->id))
            ->pluck('student_id');
        $event = $this->noticeFor($status);
        if ($event && $created->isNotEmpty()) {
            $this->fanOut->toStudents($event, $created, ['title' => $session->title], '/student/attendance', $event.':'.$session->id);
        }

        return $created;
    }

    /** @param  list<string>  $studentIds */
    private function insert(ClassSession $session, array $studentIds, string $status, ?string $recordedBy, string $mode, ?string $notes, ?string $makeupFor = null): int
    {
        $now = now();
        $inserted = 0;
        foreach (array_chunk($studentIds, self::INSERT_CHUNK) as $chunk) {
            $inserted += AttendanceRecord::query()->toBase()->insertOrIgnore(array_map(fn (string $studentId) => [
                'id' => (string) Str::uuid7(),
                'session_id' => $session->id,
                'student_id' => $studentId,
                'recorded_by_user_id' => $recordedBy,
                'status' => $status,
                'attendance_mode' => $mode,
                'notes' => $notes,
                'recorded_at' => $now,
                'is_makeup' => $makeupFor !== null,
                'makeup_for_session_id' => $makeupFor,
                'created_at' => $now,
                'updated_at' => $now,
            ], $chunk));
        }

        return $inserted;
    }

    /** Taking attendance starts the session; the status filter keeps a session closed a moment ago closed. */
    private function markStarted(ClassSession $session): void
    {
        ClassSession::whereKey($session->id)->where('status', 'scheduled')->update(['status' => 'in_progress']);
    }

    /** The notice a status calls for, unless the academy turned it off (tenant setting, on by default). */
    private function noticeFor(string $status): ?string
    {
        $event = ['absent' => NotificationCatalog::ATTENDANCE_ABSENT, 'late' => NotificationCatalog::ATTENDANCE_LATE][$status] ?? null;

        return $event && TenantSetting::getValue(TenantSetting::NOTIFY_PARENTS_ON_ABSENCE, true) ? $event : null;
    }

    /**
     * A mark made by hand tells the parents only: the student is standing there. Same key as the class-wide notice, so a
     * record taken back and made again, or closing the session later, does not tell them twice.
     */
    private function notifyParents(ClassSession $session, Student $student, string $status): void
    {
        $event = $this->noticeFor($status);
        if ($event) {
            $this->fanOut->toUsers(
                $event,
                $student->parents()->pluck('user_id'),
                ['student' => $student->user?->name ?? 'الطالب', 'title' => $session->title],
                AudienceResolver::PARENT_URL,
                $event.':'.$session->id.':'.$student->id,
            );
        }
    }

    /** Class-wide writes are left to the nightly `lms:compute-analytics`. */
    private function refreshAnalytics(string $studentId): void
    {
        $tenantId = $this->context->getTenantId();
        if ($tenantId) {
            ComputeStudentAnalytics::dispatch($tenantId, $studentId);
        }
    }
}
