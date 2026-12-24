<?php

namespace Tests\Feature\Concerns;

use App\Models\ClassSession;
use App\Models\Course;
use App\Models\ParentProfile;
use App\Models\Permission;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\TenantUser;
use Illuminate\Support\Str;

/** A centre class with its teacher, assistant and students, on top of MakesAcademy. */
trait MakesOfflineClass
{
    protected function schoolClass(Staff $teacher, ?Course $course = null, array $with = []): SchoolClass
    {
        return SchoolClass::create(['name' => 'شعبة '.Str::random(4), 'status' => 'active', 'teacher_staff_id' => $teacher->id, 'course_id' => $course?->id] + $with);
    }

    protected function course(?Staff $teacher, string $title = 'الرياضيات'): Course
    {
        return Course::create(['title' => $title, 'status' => 'published', 'teacher_staff_id' => $teacher?->id]);
    }

    protected function enroll(SchoolClass $class, Student $student, array $pivot = []): void
    {
        $class->students()->attach($student->id, $pivot + ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()->subMonth()]);
    }

    protected function assign(Staff $assistant, SchoolClass $class): void
    {
        StaffAssignment::create(['staff_id' => $assistant->id, 'assignable_type' => 'class', 'assignable_id' => $class->id]);
    }

    /** Running now unless told otherwise. */
    protected function classSession(SchoolClass $class, array $with = []): ClassSession
    {
        return ClassSession::create($with + [
            'class_id' => $class->id, 'title' => 'حصة', 'starts_at' => now()->subMinutes(5), 'ends_at' => now()->addMinutes(55),
            'status' => 'scheduled', 'attendance_mode' => 'both', 'timing_mode' => 'scheduled', 'grace_period_minutes' => 30,
        ]);
    }

    protected function parentOf(Student $student): TenantUser
    {
        $user = $this->person('ولي أمر', 'parent', 'parent');
        $parent = ParentProfile::create(['user_id' => $user->id]);
        $student->parents()->attach($parent->id, ['relation_type' => 'father']);

        return $user;
    }

    /** A custom role holding only these permissions. @param  array<string, string>  $grants */
    protected function customRole(string $name, array $grants): void
    {
        $role = Role::create(['name' => $name, 'label' => $name, 'is_system' => false]);
        foreach ($grants as $permission => $scope) {
            $role->permissions()->attach(Permission::where('name', $permission)->firstOrFail()->id, ['scope' => $scope]);
        }
    }

    /** @return list<string> */
    protected function noticesOf(TenantUser $user): array
    {
        return $user->notifications()->get()->pluck('data.event')->all();
    }
}
