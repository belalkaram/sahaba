<?php

namespace Tests\Feature\Audit;

use App\Domain\Analytics\Services\AnalyticsCalculationService;
use App\Domain\Attendance\Services\StudentQrService;
use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Assignment;
use App\Models\AttendanceRecord;
use App\Models\AttendanceRecordChange;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Lesson;
use App\Models\LessonMaterial;
use App\Models\Meeting;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\StudentAnalyticsSnapshot;
use App\Models\StudentRegistrationRequest;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantSetting;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use App\Tenancy\TenantRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Production-readiness audit (2026-12-01).
 *
 * Each test asserts the CORRECT behaviour. A failing test is a confirmed defect, not a broken test.
 * Findings and fixes: docs/audit/2026-12-01-production-readiness/README.md
 */
class ProductionReadinessAuditTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'audit-academy';

    protected Tenant $tenant;

    protected string $conn;

    /** Teacher A (the actor) and teacher B (owns the resources under test). */
    protected array $a;

    protected array $b;

    protected SchoolClass $classB;

    protected ClassSession $sessionB;

    protected Course $courseB;

    protected Student $studentInB;

    protected array $studentInBUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->conn = 'audit_test_'.uniqid();
        $this->cleanup();

        $this->tenant = Tenant::create(['name' => 'Audit Academy', 'slug' => self::SLUG, 'type' => 'organization', 'status' => 'active', 'accepts_registrations' => true]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => $this->conn, 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $this->tenant->id, 'domain' => self::SLUG.'.localhost', 'active' => true]);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $this->a = $this->staff('teacher-a@audit.test', 'teacher');
        $this->b = $this->staff('teacher-b@audit.test', 'teacher');

        $this->courseB = Course::create(['code' => 'B-1', 'title' => 'Course of teacher B', 'teacher_staff_id' => $this->b['staff']->id, 'status' => 'published', 'is_free' => true]);
        $this->classB = SchoolClass::create(['name' => 'Class of teacher B', 'code' => 'CLS-B', 'status' => 'active', 'teacher_staff_id' => $this->b['staff']->id]);
        $this->sessionB = ClassSession::create(['class_id' => $this->classB->id, 'title' => 'S1', 'starts_at' => now(), 'ends_at' => now()->addHour(), 'attendance_mode' => 'both', 'timing_mode' => 'scheduled', 'status' => 'in_progress']);

        $this->studentInBUser = $this->student('in-b@audit.test');
        $this->studentInB = $this->studentInBUser['student'];
        $this->classB->students()->attach($this->studentInB->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()]);
    }

    protected function tearDown(): void
    {
        $this->cleanup();
        parent::tearDown();
    }

    private function cleanup(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
    }

    private function user(string $email, string $type, string $role): array
    {
        $user = TenantUser::create(['name' => $email, 'email' => $email, 'password' => Hash::make('secret123'), 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return ['user' => $user, 'token' => TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function staff(string $email, string $role): array
    {
        $u = $this->user($email, 'staff', $role);
        $u['staff'] = Staff::create(['user_id' => $u['user']->id, 'staff_type' => $role, 'status' => 'active']);

        return $u;
    }

    private function student(string $email): array
    {
        $u = $this->user($email, 'student', 'student');
        $u['student'] = Student::create(['user_id' => $u['user']->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);

        return $u;
    }

    private function as(array $actor)
    {
        return $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.$actor['token']]);
    }

    private function assertDenied($response, string $why): void
    {
        $this->assertContains($response->status(), [403, 404], $why.' (got HTTP '.$response->status().')');
    }

    // ---------------------------------------------------------------- Attendance

    public function test_att_01_assistant_cannot_record_attendance_in_an_unassigned_class(): void
    {
        $assistant = $this->staff('assistant@audit.test', 'assistant');

        $res = $this->as($assistant)->postJson("/api/v1/sessions/{$this->sessionB->id}/attendance", ['student_id' => $this->studentInB->id, 'status' => 'absent']);

        $this->assertDenied($res, 'An assistant with scope "assigned" recorded attendance in a class they are not assigned to');
    }

    public function test_att_02_teacher_cannot_correct_attendance_in_another_teachers_class(): void
    {
        $record = AttendanceRecord::create(['session_id' => $this->sessionB->id, 'student_id' => $this->studentInB->id, 'status' => 'present', 'attendance_mode' => 'manual', 'recorded_at' => now()]);

        $res = $this->as($this->a)->putJson("/api/v1/attendance-records/{$record->id}", ['status' => 'absent', 'reason' => 'tampering test']);

        $this->assertDenied($res, 'Teacher A changed attendance in teacher B\'s class');
        $this->assertSame('present', $record->fresh()->status);
    }

    public function test_att_03_teacher_cannot_delete_attendance_in_another_teachers_class(): void
    {
        $record = AttendanceRecord::create(['session_id' => $this->sessionB->id, 'student_id' => $this->studentInB->id, 'status' => 'present', 'attendance_mode' => 'manual', 'recorded_at' => now()]);

        $res = $this->as($this->a)->deleteJson("/api/v1/attendance-records/{$record->id}");

        $this->assertDenied($res, 'Teacher A deleted attendance in teacher B\'s class');
        $this->assertNotNull($record->fresh());
    }

    public function test_att_04_second_qr_scan_of_same_student_is_reported_and_not_duplicated(): void
    {
        $qr = app(StudentQrService::class)->generateToken($this->studentInB, $this->tenant);

        $first = $this->as($this->b)->postJson("/api/v1/sessions/{$this->sessionB->id}/attendance/scan", ['token' => $qr['token']])->assertOk();
        $second = $this->as($this->b)->postJson("/api/v1/sessions/{$this->sessionB->id}/attendance/scan", ['token' => $qr['token']])->assertOk();

        $this->assertFalse($first->json('data.already_recorded'));
        $this->assertTrue($second->json('data.already_recorded'));
        $this->assertSame(1, AttendanceRecord::where('session_id', $this->sessionB->id)->count());
    }

    // ---------------------------------------------------------------- Classes & sessions

    public function test_cls_01_student_cannot_read_the_roster_of_a_class_they_are_not_in(): void
    {
        $outsider = $this->student('outsider@audit.test');

        $res = $this->as($outsider)->getJson("/api/v1/classes/{$this->classB->id}");

        $this->assertDenied($res, 'A student outside the class read its roster (names, contacts of other students)');
    }

    public function test_cls_02_student_cannot_read_a_session_with_its_attendance_records(): void
    {
        $outsider = $this->student('outsider2@audit.test');

        $res = $this->as($outsider)->getJson("/api/v1/sessions/{$this->sessionB->id}");

        $this->assertDenied($res, 'A student outside the class read the session roster and attendance');
    }

    public function test_cls_03_teacher_cannot_update_another_teachers_class(): void
    {
        $res = $this->as($this->a)->putJson("/api/v1/classes/{$this->classB->id}", ['name' => 'hijacked', 'teacher_staff_id' => $this->a['staff']->id]);

        $this->assertDenied($res, 'Teacher A renamed / took over teacher B\'s class');
        $this->assertSame('Class of teacher B', $this->classB->fresh()->name);
    }

    public function test_cls_04_teacher_cannot_delete_another_teachers_class(): void
    {
        $res = $this->as($this->a)->deleteJson("/api/v1/classes/{$this->classB->id}");

        $this->assertDenied($res, 'Teacher A deleted teacher B\'s class');
        $this->assertNotNull($this->classB->fresh());
    }

    public function test_cls_05_teacher_cannot_add_students_to_another_teachers_class(): void
    {
        $other = $this->student('other@audit.test');

        $res = $this->as($this->a)->postJson("/api/v1/classes/{$this->classB->id}/students", ['student_id' => $other['student']->id]);

        $this->assertDenied($res, 'Teacher A changed the roster of teacher B\'s class');
    }

    public function test_cls_06_teacher_cannot_create_a_session_in_another_teachers_class(): void
    {
        $res = $this->as($this->a)->postJson("/api/v1/classes/{$this->classB->id}/sessions", ['title' => 'fake', 'starts_at' => now()->addDay()->toIso8601String()]);

        $this->assertDenied($res, 'Teacher A scheduled a session (and notified students) in teacher B\'s class');
    }

    public function test_cls_07_teacher_cannot_cancel_another_teachers_session(): void
    {
        $res = $this->as($this->a)->postJson("/api/v1/sessions/{$this->sessionB->id}/cancel");

        $this->assertDenied($res, 'Teacher A cancelled teacher B\'s session');
        $this->assertSame('in_progress', $this->sessionB->fresh()->status);
    }

    // ---------------------------------------------------------------- Live sessions (meetings)

    public function test_live_01_teacher_cannot_create_a_live_on_another_teachers_course(): void
    {
        $res = $this->as($this->a)->postJson('/api/v1/meetings', ['title' => 'fake live', 'course_id' => $this->courseB->id, 'meet_url' => 'https://meet.google.com/abc-defg-hij', 'start_time' => now()->addHour()->toIso8601String()]);

        $this->assertDenied($res, 'Teacher A created a live on teacher B\'s course');
    }

    public function test_live_02_teacher_cannot_cancel_another_teachers_live(): void
    {
        $meeting = Meeting::create(['title' => 'B live', 'provider' => 'manual', 'external_meeting_id' => 'manual-'.Str::random(6), 'join_url' => 'https://meet.google.com/abc-defg-hij', 'status' => 'scheduled', 'course_id' => $this->courseB->id, 'host_staff_id' => $this->b['staff']->id, 'start_time' => now()->addHour()]);

        $res = $this->as($this->a)->postJson("/api/v1/meetings/{$meeting->id}/cancel");

        $this->assertDenied($res, 'Teacher A cancelled teacher B\'s live');
        $this->assertSame('scheduled', $meeting->fresh()->status);
    }

    public function test_live_03_student_outside_the_class_cannot_join_a_live_linked_to_its_session(): void
    {
        $outsider = $this->student('outsider3@audit.test');
        $meeting = Meeting::create(['title' => 'Class B live', 'provider' => 'manual', 'external_meeting_id' => 'manual-'.Str::random(6), 'join_url' => 'https://meet.google.com/abc-defg-hij', 'status' => 'scheduled', 'session_id' => $this->sessionB->id, 'start_time' => now()]);

        $res = $this->as($outsider)->getJson("/api/v1/meetings/{$meeting->id}/join");

        $this->assertDenied($res, 'A student outside the class got the join link of a class-session live');
    }

    // ---------------------------------------------------------------- Enrollment

    public function test_enr_01_student_cannot_enroll_another_student(): void
    {
        $actor = $this->student('actor@audit.test');
        $victim = $this->student('victim@audit.test');

        $res = $this->as($actor)->postJson("/api/v1/courses/{$this->courseB->id}/enroll", ['student_id' => $victim['student']->id]);

        $this->assertDenied($res, 'A student enrolled another student');
        $this->assertFalse(Enrollment::where('student_id', $victim['student']->id)->exists());
    }

    public function test_enr_02_student_cannot_skip_payment_by_sending_their_own_student_id(): void
    {
        $paid = Course::create(['code' => 'PAID-1', 'title' => 'Paid course', 'teacher_staff_id' => $this->b['staff']->id, 'status' => 'published', 'is_free' => false]);
        $s = $this->student('payer@audit.test');

        $res = $this->as($s)->postJson("/api/v1/courses/{$paid->id}/enroll", ['student_id' => $s['student']->id]);

        $this->assertDenied($res, 'Paid-course entitlement check skipped when student_id is sent');
        $this->assertFalse(Enrollment::where('student_id', $s['student']->id)->where('course_id', $paid->id)->exists());
    }

    public function test_enr_03_student_cannot_self_enroll_in_an_unpublished_course(): void
    {
        $draft = Course::create(['code' => 'DRAFT-1', 'title' => 'Draft', 'teacher_staff_id' => $this->b['staff']->id, 'status' => 'draft', 'is_free' => true]);
        $s = $this->student('drafty@audit.test');

        $this->as($s)->postJson("/api/v1/courses/{$draft->id}/enroll");

        $this->assertFalse(Enrollment::where('course_id', $draft->id)->exists(), 'A student enrolled in a draft course');
    }

    public function test_enr_04_enrolling_twice_keeps_a_single_enrollment(): void
    {
        $s = $this->student('twice@audit.test');

        $this->as($s)->postJson("/api/v1/courses/{$this->courseB->id}/enroll")->assertSuccessful();
        $this->as($s)->postJson("/api/v1/courses/{$this->courseB->id}/enroll")->assertSuccessful();

        $this->assertSame(1, Enrollment::where('student_id', $s['student']->id)->count());
    }

    // ---------------------------------------------------------------- Assessment

    public function test_asm_01_student_not_enrolled_cannot_start_an_exam_of_the_course(): void
    {
        $exam = Exam::create(['course_id' => $this->courseB->id, 'title' => 'Quiz', 'duration_minutes' => 10, 'total_points' => 10, 'max_attempts' => 1, 'status' => 'published', 'is_published' => true]);
        $s = $this->student('not-enrolled@audit.test');

        $res = $this->as($s)->postJson("/api/v1/courses/{$this->courseB->id}/exams/{$exam->id}/start");

        $this->assertDenied($res, 'A student who is not enrolled started the exam');
    }

    public function test_asm_02_student_not_enrolled_cannot_submit_an_assignment_of_the_course(): void
    {
        $assignment = Assignment::create(['course_id' => $this->courseB->id, 'title' => 'HW', 'points_possible' => 10, 'status' => 'published', 'due_at' => now()->addDay()]);
        $s = $this->student('not-enrolled2@audit.test');

        $res = $this->as($s)->postJson("/api/v1/courses/{$this->courseB->id}/assignments/{$assignment->id}/submit", ['content' => 'my answer']);

        $this->assertDenied($res, 'A student who is not enrolled submitted the assignment');
    }

    // ---------------------------------------------------------------- Billing

    private function package(): Package
    {
        TenantSetting::setValue(TenantSetting::PAYMENT_SETTINGS, ['accepted_methods' => ['instapay'], 'instapay_address' => 'audit@instapay']);

        return Package::create(['name' => 'Monthly', 'code' => 'PKG-'.Str::random(4), 'price' => 300, 'currency' => 'SAR', 'billing_cycle' => 'monthly', 'status' => 'active']);
    }

    public function test_pay_01_student_cannot_declare_a_lower_amount_than_the_package_price(): void
    {
        $pkg = $this->package();
        $s = $this->student('cheap@audit.test');

        $this->as($s)->postJson('/api/v1/payment-requests', ['package_id' => $pkg->id, 'amount' => 1, 'payment_method' => 'instapay', 'reference_code' => 'X1']);

        $stored = PaymentRequest::where('student_id', $s['student']->id)->first();
        $this->assertTrue($stored === null || (float) $stored->amount === 300.0, 'A payment request was stored with a student-chosen amount of '.($stored?->amount).' for a 300 SAR package');
    }

    public function test_pay_02_duplicate_pending_payment_for_same_package_and_month_is_refused(): void
    {
        $pkg = $this->package();
        $s = $this->student('dup-pay@audit.test');
        $body = ['package_id' => $pkg->id, 'payment_method' => 'instapay', 'reference_code' => 'X2', 'period_month' => now()->format('Y-m')];

        $this->as($s)->postJson('/api/v1/payment-requests', $body)->assertCreated();
        $this->as($s)->postJson('/api/v1/payment-requests', $body);

        $this->assertSame(1, PaymentRequest::where('student_id', $s['student']->id)->where('status', 'pending')->count(), 'Two pending requests for the same package and month');
    }

    // ---------------------------------------------------------------- Content / materials

    public function test_mat_01_teacher_cannot_download_materials_of_another_teachers_course(): void
    {
        $lesson = Lesson::create(['course_id' => $this->courseB->id, 'title' => 'L1', 'type' => 'text', 'status' => 'published', 'sort_order' => 1]);
        $material = LessonMaterial::create(['lesson_id' => $lesson->id, 'title' => 'Notes', 'kind' => 'link', 'url' => 'https://example.com/notes.pdf', 'sort_order' => 1]);

        $res = $this->as($this->a)->get("/api/v1/materials/{$material->id}/download", ['Accept' => 'application/json']);

        $this->assertDenied($res, 'Teacher A opened teacher B\'s lesson material');
    }

    // ---------------------------------------------------------------- Registration

    private function registration(array $override = []): array
    {
        return array_merge([
            'full_name' => 'عبدالله محمد العتيبي', 'national_id' => '1000000008', 'region' => 'riyadh', 'governorate' => 'الدرعية',
            'address' => 'حي النخيل، شارع الأمير سلطان', 'education_stage' => 'secondary', 'grade' => 2, 'student_phone' => '0512345678',
            'guardian_name' => 'محمد سعد العتيبي', 'guardian_phone' => '0555555555', 'password' => 'Secret123', 'password_confirmation' => 'Secret123',
            'tenants' => [self::SLUG],
        ], $override);
    }

    public function test_reg_01_same_national_id_cannot_open_two_pending_requests_in_one_academy(): void
    {
        $this->postJson('/api/v1/public/registration', $this->registration())->assertCreated();
        $this->postJson('/api/v1/public/registration', $this->registration());

        $count = app(TenantRunner::class)->run($this->tenant, fn () => StudentRegistrationRequest::where('status', 'pending')->count());
        $this->assertSame(1, $count, 'The same national ID has '.$count.' pending requests in one academy');
    }

    public function test_reg_02_registering_with_the_phone_of_an_existing_student_is_refused_up_front(): void
    {
        $this->studentInBUser['user']->update(['phone' => '0512345678']);

        $this->postJson('/api/v1/public/registration', $this->registration());

        $count = app(TenantRunner::class)->run($this->tenant, fn () => StudentRegistrationRequest::count());
        $this->assertSame(0, $count, 'A request was accepted for a phone number that already belongs to a student (it can never be approved)');
    }

    // ---------------------------------------------------------------- Behaviour added by the fixes (2026-12-02)

    public function test_att_05_assigned_assistant_can_correct_attendance_and_the_change_is_kept_for_the_teacher(): void
    {
        $assistant = $this->staff('assigned-assistant@audit.test', 'assistant');
        StaffAssignment::create(['staff_id' => $assistant['staff']->id, 'assignable_type' => 'class', 'assignable_id' => $this->classB->id]);
        $record = AttendanceRecord::create(['session_id' => $this->sessionB->id, 'student_id' => $this->studentInB->id, 'status' => 'absent', 'attendance_mode' => 'manual', 'recorded_at' => now()]);

        $this->as($assistant)->putJson("/api/v1/attendance-records/{$record->id}", ['status' => 'excused', 'reason' => 'medical note'])->assertOk();

        $this->assertSame('excused', $record->fresh()->status);
        $this->assertSame(1, AttendanceRecordChange::where('attendance_record_id', $record->id)->count());
    }

    public function test_att_06_absent_student_who_scans_later_is_recorded_late(): void
    {
        $record = AttendanceRecord::create(['session_id' => $this->sessionB->id, 'student_id' => $this->studentInB->id, 'status' => 'absent', 'attendance_mode' => 'system', 'recorded_at' => now()]);
        $qr = app(StudentQrService::class)->generateToken($this->studentInB, $this->tenant);

        $res = $this->as($this->b)->postJson("/api/v1/sessions/{$this->sessionB->id}/attendance/scan", ['token' => $qr['token']])->assertOk();

        $this->assertSame('late', $res->json('data.student.status'));
        $this->assertSame('late', $record->fresh()->status);
        $this->assertSame(1, AttendanceRecord::where('session_id', $this->sessionB->id)->count());
    }

    public function test_cls_08_student_class_list_has_no_roster_of_other_students(): void
    {
        $res = $this->as($this->studentInBUser)->getJson('/api/v1/classes')->assertOk();

        $this->assertCount(1, $res->json('data.classes'));
        $this->assertArrayNotHasKey('students', $res->json('data.classes.0'));
    }

    public function test_live_04_live_needs_a_course_and_the_creator_is_the_host(): void
    {
        $base = ['title' => 'Weekly live', 'meet_url' => 'https://meet.google.com/abc-defg-hij', 'start_time' => now()->addHour()->toIso8601String()];

        $this->as($this->b)->postJson('/api/v1/meetings', $base)->assertStatus(422);

        $res = $this->as($this->b)->postJson('/api/v1/meetings', $base + ['course_id' => $this->courseB->id])->assertCreated();
        $this->assertSame($this->b['staff']->id, $res->json('data.meeting.host_staff_id'));

        $this->as($this->b)->postJson('/api/v1/meetings', $base + ['course_id' => $this->courseB->id, 'host_staff_id' => $this->a['staff']->id])->assertForbidden();
    }

    public function test_live_05_student_join_is_counted_as_live_attendance_for_the_teacher(): void
    {
        Enrollment::create(['student_id' => $this->studentInB->id, 'course_id' => $this->courseB->id, 'status' => 'active', 'enrolled_at' => now()]);
        $meeting = Meeting::create(['title' => 'B live', 'provider' => 'manual', 'external_meeting_id' => 'manual-'.Str::random(6), 'join_url' => 'https://meet.google.com/abc-defg-hij', 'status' => 'scheduled', 'course_id' => $this->courseB->id, 'host_staff_id' => $this->b['staff']->id, 'start_time' => now(), 'duration_minutes' => 60]);

        $this->as($this->studentInBUser)->getJson("/api/v1/meetings/{$meeting->id}/join")->assertOk();
        $this->as($this->studentInBUser)->getJson("/api/v1/meetings/{$meeting->id}/join")->assertOk();

        $report = $this->as($this->b)->getJson("/api/v1/meetings/{$meeting->id}/attendance")->assertOk();
        $report->assertJsonPath('data.summary.expected', 1)->assertJsonPath('data.summary.attended', 1)
            ->assertJsonPath('data.students.0.join_count', 2);

        $this->assertDenied($this->as($this->a)->getJson("/api/v1/meetings/{$meeting->id}/attendance"), 'Teacher A read the attendance of teacher B\'s live');
    }

    public function test_live_06_teacher_list_shows_only_their_own_lives(): void
    {
        Meeting::create(['title' => 'B live', 'provider' => 'manual', 'external_meeting_id' => 'manual-'.Str::random(6), 'join_url' => 'https://meet.google.com/abc-defg-hij', 'host_url' => 'https://meet.google.com/abc-defg-hij', 'status' => 'scheduled', 'course_id' => $this->courseB->id, 'host_staff_id' => $this->b['staff']->id, 'start_time' => now()->addHour()]);

        $this->assertSame([], $this->as($this->a)->getJson('/api/v1/meetings')->assertOk()->json('data.meetings'));
        $this->assertCount(1, $this->as($this->b)->getJson('/api/v1/meetings')->assertOk()->json('data.meetings'));
    }

    public function test_asm_03_teacher_cannot_create_or_edit_exams_of_another_teachers_course(): void
    {
        $exam = Exam::create(['course_id' => $this->courseB->id, 'title' => 'Quiz', 'duration_minutes' => 10, 'total_points' => 10, 'max_attempts' => 1, 'status' => 'draft', 'is_published' => false]);

        $this->assertDenied($this->as($this->a)->postJson("/api/v1/courses/{$this->courseB->id}/exams", ['title' => 'Fake', 'duration_minutes' => 10]), 'Teacher A created an exam in teacher B\'s course');
        $this->assertDenied($this->as($this->a)->putJson("/api/v1/courses/{$this->courseB->id}/exams/{$exam->id}", ['title' => 'Hijacked']), 'Teacher A edited teacher B\'s exam');
        $this->assertDenied($this->as($this->a)->getJson("/api/v1/courses/{$this->courseB->id}/exams"), 'Teacher A listed teacher B\'s draft exams');
        $this->assertSame('Quiz', $exam->fresh()->title);
    }

    public function test_mat_02_materials_accept_pdf_and_office_files_only(): void
    {
        Storage::fake('local');
        $lesson = Lesson::create(['course_id' => $this->courseB->id, 'title' => 'L1', 'type' => 'text', 'status' => 'published', 'sort_order' => 1]);
        $url = "/api/v1/lessons/{$lesson->id}/materials";

        $this->as($this->b)->post($url, ['title' => 'Virus', 'kind' => 'file', 'file' => UploadedFile::fake()->create('setup.exe', 10, 'application/x-msdownload')], ['Accept' => 'application/json'])->assertStatus(422);
        $this->as($this->b)->post($url, ['title' => 'Slides', 'kind' => 'file', 'file' => UploadedFile::fake()->create('week1.pptx', 30 * 1024, 'application/vnd.openxmlformats-officedocument.presentationml.presentation')], ['Accept' => 'application/json'])->assertCreated();
        $this->as($this->b)->post($url, ['title' => 'Too big', 'kind' => 'file', 'file' => UploadedFile::fake()->create('huge.pdf', 101 * 1024, 'application/pdf')], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_ana_01_per_course_analytics_do_not_query_a_missing_class_course_link(): void
    {
        // classes have no course_id (REV-10): the per-course attendance rate is unknown, not a broken query.
        Enrollment::create(['student_id' => $this->studentInB->id, 'course_id' => $this->courseB->id, 'status' => 'active', 'enrolled_at' => now()]);
        AttendanceRecord::create(['session_id' => $this->sessionB->id, 'student_id' => $this->studentInB->id, 'status' => 'present', 'attendance_mode' => 'manual', 'recorded_at' => now()]);

        app(AnalyticsCalculationService::class)->computeAllForStudent($this->studentInB);

        $this->assertNull(StudentAnalyticsSnapshot::where('student_id', $this->studentInB->id)->where('course_id', $this->courseB->id)->value('attendance_rate'));
        $this->assertEquals(100.0, (float) StudentAnalyticsSnapshot::where('student_id', $this->studentInB->id)->whereNull('course_id')->value('attendance_rate'));
    }
}
