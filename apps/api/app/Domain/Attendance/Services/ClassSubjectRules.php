<?php

namespace App\Domain\Attendance\Services;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Models\Course;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;

/**
 * A class studies one subject. Its teacher is the subject's teacher; a teacher may only pick their own subjects and
 * themself, the administration may pick any. Checked when the subject or the teacher changes, so classes made before this
 * rule stay as they are.
 */
class ClassSubjectRules
{
    /**
     * @param  array<string, mixed>  $input  validated request data; a missing key means "not changed"
     * @return array{course_id: ?string, teacher_staff_id: ?string}
     */
    public function resolve(TenantUser $user, array $input, ?SchoolClass $class = null): array
    {
        $courseChanged = array_key_exists('course_id', $input) && $input['course_id'] !== $class?->course_id;
        $teacherChanged = array_key_exists('teacher_staff_id', $input) && $input['teacher_staff_id'] !== $class?->teacher_staff_id;
        $courseId = $courseChanged ? $input['course_id'] : $class?->course_id;
        $teacherId = $teacherChanged ? $input['teacher_staff_id'] : $class?->teacher_staff_id;
        if ($class && ! $courseChanged && ! $teacherChanged) {
            return ['course_id' => $courseId, 'teacher_staff_id' => $teacherId];
        }

        $course = $courseId ? Course::find($courseId) : null;
        if ($courseChanged && $course && ! $this->mayUse($user, $course)) {
            throw new AuthorizationException('يمكنك اختيار موادك فقط.');
        }
        if ($course?->teacher_staff_id !== null) {
            if ($teacherChanged && $teacherId !== null && $teacherId !== $course->teacher_staff_id) {
                throw new AttendanceRefused('CLASS_TEACHER_MISMATCH', 'مدرس الشعبة لازم يكون هو مدرس المادة.', extra: ['course_teacher_staff_id' => $course->teacher_staff_id]);
            }
            $teacherId = $course->teacher_staff_id;
        }
        if (! $class) {
            $teacherId ??= $user->staff?->id;
        }
        if ($teacherId !== $class?->teacher_staff_id) {
            $this->guardTeacher($user, $teacherId);
        }

        return ['course_id' => $courseId, 'teacher_staff_id' => $teacherId];
    }

    private function mayUse(TenantUser $user, Course $course): bool
    {
        return $this->isAdministration($user)
            ? ScopeResolver::canAccess($user, 'courses.view', $course)
            : $user->staff !== null && $course->teacher_staff_id === $user->staff->id;
    }

    private function guardTeacher(TenantUser $user, ?string $teacherId): void
    {
        if ($teacherId !== null && ! $this->isAdministration($user) && $teacherId !== $user->staff?->id) {
            throw new AuthorizationException('لا يمكنك إسناد الفصل لمدرس آخر.');
        }
    }

    private function isAdministration(TenantUser $user): bool
    {
        return in_array($user->permissionScope('classes.update'), ['branch', 'tenant'], true);
    }
}
