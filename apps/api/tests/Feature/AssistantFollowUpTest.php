<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Grade;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\ParentProfile;
use App\Models\PaymentRequest;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\Subscription;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** OD-52: a teaching assistant sees attendance, marks, parents to call, payments and dues — and nothing else. */
class AssistantFollowUpTest extends TestCase
{
    use MakesAcademy;
    use RefreshDatabase;

    private Staff $teacher;

    private Staff $assistant;

    private SchoolClass $class;

    private Student $weak;

    private Student $strong;

    private Student $outsider;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('follow-up');
        $this->teacher = $this->staff('المعلم', 'teacher');
        $this->assistant = $this->staff('المساعد', 'assistant');
        $this->class = SchoolClass::create(['name' => 'شعبة أ', 'code' => 'A', 'status' => 'active', 'teacher_staff_id' => $this->teacher->id]);
        [$this->weak, $this->strong, $this->outsider] = [$this->student('ضعيف'), $this->student('ممتاز'), $this->student('خارج النطاق')];
        foreach ([$this->weak, $this->strong] as $student) {
            $this->class->students()->attach($student->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()]);
        }
        $this->assign('class', $this->class->id);
    }

    private function assign(string $type, string $id): void
    {
        StaffAssignment::create(['staff_id' => $this->assistant->id, 'assignable_type' => $type, 'assignable_id' => $id, 'role_context' => 'assistant']);
    }

    private function grade(Student $student, float $percentage, ?string $examId = null): Grade
    {
        return Grade::create(['student_id' => $student->id, 'gradable_type' => 'exam', 'gradable_id' => $examId ?? (string) Str::uuid(), 'score' => $percentage, 'max_score' => 100, 'percentage' => $percentage, 'is_published' => true, 'graded_at' => now()]);
    }

    public function test_the_assistant_role_has_no_content_grading_or_access_code_permissions(): void
    {
        $permissions = array_keys($this->as($this->assistant)->getJson('/api/v1/auth/me')->assertOk()->json('data.permissions'));

        foreach (['courses.view', 'lessons.view', 'exams.view', 'exams.grade', 'assignments.view', 'assignments.grade', 'credentials.view', 'credentials.issue'] as $gone) {
            $this->assertNotContains($gone, $permissions);
        }
        foreach (['attendance.view', 'attendance.scan', 'attendance.correct', 'grades.view', 'payments.view', 'payments.approve'] as $kept) {
            $this->assertContains($kept, $permissions);
        }
        $this->as($this->assistant)->getJson('/api/v1/grading/pending')->assertForbidden();
        $this->as($this->assistant)->getJson('/api/v1/assessments/exams-overview')->assertForbidden();
    }

    public function test_marks_are_limited_to_the_assigned_students_and_can_be_searched(): void
    {
        $course = Course::create(['title' => 'فيزياء', 'code' => 'PH', 'status' => 'published', 'teacher_staff_id' => $this->teacher->id]);
        $exam = Exam::create(['course_id' => $course->id, 'title' => 'اختبار الحركة', 'status' => 'published', 'duration_minutes' => 10, 'max_attempts' => 1, 'total_points' => 100]);
        $this->grade($this->weak, 30, $exam->id);
        $this->grade($this->strong, 95);
        $this->grade($this->outsider, 10);

        $rows = $this->as($this->assistant)->getJson('/api/v1/follow-up/grades')->assertOk()->json('data');
        $this->assertEqualsCanonicalizing([$this->weak->id, $this->strong->id], array_column($rows, 'student_id'));

        $found = $this->as($this->assistant)->getJson('/api/v1/follow-up/grades?search='.urlencode('ضعيف'))->assertOk()->json('data');
        $this->assertSame([['اختبار الحركة', 'exam', 30]], array_map(fn ($r) => [$r['title'], $r['type'], (int) $r['percentage']], $found));
    }

    public function test_students_with_bad_marks_are_listed_with_the_parent_to_call(): void
    {
        $parent = ParentProfile::create(['user_id' => $this->person('أبو ضعيف', 'parent', 'parent')->id, 'status' => 'active']);
        $parent->user->update(['phone' => '0555000111']);
        $this->weak->parents()->attach($parent->id, ['relation_type' => 'father']);
        $this->grade($this->weak, 30);
        $this->grade($this->weak, 50);
        $this->grade($this->strong, 95);
        $this->grade($this->outsider, 10);

        $students = $this->as($this->assistant)->getJson('/api/v1/follow-up/needs-contact')->assertOk()->json('data.students');

        $this->assertSame([$this->weak->id], array_column($students, 'student_id'));
        $this->assertSame(['low_score'], $students[0]['reasons']);
        $this->assertEquals(40, $students[0]['average']);
        $this->assertSame([['name' => 'أبو ضعيف', 'phone' => '0555000111', 'relation' => 'father']], $students[0]['parents']);
    }

    public function test_low_attendance_is_a_reason_too_and_no_data_is_not(): void
    {
        $session = ClassSession::create(['class_id' => $this->class->id, 'title' => 'S', 'starts_at' => now(), 'ends_at' => now()->addHour(), 'attendance_mode' => 'both', 'status' => 'in_progress']);
        AttendanceRecord::create(['session_id' => $session->id, 'student_id' => $this->strong->id, 'status' => 'absent', 'attendance_mode' => 'manual', 'recorded_at' => now()]);

        $students = $this->as($this->assistant)->getJson('/api/v1/follow-up/needs-contact')->assertOk()->json('data.students');
        $this->assertSame([[$this->strong->id, ['low_attendance'], 1]], array_map(fn ($s) => [$s['student_id'], $s['reasons'], $s['absences']], $students));

        $summary = $this->as($this->assistant)->getJson('/api/v1/follow-up/summary')->assertOk()->json('data');
        $this->assertSame([2, 1, 1, 1], [$summary['students'], $summary['sessions_today'], $summary['absent_today'], $summary['needs_contact']]);
        $this->assertFalse($summary['can_review_payments']);
    }

    public function test_dues_list_unrenewed_subscriptions_and_unpaid_instalments_in_scope(): void
    {
        $package = Package::create(['name' => 'شهري', 'price' => 200, 'currency' => 'SAR', 'billing_cycle' => 'monthly', 'status' => 'active']);
        $subscribe = fn (Student $s, $endsAt, string $status = 'active') => Subscription::create(['student_id' => $s->id, 'package_id' => $package->id, 'status' => $status, 'starts_at' => now()->subMonths(2), 'ends_at' => $endsAt]);
        $ended = $subscribe($this->weak, now()->subDays(3));
        $subscribe($this->strong, now()->subDays(3)); // renewed below: not due
        $renewed = $subscribe($this->strong, now()->addDays(27));
        $subscribe($this->outsider, now()->subDays(3));
        $part = Instalment::create(['student_id' => $this->strong->id, 'package_id' => $package->id, 'subscription_id' => $renewed->id, 'sequence' => 2, 'total' => 2, 'amount' => 90, 'currency' => 'SAR', 'due_at' => now()->addDays(3)->toDateString(), 'grace_days' => 0, 'status' => 'pending']);
        PaymentRequest::create(['student_id' => $this->weak->id, 'package_id' => $package->id, 'amount' => 200, 'currency' => 'SAR', 'payment_method' => 'cash', 'status' => 'pending', 'submitted_at' => now()]);

        $dues = $this->as($this->assistant)->getJson('/api/v1/follow-up/dues')->assertOk()->json('data.dues');

        $this->assertSame([
            [$ended->id, 'subscription', 'overdue', 200, true],
            [$part->id, 'instalment', 'due_soon', 90, false],
        ], array_map(fn ($d) => [$d['id'], $d['kind'], $d['status'], (int) $d['amount'], $d['payment_under_review']], $dues));
    }

    public function test_an_assistant_of_a_course_follows_its_students_but_only_its_marks(): void
    {
        $course = Course::create(['title' => 'كيمياء', 'code' => 'CH', 'status' => 'published', 'teacher_staff_id' => $this->teacher->id]);
        $exam = Exam::create(['course_id' => $course->id, 'title' => 'اختبار الكيمياء', 'status' => 'published', 'duration_minutes' => 10, 'max_attempts' => 1, 'total_points' => 100]);
        Enrollment::create(['student_id' => $this->outsider->id, 'course_id' => $course->id, 'status' => 'active']);
        $inCourse = $this->grade($this->outsider, 20, $exam->id);
        $this->grade($this->outsider, 99); // another teacher's mark
        $this->assign('course', $course->id);

        $rows = $this->as($this->assistant)->getJson('/api/v1/follow-up/grades')->assertOk()->json('data');
        $this->assertSame([$inCourse->id], array_column($rows, 'id'));
        $this->assertSame([$this->outsider->id], array_column($this->as($this->assistant)->getJson('/api/v1/follow-up/needs-contact')->json('data.students'), 'student_id'));
    }

    public function test_a_student_or_a_parent_cannot_open_the_follow_up_data(): void
    {
        foreach (['summary', 'grades', 'needs-contact', 'dues'] as $path) {
            $this->as($this->weak)->getJson("/api/v1/follow-up/{$path}")->assertForbidden();
        }
        $this->as($this->person('ولي', 'parent', 'parent'))->getJson('/api/v1/follow-up/dues')->assertForbidden();
    }
}
