<?php

namespace Tests\Feature;

use App\Domain\Billing\Services\PaymentReviewService;
use App\Jobs\SendNotificationEmail;
use App\Models\Assignment;
use App\Models\AssignmentQuestion;
use App\Models\AssignmentSubmission;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Grade;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\PlatformSetting;
use App\Models\Question;
use App\Models\Student;
use App\Models\Subscription;
use App\Models\TenantSetting;
use App\Support\Audit\AuditCatalog;
use App\Tenancy\TenantContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** Owner requests of 2026-12-21: package length, sign-up alerts, automatic grades, live reports, places, audit log. */
class AcademyOperationsTest extends TestCase
{
    use MakesAcademy;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('academy-ops');
    }

    // ---------------------------------------------------------------- Package length

    public function test_a_package_length_is_months_and_days_and_needs_at_least_a_day(): void
    {
        $owner = $this->staff('المالك', 'owner');
        $payload = ['name' => 'مكثفة', 'price' => 100, 'currency' => 'SAR', 'billing_cycle' => 'custom'];

        $this->as($owner)->postJson('/api/v1/packages', $payload + ['duration_months' => 0, 'duration_days' => 0])->assertStatus(422);
        $id = $this->as($owner)->postJson('/api/v1/packages', $payload + ['duration_months' => 2, 'duration_days' => 10])
            ->assertCreated()->assertJsonPath('data.package.duration_months', 2)->assertJsonPath('data.package.duration_days', 10)->json('data.package.id');

        // Another field alone keeps the length; another cycle clears it.
        $this->as($owner)->putJson("/api/v1/packages/{$id}", ['price' => 120])->assertOk()->assertJsonPath('data.package.duration_days', 10);
        $this->as($owner)->putJson("/api/v1/packages/{$id}", ['billing_cycle' => 'monthly'])->assertOk()->assertJsonPath('data.package.duration_days', null);
    }

    public function test_a_custom_length_counts_from_approval_and_an_early_renewal_keeps_the_remaining_days(): void
    {
        $this->travelTo('2027-01-31 10:00:00');
        $student = $this->student('طالب');
        $package = Package::create(['name' => 'مكثفة', 'price' => 100, 'currency' => 'SAR', 'billing_cycle' => 'custom', 'duration_months' => 1, 'duration_days' => 10, 'status' => 'active']);
        $pay = fn () => app(PaymentReviewService::class)->approve(PaymentRequest::create(['student_id' => $student->id, 'package_id' => $package->id, 'amount' => 100, 'currency' => 'SAR', 'payment_method' => 'cash', 'status' => 'pending', 'submitted_at' => now()]))['subscription'];

        $first = $pay();
        $this->assertSame('2027-03-10', $first->ends_at->toDateString()); // Feb 28 + 10 days

        $this->travelTo('2027-03-01 10:00:00');
        $second = $pay();
        $this->assertSame('2027-03-10', $second->starts_at->toDateString());
        $this->assertSame('2027-04-20', $second->ends_at->toDateString());
        $this->assertSame(2, Subscription::count());
    }

    // ---------------------------------------------------------------- Sign-up alerts

    private function register(): void
    {
        app(TenantContext::class)->clear();
        $this->postJson('/api/v1/public/registration', [
            'full_name' => 'سعد محمد القحطاني', 'national_id' => '1234567897', 'region' => 'riyadh', 'governorate' => 'الرياض', 'address' => 'حي العليا شارع ١',
            'education_stage' => 'secondary', 'grade' => 1, 'student_phone' => '0555111222', 'guardian_name' => 'محمد القحطاني', 'guardian_phone' => '0555333444',
            'email' => 'saad@example.test', 'password' => 'pass12345', 'password_confirmation' => 'pass12345', 'tenants' => ['academy-ops'],
        ])->assertCreated()->assertJsonPath('data.results.0.status', 'submitted');
        app(TenantContext::class)->setTenant($this->academy);
    }

    public function test_a_new_request_mails_the_main_address_and_raises_the_pop_up(): void
    {
        Queue::fake();
        $owner = $this->staff('المالك', 'owner');
        $teacher = $this->staff('معلم', 'teacher');
        TenantSetting::setValue(TenantSetting::NOTIFICATION_EMAIL, 'main@academy.test');
        PlatformSetting::setValue(PlatformSetting::NOTIFICATION_EMAIL, 'ops@platform.test');

        $this->register();

        Queue::assertPushed(SendNotificationEmail::class, fn ($job) => $job->email === 'main@academy.test' && str_contains($job->body, 'سعد محمد القحطاني'));
        Queue::assertPushed(SendNotificationEmail::class, fn ($job) => $job->email === 'ops@platform.test' && ! str_contains($job->body, 'سعد') && $job->details === []);
        Queue::assertNotPushed(SendNotificationEmail::class, fn ($job) => $job->email === $owner->user->email);

        $popup = $this->as($owner)->getJson('/api/v1/notifications/sign-ups')->assertOk()->json('data.notifications');
        $this->assertCount(1, $popup);
        $this->assertSame('/teacher/registrations', $popup[0]['data']['url']);
        $this->as($owner)->postJson("/api/v1/notifications/{$popup[0]['id']}/read")->assertOk();
        $this->as($owner)->getJson('/api/v1/notifications/sign-ups')->assertJsonPath('data.notifications', []);
        // Only whoever manages students hears about it.
        $this->as($teacher)->getJson('/api/v1/notifications/sign-ups')->assertJsonPath('data.notifications', []);
    }

    public function test_without_a_main_address_the_owner_is_mailed_and_the_platform_is_not(): void
    {
        Queue::fake();
        $owner = $this->staff('المالك', 'owner');

        $this->register();

        Queue::assertPushed(SendNotificationEmail::class, fn ($job) => $job->email === $owner->user->email);
        Queue::assertPushed(SendNotificationEmail::class, 2); // the applicant's receipt + the owner
    }

    public function test_only_the_owner_changes_the_main_address_and_it_is_audited(): void
    {
        $this->as($this->staff('معلم', 'teacher'))->getJson('/api/v1/tenant/notification-settings')->assertForbidden();
        $owner = $this->staff('المالك', 'owner');
        $this->as($owner)->putJson('/api/v1/tenant/notification-settings', ['notification_email' => 'not-an-email'])->assertStatus(422);
        $this->as($owner)->putJson('/api/v1/tenant/notification-settings', ['notification_email' => 'main@academy.test'])
            ->assertOk()->assertJsonPath('data.recipients', ['main@academy.test']);
        $this->assertTrue(AuditLog::where('action', 'tenant.notification_settings.updated')->exists());
    }

    // ---------------------------------------------------------------- Automatic grading

    /** @return array{0: Exam, 1: Question, 2: Student} */
    private function exam(string $showResults = 'after_publish'): array
    {
        $student = $this->student('ممتحن');
        $course = Course::create(['title' => 'رياضيات', 'code' => 'MA', 'status' => 'published', 'is_free' => true]);
        Enrollment::create(['student_id' => $student->id, 'course_id' => $course->id, 'status' => 'active']);
        $exam = Exam::create(['course_id' => $course->id, 'title' => 'قصير', 'status' => 'published', 'is_published' => true, 'duration_minutes' => 10, 'max_attempts' => 2, 'total_points' => 10, 'show_results' => $showResults]);
        $question = Question::create(['exam_id' => $exam->id, 'question_text' => '١+١', 'question_type' => 'multiple_choice', 'options' => ['2', '3'], 'correct_answer' => '2', 'points' => 10, 'sort_order' => 1]);

        return [$exam, $question, $student];
    }

    private function sit(Exam $exam, $student, array $answers): void
    {
        $attempt = ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $student->id, 'attempt_number' => ExamAttempt::count() + 1, 'started_at' => now(), 'expires_at' => now()->addMinutes(10), 'status' => 'in_progress']);
        $base = "/api/v1/courses/{$exam->course_id}/exams/{$exam->id}/attempts/{$attempt->id}";
        foreach ($answers as $questionId => $text) {
            $this->as($student)->postJson("{$base}/answers", ['question_id' => $questionId, 'answer_text' => $text])->assertOk();
        }
        $this->as($student)->postJson("{$base}/submit")->assertOk();
    }

    public function test_an_automatic_exam_result_reaches_the_grade_book_and_the_best_attempt_stays(): void
    {
        [$exam, $question, $student] = $this->exam();

        $this->sit($exam, $student, [$question->id => '2']);
        $grade = Grade::where('student_id', $student->id)->firstOrFail();
        $this->assertEquals(100, $grade->percentage);
        $this->assertFalse($grade->is_published, 'results are shown after the teacher publishes');

        $this->sit($exam, $student, [$question->id => '3']);
        $this->assertEquals(100, $grade->fresh()->percentage);
        $this->assertSame(1, Grade::count());
    }

    public function test_an_exam_with_an_ungraded_essay_waits_for_the_teacher(): void
    {
        [$exam, $question, $student] = $this->exam('after_submit');
        $essay = Question::create(['exam_id' => $exam->id, 'question_text' => 'اشرح', 'question_type' => 'essay', 'points' => 5, 'sort_order' => 2]);

        $this->sit($exam, $student, [$question->id => '2', $essay->id => 'شرح']);

        $this->assertSame(0, Grade::count());
    }

    public function test_the_catch_up_command_records_older_automatic_results_once(): void
    {
        [$exam, , $student] = $this->exam();
        ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $student->id, 'attempt_number' => 1, 'started_at' => now(), 'submitted_at' => now(), 'status' => 'submitted', 'score' => 5]);

        $this->artisan('lms:grades:record-auto')->assertSuccessful();
        $this->artisan('lms:grades:record-auto')->assertSuccessful();

        $this->assertSame(['50.00'], Grade::pluck('percentage')->all());
    }

    public function test_homework_with_an_essay_answer_shows_in_the_grading_inbox(): void
    {
        [$exam, , $student] = $this->exam();
        $homework = Assignment::create(['course_id' => $exam->course_id, 'title' => 'واجب', 'status' => 'published', 'points_possible' => 10]);
        $auto = AssignmentQuestion::create(['assignment_id' => $homework->id, 'question_text' => 'q', 'question_type' => 'true_false', 'correct_answer' => 'true', 'points' => 5, 'sort_order' => 1]);
        $essay = AssignmentQuestion::create(['assignment_id' => $homework->id, 'question_text' => 'e', 'question_type' => 'essay', 'points' => 5, 'sort_order' => 2]);

        $this->as($student)->postJson("/api/v1/courses/{$exam->course_id}/assignments/{$homework->id}/submit", ['answers' => [
            ['question_id' => $auto->id, 'answer_text' => 'true'], ['question_id' => $essay->id, 'answer_text' => 'نص'],
        ]])->assertCreated();

        $inbox = $this->as($this->staff('المالك', 'owner'))->getJson('/api/v1/grading/pending')->assertOk();
        $this->assertSame([AssignmentSubmission::first()->id], array_column($inbox->json('data.submissions'), 'id'));
    }

    // ---------------------------------------------------------------- Reports, courses, places

    public function test_the_report_numbers_follow_the_period_and_the_callers_scope(): void
    {
        $owner = $this->staff('المالك', 'owner');
        $teacher = $this->staff('معلم', 'teacher');
        [$exam, , $student] = $this->exam();
        foreach ([[now(), 80], [now()->subDays(100), 20]] as [$at, $score]) {
            Grade::create(['student_id' => $student->id, 'gradable_type' => 'exam', 'gradable_id' => $exam->id, 'score' => $score, 'max_score' => 100, 'percentage' => $score, 'graded_at' => $at]);
        }

        $data = $this->as($owner)->getJson('/api/v1/reports/overview')->assertOk()->json('data');
        $this->assertSame([1, 1], [$data['students']['active'], $data['grades']['count']]);
        $this->assertEquals(80, $data['grades']['average']);
        $this->assertEquals(80, $data['courses'][0]['exam_average']);
        $this->assertNull($data['attendance']['rate'], 'no records is not zero percent');

        $wide = $this->as($owner)->getJson('/api/v1/reports/overview?from='.now()->subDays(120)->toDateString().'&to='.now()->toDateString())->json('data');
        $this->assertEquals(50, $wide['grades']['average']);

        $own = $this->as($teacher)->getJson('/api/v1/reports/overview')->assertOk()->json('data');
        $this->assertSame([0, 0, []], [$own['students']['total'], $own['grades']['count'], $own['courses']]);
        $this->as($student)->getJson('/api/v1/reports/overview')->assertForbidden();
    }

    public function test_the_course_list_carries_its_counters(): void
    {
        [$exam] = $this->exam();
        $row = $this->as($this->staff('المالك', 'owner'))->getJson('/api/v1/courses')->assertOk()->json('data.courses.0');

        $this->assertSame([$exam->course_id, 0, 0, 1, 1, false], [$row['id'], $row['modules_count'], $row['lessons_count'], $row['enrollments_count'], $row['exams_count'], $row['has_cover']]);
    }

    public function test_branch_and_room_details_are_kept_and_counted(): void
    {
        $owner = $this->staff('المالك', 'owner');
        $branch = $this->as($owner)->postJson('/api/v1/branches', ['name' => 'العليا', 'contact_phone' => '0555', 'manager_name' => 'سارة', 'working_hours' => '٤ - ٩', 'city' => 'الرياض', 'status' => 'active'])
            ->assertCreated()->assertJsonPath('data.branch.manager_name', 'سارة')->assertJsonPath('data.branch.contact_phone', '0555')->json('data.branch.id');
        $this->as($owner)->postJson("/api/v1/branches/{$branch}/classrooms", ['name' => 'ق١', 'code' => 'R1', 'capacity' => 25, 'floor' => '2', 'equipment' => ['سبورة ذكية']])
            ->assertCreated()->assertJsonPath('data.classroom.equipment', ['سبورة ذكية'])->assertJsonPath('data.classroom.status', 'active');

        $listed = $this->as($owner)->getJson('/api/v1/branches')->assertOk()->json('data.branches.0');
        $this->assertSame([1, 25, 'R1', 0], [$listed['classrooms_count'], (int) $listed['total_capacity'], $listed['classrooms'][0]['code'], $listed['classrooms'][0]['upcoming_sessions_count']]);
    }

    // ---------------------------------------------------------------- Audit log

    public function test_audit_rows_read_as_plain_arabic_and_filter_by_subject(): void
    {
        $owner = $this->staff('المالك', 'owner');
        $this->as($owner)->postJson('/api/v1/branches', ['name' => 'العليا', 'status' => 'active'])->assertCreated();
        AuditLog::create(['tenant_id' => $this->academy->id, 'actor_type' => 'system', 'action' => 'payment.approved', 'created_at' => now()]);

        $rows = $this->as($owner)->getJson('/api/v1/audit-logs?group=places')->assertOk()->json('data.audit_logs');
        $this->assertCount(1, $rows);
        $this->assertSame(['أضاف فرع', 'المالك', 'العليا', 'الفروع والقاعات'], [$rows[0]['action_label'], $rows[0]['actor_name'], $rows[0]['entity_name'], $rows[0]['group_label']]);
        $this->assertContains(['label' => 'الحالة', 'value' => 'نشط'], $rows[0]['details']);

        $this->as($owner)->getJson('/api/v1/audit-logs?to='.now()->subDays(3)->toDateString())->assertJsonPath('data.audit_logs', []);
        $this->as($owner)->getJson('/api/v1/audit-logs?group=nope')->assertStatus(422);
    }

    public function test_every_action_the_code_logs_has_an_arabic_label(): void
    {
        $logged = [];
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(app_path(), \FilesystemIterator::SKIP_DOTS)) as $file) {
            // Every AuditLogger::log( call: its first argument may be a literal or a choice between two literals.
            preg_match_all('/AuditLogger::log\(\s*(?:action:\s*)?([^,]*?),/s', (string) file_get_contents($file->getPathname()), $calls);
            foreach ($calls[1] as $argument) {
                preg_match_all("/'([a-z_]+(?:\\.[a-z_]+)+)'/", $argument, $names);
                $logged = [...$logged, ...$names[1]];
            }
        }

        $this->assertGreaterThan(80, count(array_unique($logged)));
        $this->assertSame([], array_values(array_diff(array_unique($logged), array_keys(AuditCatalog::ACTIONS))));
    }
}
