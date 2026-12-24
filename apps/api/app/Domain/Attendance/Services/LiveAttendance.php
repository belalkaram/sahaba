<?php

namespace App\Domain\Attendance\Services;

use App\Models\Meeting;
use App\Models\MeetingAttendance;
use App\Models\Student;
use Illuminate\Database\Eloquent\Builder;

/**
 * Attendance of online lives. Always reported on its own line: it never enters the hall attendance rate, nor the
 * attendance needed for exams (ExamAttendanceGate).
 */
class LiveAttendance
{
    /** @return array{expected: int, attended: int, rate: ?float} */
    public function summary(Student $student): array
    {
        $ids = $this->expected($student)->pluck('id');
        $attended = MeetingAttendance::where('student_id', $student->id)->whereIn('meeting_id', $ids)->count();

        return [
            'expected' => $ids->count(),
            'attended' => $attended,
            'rate' => $ids->isEmpty() ? null : round($attended / $ids->count() * 100, 2),
        ];
    }

    /** @return list<array<string, mixed>> latest first */
    public function rows(Student $student, int $limit = 50): array
    {
        $meetings = $this->expected($student)->with('course:id,title')->orderByDesc('start_time')->limit($limit)->get();
        $joins = MeetingAttendance::where('student_id', $student->id)->whereIn('meeting_id', $meetings->pluck('id'))->get()->keyBy('meeting_id');

        return $meetings->map(fn (Meeting $meeting) => [
            'id' => $meeting->id,
            'title' => $meeting->title,
            'course_title' => $meeting->course?->title,
            'start_time' => $meeting->start_time?->toIso8601String(),
            'attended' => $joins->has($meeting->id),
            'first_joined_at' => $joins->get($meeting->id)?->first_joined_at?->toIso8601String(),
        ])->values()->all();
    }

    /** Lives that started after the student joined the subject or the class, and were not cancelled. */
    private function expected(Student $student): Builder
    {
        return Meeting::query()
            ->where('status', '!=', 'cancelled')
            ->where('start_time', '<=', now())
            ->where(fn ($q) => $q
                ->whereExists(fn ($e) => $e->selectRaw('1')->from('enrollments')
                    ->whereColumn('enrollments.course_id', 'meetings.course_id')
                    ->where('enrollments.student_id', $student->id)->where('enrollments.status', 'active')
                    ->whereColumn('enrollments.enrolled_at', '<=', 'meetings.start_time'))
                ->orWhereExists(fn ($e) => $e->selectRaw('1')->from('sessions')
                    ->join('class_students', 'class_students.class_id', '=', 'sessions.class_id')
                    ->whereColumn('sessions.id', 'meetings.session_id')
                    ->where('class_students.student_id', $student->id)->where('class_students.status', 'active')
                    ->whereColumn('class_students.enrolled_at', '<=', 'meetings.start_time')));
    }
}
