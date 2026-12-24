<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\Enrollment;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Who sits in a class, up to its capacity, and how each one studies (online, offline or both: OD-32). */
class ClassMembership
{
    public const MODES = ['online', 'offline', 'both'];

    /**
     * Adds the student, or brings back / updates an existing membership. The class row is locked, so two people adding the
     * last seat at once cannot both take it.
     *
     * @throws AttendanceRefused
     */
    public function add(SchoolClass $class, Student $student, TenantUser $actor, ?string $mode = null, bool $overrideCapacity = false, ?string $reason = null): void
    {
        if ($student->status !== 'active') {
            throw new AttendanceRefused('STUDENT_INACTIVE', 'حساب الطالب غير نشط أو معلق.');
        }

        DB::connection('tenant')->transaction(function () use ($class, $student, $actor, $mode, $overrideCapacity, $reason) {
            $class = SchoolClass::whereKey($class->id)->lockForUpdate()->firstOrFail();
            if ($class->status === 'archived') {
                throw new AttendanceRefused('CLASS_ARCHIVED', 'الشعبة مؤرشفة ولا يمكن إضافة طلاب لها.');
            }

            $member = $class->students()->where('students.id', $student->id)->first();
            if ($member?->pivot->status !== 'active') {
                $this->assertSeat($class, $student, $actor, $overrideCapacity, $reason);
            }

            if ($member) {
                $class->students()->updateExistingPivot($student->id, ['status' => 'active'] + ($mode ? ['mode' => $mode] : []));
            } else {
                $class->students()->attach($student->id, [
                    'id' => (string) Str::uuid(),
                    'status' => 'active',
                    'enrolled_at' => now(),
                ] + ($mode ? ['mode' => $mode] : []));
            }
        });
    }

    /** Also moves the student's enrollment in the class's subject, so both screens say the same. */
    public function setMode(SchoolClass $class, Student $student, string $mode): void
    {
        DB::connection('tenant')->transaction(function () use ($class, $student, $mode) {
            $class->students()->updateExistingPivot($student->id, ['mode' => $mode]);
            if ($class->course_id) {
                Enrollment::where('course_id', $class->course_id)->where('student_id', $student->id)->update(['mode' => $mode]);
            }
        });
        AuditLogger::log(action: 'class.study_mode_changed', entityType: 'SchoolClass', entityId: $class->id, payload: ['student_id' => $student->id, 'mode' => $mode]);
    }

    /** The same choice made on the enrollment: the student's places in the classes of that subject follow it. */
    public function setEnrollmentMode(Enrollment $enrollment, string $mode): void
    {
        DB::connection('tenant')->transaction(function () use ($enrollment, $mode) {
            $enrollment->update(['mode' => $mode]);
            DB::connection('tenant')->table('class_students')
                ->where('student_id', $enrollment->student_id)
                ->whereIn('class_id', SchoolClass::where('course_id', $enrollment->course_id)->select('id')->toBase())
                ->update(['mode' => $mode, 'updated_at' => now()]);
        });
        AuditLogger::log(action: 'enrollment.study_mode_changed', entityType: 'Enrollment', entityId: $enrollment->id, payload: ['student_id' => $enrollment->student_id, 'mode' => $mode]);
    }

    public static function mayOverrideCapacity(TenantUser $user): bool
    {
        return in_array($user->permissionScope('classes.update'), ['branch', 'tenant'], true);
    }

    private function assertSeat(SchoolClass $class, Student $student, TenantUser $actor, bool $override, ?string $reason): void
    {
        if ($class->capacity === null) {
            return;
        }
        $taken = $class->activeStudents()->count();
        if ($taken < $class->capacity) {
            return;
        }
        if (! $override || ! self::mayOverrideCapacity($actor)) {
            throw AttendanceRefused::conflict('CLASS_FULL', "الشعبة مكتملة ({$taken} من {$class->capacity}).", [
                'capacity' => $class->capacity,
                'students' => $taken,
                'can_override' => self::mayOverrideCapacity($actor),
            ]);
        }
        AuditLogger::log(action: 'class.capacity_overridden', entityType: 'SchoolClass', entityId: $class->id, payload: [
            'student_id' => $student->id,
            'capacity' => $class->capacity,
            'students' => $taken + 1,
            'reason' => $reason,
        ]);
    }
}
