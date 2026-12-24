<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\Student;
use Illuminate\Support\Collection;

/**
 * A student may attend another class of the same subject instead of a session of their own class. The attendance is
 * recorded in the session they came to, marked as a make-up and linked to the session it replaces.
 */
class MakeupAttendance
{
    /**
     * Sessions of the student's own classes in the same subject that this session can make up: not attended, not already
     * made up. The latest missed one first, then the coming ones.
     *
     * @return Collection<int, ClassSession>
     */
    public function missedSessions(ClassSession $session, Student $student): Collection
    {
        $courseId = $session->schoolClass?->course_id;
        if ($courseId === null) {
            return collect();
        }

        $classIds = SchoolClass::where('course_id', $courseId)
            ->whereKeyNot($session->class_id)
            ->whereHas('activeStudents', fn ($q) => $q->where('students.id', $student->id))
            ->pluck('id');
        if ($classIds->isEmpty()) {
            return collect();
        }

        $sessions = ClassSession::with('schoolClass:id,name')
            ->whereIn('class_id', $classIds)
            ->where('status', '!=', 'cancelled')
            ->whereBetween('starts_at', [now()->subDays((int) config('attendance.makeup_days_back')), now()->addDays((int) config('attendance.makeup_days_ahead'))])
            ->whereNotIn('id', AttendanceRecord::where('student_id', $student->id)->whereIn('status', AttendanceRecord::ATTENDED)->select('session_id'))
            ->whereNotIn('id', AttendanceRecord::where('student_id', $student->id)->whereNotNull('makeup_for_session_id')->select('makeup_for_session_id'))
            ->get();
        [$past, $ahead] = $sessions->partition(fn (ClassSession $s) => $s->starts_at->isPast());

        return $past->sortByDesc('starts_at')->concat($ahead->sortBy('starts_at'))->values();
    }

    /** @throws AttendanceRefused */
    public function resolve(ClassSession $session, Student $student, ?string $missedSessionId): ClassSession
    {
        $missed = $this->missedSessions($session, $student);
        $chosen = $missedSessionId === null ? $missed->first() : $missed->firstWhere('id', $missedSessionId);
        if (! $chosen) {
            throw new AttendanceRefused('MAKEUP_NOT_ALLOWED', 'لا توجد حصة فائتة لهذا الطالب في نفس المادة يمكن تعويضها هنا.');
        }

        return $chosen;
    }

    /** @return list<array<string, mixed>> */
    public function options(ClassSession $session, Student $student): array
    {
        return $this->missedSessions($session, $student)->take(10)->map(fn (ClassSession $s) => [
            'id' => $s->id,
            'title' => $s->title,
            'starts_at' => $s->starts_at?->toIso8601String(),
            'class_name' => $s->schoolClass?->name,
        ])->all();
    }
}
