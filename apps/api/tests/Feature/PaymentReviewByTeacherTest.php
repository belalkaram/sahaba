<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Package;
use App\Models\PackageEntitlement;
use App\Models\ParentProfile;
use App\Models\PaymentRequest;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * PAY-REV-2 (owner decision 2026-12-02): package payments are reviewed by the teacher, or by the
 * teacher's assistants when the teacher allows them. Uses the real catalog roles.
 */
class PaymentReviewByTeacherTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'payrev-academy';

    protected array $teacherA;

    protected array $teacherB;

    protected array $assistant;

    protected array $finance;

    protected PaymentRequest $paymentA;

    protected PaymentRequest $paymentB;

    protected array $studentActor;

    protected Student $student;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $tenant = Tenant::create(['name' => self::SLUG, 'slug' => self::SLUG, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'payrev_test_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => self::SLUG.'.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        $this->teacherA = $this->staff('teacher-a@payrev.test', 'teacher');
        $this->teacherB = $this->staff('teacher-b@payrev.test', 'teacher');
        $this->assistant = $this->staff('assistant@payrev.test', 'assistant');
        $this->finance = $this->staff('finance@payrev.test', 'finance');

        $courseA = Course::create(['code' => 'A-1', 'title' => 'Course A', 'teacher_staff_id' => $this->teacherA['staff']->id, 'status' => 'published', 'is_free' => false]);
        $courseB = Course::create(['code' => 'B-1', 'title' => 'Course B', 'teacher_staff_id' => $this->teacherB['staff']->id, 'status' => 'published', 'is_free' => false]);

        $this->studentActor = $this->user('student@payrev.test', 'student', 'student');
        $student = $this->student = Student::create(['user_id' => $this->studentActor['user']->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);

        $this->paymentA = $this->payment($student, $courseA, 'PKG-A');
        $this->paymentB = $this->payment($student, $courseB, 'PKG-B');
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_teacher_approves_a_payment_for_their_own_package(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/payment-requests/{$this->paymentA->id}/approve")
            ->assertOk();

        $this->assertSame('approved', $this->paymentA->fresh()->status);
    }

    public function test_teacher_cannot_review_another_teachers_package(): void
    {
        $this->as($this->teacherA)->postJson("/api/v1/payment-requests/{$this->paymentB->id}/approve")->assertForbidden();
        $this->as($this->teacherA)->postJson("/api/v1/payment-requests/{$this->paymentB->id}/reject", ['reason' => 'x'])->assertForbidden();
        $this->as($this->teacherA)->getJson("/api/v1/payment-requests/{$this->paymentB->id}")->assertForbidden();
        $this->assertSame('pending', $this->paymentB->fresh()->status);

        // The list only holds the teacher's own payments.
        $ids = collect($this->as($this->teacherA)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'))->pluck('id');
        $this->assertTrue($ids->contains($this->paymentA->id));
        $this->assertFalse($ids->contains($this->paymentB->id));
    }

    public function test_assistant_reviews_only_after_the_teacher_allows_it_and_until_revoked(): void
    {
        $this->as($this->assistant)->postJson("/api/v1/payment-requests/{$this->paymentA->id}/approve")->assertForbidden();
        $this->assertSame([], $this->as($this->assistant)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'));

        $this->as($this->teacherA)
            ->postJson('/api/v1/me/payment-reviewers', ['staff_id' => $this->assistant['staff']->id])
            ->assertCreated()
            ->assertJsonPath('data.allowed.0.staff_id', $this->assistant['staff']->id);
        $this->assertTrue(AuditLog::where('action', 'payments.payment_reviewer_allowed')->exists());

        // Allowed by teacher A: reviews A's payments, still not B's.
        $this->as($this->assistant)->postJson("/api/v1/payment-requests/{$this->paymentB->id}/approve")->assertForbidden();
        $this->as($this->assistant)->postJson("/api/v1/payment-requests/{$this->paymentA->id}/reject", ['reason' => 'الإيصال مو واضح'])->assertOk();
        $this->assertSame('rejected', $this->paymentA->fresh()->status);

        $this->as($this->teacherA)
            ->deleteJson("/api/v1/me/payment-reviewers/{$this->assistant['staff']->id}")
            ->assertOk()
            ->assertJsonCount(0, 'data.allowed');
        $this->assertSame([], $this->as($this->assistant)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'));
    }

    public function test_only_a_teacher_manages_payment_reviewers_and_only_assistants_can_be_chosen(): void
    {
        $this->as($this->assistant)->getJson('/api/v1/me/payment-reviewers')->assertForbidden();
        $this->as($this->finance)->postJson('/api/v1/me/payment-reviewers', ['staff_id' => $this->assistant['staff']->id])->assertForbidden();

        $this->as($this->teacherA)
            ->postJson('/api/v1/me/payment-reviewers', ['staff_id' => $this->teacherB['staff']->id])
            ->assertStatus(422);
    }

    public function test_finance_still_sees_all_payments_but_does_not_approve(): void
    {
        $ids = collect($this->as($this->finance)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'))->pluck('id');
        $this->assertCount(2, $ids);

        $this->as($this->finance)->postJson("/api/v1/payment-requests/{$this->paymentA->id}/approve")->assertForbidden();
    }

    public function test_student_and_parent_list_only_their_own_payments(): void
    {
        // Another student's payment must never appear for this student or this parent.
        $otherUser = $this->user('other@payrev.test', 'student', 'student');
        $other = Student::create(['user_id' => $otherUser['user']->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);
        $course = Course::first();
        $otherPayment = $this->payment($other, $course, 'PKG-OTHER');

        $ids = collect($this->as($this->studentActor)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'))->pluck('id');
        $this->assertEqualsCanonicalizing([$this->paymentA->id, $this->paymentB->id], $ids->all());
        $this->as($this->studentActor)->getJson("/api/v1/payment-requests/{$otherPayment->id}")->assertForbidden();

        $parent = $this->user('parent@payrev.test', 'parent', 'parent');
        $profile = ParentProfile::create(['user_id' => $parent['user']->id, 'status' => 'active']);
        $this->student->parents()->attach($profile->id, ['relation_type' => 'father']);

        $ids = collect($this->as($parent)->getJson('/api/v1/payment-requests')->assertOk()->json('data.payment_requests'))->pluck('id');
        $this->assertEqualsCanonicalizing([$this->paymentA->id, $this->paymentB->id], $ids->all());
        $this->as($parent)->getJson("/api/v1/payment-requests/{$this->paymentA->id}")->assertOk();
        $this->as($parent)->getJson("/api/v1/payment-requests/{$otherPayment->id}")->assertForbidden();
        $this->as($parent)->postJson("/api/v1/payment-requests/{$this->paymentA->id}/approve")->assertForbidden();
    }

    private function payment(Student $student, Course $course, string $code): PaymentRequest
    {
        $package = Package::create(['code' => $code, 'name' => $code, 'price' => 100, 'currency' => 'SAR', 'status' => 'active']);
        PackageEntitlement::create(['package_id' => $package->id, 'entitlement_key' => 'course:'.$course->id]);

        return PaymentRequest::create([
            'student_id' => $student->id,
            'package_id' => $package->id,
            'amount' => 100,
            'currency' => 'SAR',
            'payment_method' => 'bank_transfer',
            'status' => 'pending',
            'submitted_at' => now(),
        ]);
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

    private function as(array $actor)
    {
        return $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.$actor['token']]);
    }
}
