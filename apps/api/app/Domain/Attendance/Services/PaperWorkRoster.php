<?php

namespace App\Domain\Attendance\Services;

use App\Models\AttendanceRecord;
use App\Models\SchoolClass;
use Illuminate\Support\Collection;

/** Whose paper homework or test may be marked: the class's active members and whoever attended the session as a make-up. */
class PaperWorkRoster
{
    /** @return Collection<string, true> keyed by student id */
    public function allowed(SchoolClass $class, ?string $sessionId): Collection
    {
        $ids = $class->activeStudents()->pluck('students.id');
        if ($sessionId !== null) {
            $ids = $ids->concat(AttendanceRecord::where('session_id', $sessionId)->where('is_makeup', true)->pluck('student_id'));
        }

        return $ids->mapWithKeys(fn ($id) => [(string) $id => true]);
    }
}
