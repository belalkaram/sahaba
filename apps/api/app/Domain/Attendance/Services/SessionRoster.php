<?php

namespace App\Domain\Attendance\Services;

use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Student;
use Illuminate\Support\Collection;

/** Who is expected in a session, who is recorded and who is still missing. Reads loaded relations only (see RELATIONS). */
class SessionRoster
{
    /** Eager-load these before calling, for one session or for a day of them. */
    public const RELATIONS = ['schoolClass.course:id,title', 'schoolClass.teacher.user', 'schoolClass.activeStudents.user', 'classroom', 'attendanceRecords.student.user'];

    public function __construct(private readonly SessionAttendanceWindow $window) {}

    /** @return Collection<int, array<string, mixed>> members first, then make-up students and former members with a record */
    public function rows(ClassSession $session): Collection
    {
        $records = $session->attendanceRecords->keyBy('student_id');
        $members = $session->schoolClass?->activeStudents ?? collect();
        $guests = $session->attendanceRecords->whereNotIn('student_id', $members->pluck('id'))->pluck('student')->filter();

        return $members->toBase()
            ->map(fn (Student $student) => $this->row($student, $student->pivot->mode ?? 'offline', $records->get($student->id)))
            ->concat($guests->toBase()->map(fn (Student $student) => $this->row($student, null, $records->get($student->id))))
            ->sortBy('name')->values();
    }

    /**
     * Members expected in the hall with no record. Online-only students are not expected.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function unrecorded(ClassSession $session): Collection
    {
        return $this->rows($session)->filter(fn (array $row) => $row['status'] === null && $row['mode'] !== 'online')->values();
    }

    /** @return array<string, int|float> the rate is over the class; make-up students are counted apart */
    public function summary(ClassSession $session): array
    {
        [$makeups, $own] = $session->attendanceRecords->partition(fn (AttendanceRecord $record) => $record->is_makeup);
        $members = $session->schoolClass?->activeStudents ?? collect();
        $attended = $own->filter(fn (AttendanceRecord $record) => $record->wasAttended())->count();
        // Someone who left the class after attending stays in both sides of the rate.
        $counted = $members->pluck('id')->concat($own->pluck('student_id'))->unique()->count();

        return [
            'total_enrolled' => $members->count(),
            'present' => $own->where('status', 'present')->count(),
            'absent' => $own->where('status', 'absent')->count(),
            'late' => $own->where('status', 'late')->count(),
            'excused' => $own->where('status', 'excused')->count(),
            'attended' => $attended,
            'makeup' => $makeups->count(),
            'unrecorded' => $this->unrecorded($session)->count(),
            'attendance_rate_percentage' => $counted > 0 ? round($attended / $counted * 100, 2) : 0,
        ];
    }

    /** @return array<string, mixed> */
    public function describe(ClassSession $session): array
    {
        return [
            'id' => $session->id,
            'title' => $session->title,
            'starts_at' => $session->starts_at,
            'ends_at' => $session->ends_at,
            'status' => $session->status,
            'attendance_mode' => $session->attendance_mode,
            'timing_mode' => $session->timing_mode,
            'classroom' => $session->classroom?->only(['id', 'name']),
            'class' => $session->schoolClass ? $session->schoolClass->only(['id', 'name', 'status']) + [
                'course' => $session->schoolClass->course?->only(['id', 'title']),
                'teacher_name' => $session->schoolClass->teacher?->user?->name,
            ] : null,
            'window' => $this->window->describe($session),
        ];
    }

    /** @return array<string, mixed> */
    private function row(Student $student, ?string $mode, ?AttendanceRecord $record): array
    {
        return [
            'student_id' => $student->id,
            'name' => $student->user?->name,
            'student_code' => $student->student_code,
            'mode' => $mode,
            'record_id' => $record?->id,
            'status' => $record?->status,
            'recorded_at' => $record?->recorded_at,
            'is_makeup' => (bool) $record?->is_makeup,
        ];
    }
}
