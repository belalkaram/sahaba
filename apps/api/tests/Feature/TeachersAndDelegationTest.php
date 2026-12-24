<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use App\Models\SchoolClass;
use App\Models\StudentRegistrationRequest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** ORG-2 / ORG-5: teachers page, a subject made for a teacher, and registrations given to an assistant (OD-62). */
class TeachersAndDelegationTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    private function request(): StudentRegistrationRequest
    {
        return StudentRegistrationRequest::create(['reference_code' => 'REG-'.Str::upper(Str::random(8)), 'full_name' => 'طالب جديد', 'national_id' => '1000000008', 'national_id_hash' => Str::random(40),
            'region' => 'riyadh', 'governorate' => 'الرياض', 'address' => 'حي النخيل', 'education_stage' => 'secondary', 'grade' => 1, 'student_phone' => '05'.random_int(10000000, 99999999),
            'guardian_name' => 'ولي الأمر', 'guardian_phone' => '05'.random_int(10000000, 99999999), 'password_hash' => bcrypt('Secret123'), 'status' => 'pending']);
    }

    public function test_an_assistant_decides_on_registrations_only_after_a_teacher_allows(): void
    {
        $this->makeAcademy('org-'.Str::lower(Str::random(6)));
        [$owner, $teacher, $assistant, $second] = [$this->staff('Owner', 'owner'), $this->staff('Teacher', 'teacher'), $this->staff('Helper', 'assistant'), $this->staff('Second', 'assistant')];
        $request = $this->request();
        $list = fn ($who) => $this->as($who)->getJson('/api/v1/registration-requests');

        $list($owner)->assertOk()->assertJsonCount(1, 'data');
        $list($teacher)->assertForbidden();
        $list($assistant)->assertForbidden()->assertJsonPath('error.message', 'المدرس ما سمح لك تراجع طلبات التسجيل للحين.');

        // Only a teacher gives it, and only to an assistant.
        $this->as($owner)->postJson('/api/v1/me/registration-reviewers', ['staff_id' => $assistant->id])->assertForbidden();
        $this->as($assistant)->postJson('/api/v1/me/registration-reviewers', ['staff_id' => $assistant->id])->assertForbidden();
        $this->as($teacher)->postJson('/api/v1/me/registration-reviewers', ['staff_id' => $owner->id])->assertUnprocessable();
        $this->as($teacher)->postJson('/api/v1/me/registration-reviewers', ['staff_id' => $assistant->id])->assertCreated()->assertJsonPath('data.allowed.0.staff_id', $assistant->id);

        $list($assistant)->assertOk()->assertJsonCount(1, 'data');
        $list($second)->assertForbidden();
        $this->as($assistant)->postJson('/api/v1/students', ['name' => 'X'])->assertForbidden();
        // Payments are a separate job.
        $this->as($assistant)->getJson('/api/v1/me/payment-reviewers')->assertForbidden();
        $this->assertSame(0, DB::connection('tenant')->table('staff_assignments')->where('assignable_type', 'payment_reviews')->count());
        $this->as($assistant)->postJson("/api/v1/registration-requests/{$request->id}/approve")->assertOk();
        $this->assertSame('approved', $request->fresh()->status);

        $this->as($teacher)->deleteJson('/api/v1/me/registration-reviewers/'.$assistant->id)->assertOk();
        $list($assistant)->assertForbidden();
    }

    public function test_the_management_sees_each_teacher_and_makes_a_subject_for_them(): void
    {
        $this->makeAcademy('org-'.Str::lower(Str::random(6)));
        [$owner, $a, $b] = [$this->staff('Owner', 'owner'), $this->staff('أحمد', 'teacher'), $this->staff('بدر', 'teacher')];
        [$s1, $s2] = [$this->student('One'), $this->student('Two')];

        $id = $this->as($owner)->postJson('/api/v1/courses', ['title' => 'كيمياء', 'teacher_staff_id' => $a->id])->assertOk()->json('data.course.id');
        $this->assertSame($a->id, Course::find($id)->teacher_staff_id);
        $this->as($a)->postJson('/api/v1/courses', ['title' => 'مادة ثانية'])->assertOk();
        $this->as($a)->postJson('/api/v1/courses', ['title' => 'X', 'teacher_staff_id' => $b->id])->assertForbidden();
        $this->as($a)->putJson("/api/v1/courses/{$id}", ['teacher_staff_id' => $b->id])->assertForbidden();
        $this->as($owner)->postJson('/api/v1/courses', ['title' => 'X', 'teacher_staff_id' => $owner->id === $a->id ? $b->id : $this->staff('H', 'assistant')->id])->assertUnprocessable();

        // One student in the section and in the subject counts once.
        $class = SchoolClass::create(['name' => 'شعبة', 'code' => 'K1', 'status' => 'active', 'teacher_staff_id' => $a->id]);
        $class->students()->attach($s1->id, ['id' => (string) Str::uuid()]);
        foreach ([$s1, $s2] as $s) {
            Enrollment::create(['student_id' => $s->id, 'course_id' => $id, 'status' => 'active', 'mode' => 'both', 'enrolled_at' => now()]);
        }

        $rows = collect($this->as($owner)->getJson('/api/v1/teachers')->assertOk()->json('data.teachers'))->keyBy('id');
        $this->assertSame([2, 1, 2], [$rows[$a->id]['courses_count'], $rows[$a->id]['classes_count'], $rows[$a->id]['students_count']]);
        $this->assertSame(0, $rows[$b->id]['students_count']);
        $this->as($owner)->getJson('/api/v1/students?teacher_id='.$a->id)->assertOk()->assertJsonCount(2, 'data.students');
        $this->as($owner)->getJson('/api/v1/students?teacher_id='.$b->id)->assertOk()->assertJsonCount(0, 'data.students');
        // Another teacher's filter never widens what a teacher sees.
        $this->as($b)->getJson('/api/v1/students?teacher_id='.$a->id)->assertOk()->assertJsonCount(0, 'data.students');
        $this->as($a)->getJson('/api/v1/teachers')->assertForbidden();

        // Giving the subject to another teacher moves its sections, but not one that a third teacher takes.
        $class->update(['course_id' => $id]);
        $third = $this->staff('جميل', 'teacher');
        $kept = SchoolClass::create(['name' => 'شعبة ٢', 'code' => 'K2', 'status' => 'active', 'teacher_staff_id' => $third->id, 'course_id' => $id]);
        $this->as($owner)->putJson("/api/v1/courses/{$id}", ['teacher_staff_id' => $b->id])->assertOk();
        $this->assertSame([$b->id, $third->id], [$class->fresh()->teacher_staff_id, $kept->fresh()->teacher_staff_id]);
    }

    public function test_an_independent_teacher_has_no_teachers_page(): void
    {
        $this->makeAcademy('org-'.Str::lower(Str::random(6)), 'individual_teacher');
        $this->as($this->staff('Owner', 'owner'))->getJson('/api/v1/teachers')->assertForbidden();
    }
}
