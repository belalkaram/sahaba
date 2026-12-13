<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Billing\Services\InstalmentService;
use App\Models\Course;
use App\Models\Entitlement;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\PackageEntitlement;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantSetting;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * SEG-7 (ADR-012 §7, closes AUD-10): instalments set by the teacher; grace days, then access suspended until paid.
 */
class InstalmentTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $ownerToken;

    protected Course $course;

    protected Package $package;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'seg7', 'slug' => 'seg7-'.uniqid(), 'type' => 'content_creator', 'status' => 'active',
            'accepts_registrations' => true, 'seat_quota' => 20,
        ]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$this->tenant->slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.content_creator.roles'), 'content_creator');

        $owner = TenantUser::create(['name' => 'Owner', 'email' => 'owner@seg7.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];

        $this->course = Course::create(['title' => 'Course', 'status' => 'published', 'is_public' => true, 'is_free' => false]);
        $this->package = Package::create(['name' => 'Full course', 'price' => 1000, 'currency' => 'SAR', 'status' => 'active', 'billing_cycle' => 'one_time']);
        PackageEntitlement::create(['package_id' => $this->package->id, 'entitlement_key' => 'course:'.$this->course->id]);
        TenantSetting::setValue(TenantSetting::PAYMENT_SETTINGS, ['accepted_methods' => ['bank_transfer'], 'iban' => 'SA00']);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function as(?string $token): self
    {
        return $this->withHeaders(array_filter(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => $token ? 'Bearer '.$token : null]));
    }

    private function learner(string $email): string
    {
        return $this->as(null)->postJson('/api/v1/public/learners/signup', [
            'name' => 'Learner', 'email' => $email, 'country' => 'SA', 'device_id' => 'dev-1',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234',
        ])->assertStatus(201)->json('data.token');
    }

    private function approve(string $paymentId): void
    {
        $this->as($this->ownerToken)->postJson("/api/v1/payment-requests/{$paymentId}/approve")->assertOk();
    }

    private function courseAllowed(string $token): bool
    {
        $res = $this->as($token)->getJson("/api/v1/courses/{$this->course->id}");

        return $res->status() === 200 && $res->json('data.course.access.allowed') === true;
    }

    public function test_teacher_sets_a_plan_and_parts_add_up_to_the_price(): void
    {
        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 3, 'grace_days' => 5])
            ->assertOk()
            ->assertJsonPath('data.plan.amounts', [333.34, 333.33, 333.33]);

        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 13])
            ->assertStatus(422);
    }

    public function test_full_instalment_cycle_suspends_and_restores_access(): void
    {
        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 2, 'grace_days' => 5])->assertOk();
        $token = $this->learner('a@seg7.test');

        // Part 1: server-side amount = first part, not the full price and not the client's amount.
        $first = $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'pay_in_instalments' => true, 'amount' => 1,
            'payment_method' => 'bank_transfer', 'reference_code' => 'TX-1',
        ])->assertStatus(201);
        $this->assertEquals(500, $first->json('data.payment_request.amount'));
        $this->approve($first->json('data.payment_request.id'));
        $this->assertTrue($this->courseAllowed($token));

        $schedule = $this->as($token)->getJson('/api/v1/me/instalments')->assertOk()->json('data.instalments');
        $this->assertCount(2, $schedule);
        $this->assertSame('paid', $schedule[0]['status']);
        $this->assertSame('pending', $schedule[1]['status']);

        // Due next month; within grace nothing happens; after grace access is suspended.
        $service = app(InstalmentService::class);
        $this->assertSame(0, $service->enforce(CarbonImmutable::today()->addMonthNoOverflow()->addDays(5))['suspended']);
        $this->assertSame(1, $service->enforce(CarbonImmutable::today()->addMonthNoOverflow()->addDays(6))['suspended']);
        $this->assertFalse($this->courseAllowed($token));
        $this->assertSame('suspended', Subscription::first()->status);

        // Part 2 paid ⇒ access back.
        $second = $this->as($token)->postJson('/api/v1/payment-requests', [
            'instalment_id' => $schedule[1]['id'], 'payment_method' => 'bank_transfer', 'reference_code' => 'TX-2',
        ])->assertStatus(201);
        $this->assertEquals(500, $second->json('data.payment_request.amount'));
        $this->approve($second->json('data.payment_request.id'));

        $this->assertTrue($this->courseAllowed($token));
        $this->assertSame(1, Subscription::count(), 'a later part must not create a second subscription');
        $this->assertSame(0, Instalment::where('status', 'pending')->count());
    }

    public function test_staff_revoked_access_is_not_revived_by_a_payment(): void
    {
        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 2])->assertOk();
        $token = $this->learner('b@seg7.test');
        $id = $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'pay_in_instalments' => true, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX',
        ])->json('data.payment_request.id');
        $this->approve($id);

        Subscription::query()->update(['status' => 'cancelled']);
        Entitlement::query()->update(['is_active' => false]);

        $part = Instalment::where('sequence', 2)->firstOrFail();
        $id2 = $this->as($token)->postJson('/api/v1/payment-requests', [
            'instalment_id' => $part->id, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX2',
        ])->json('data.payment_request.id');
        $this->approve($id2);

        $this->assertFalse($this->courseAllowed($token));
    }

    public function test_hand_revoked_entitlement_stays_revoked_after_a_suspension_is_lifted(): void
    {
        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 2, 'grace_days' => 0])->assertOk();
        $token = $this->learner('c@seg7.test');
        $id = $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'pay_in_instalments' => true, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX',
        ])->json('data.payment_request.id');
        $this->approve($id);
        $entitlement = Entitlement::firstOrFail();

        // Staff revokes by hand, then the next part goes overdue and is paid.
        $this->as($this->ownerToken)->postJson("/api/v1/entitlements/{$entitlement->id}/revoke", ['reason' => 'refund'])->assertOk();
        app(InstalmentService::class)->enforce(CarbonImmutable::today()->addMonthNoOverflow()->addDays(1));
        $this->assertSame('suspended', Subscription::first()->status);

        $part = Instalment::where('sequence', 2)->firstOrFail();
        $id2 = $this->as($token)->postJson('/api/v1/payment-requests', [
            'instalment_id' => $part->id, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX2',
        ])->json('data.payment_request.id');
        $this->approve($id2);

        $this->assertSame('active', Subscription::first()->status);
        $this->assertFalse($entitlement->fresh()->is_active, 'a hand revocation must survive the instalment restore');
        $this->assertFalse($this->courseAllowed($token));
    }

    public function test_instalments_only_when_offered_and_only_own_parts(): void
    {
        $token = $this->learner('c@seg7.test');
        $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'pay_in_instalments' => true, 'payment_method' => 'bank_transfer',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INSTALMENTS_NOT_OFFERED');

        // Another learner's part is not payable by this learner.
        $this->as($this->ownerToken)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 2])->assertOk();
        $other = $this->learner('d@seg7.test');
        $id = $this->as($other)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'pay_in_instalments' => true, 'payment_method' => 'bank_transfer', 'reference_code' => 'X',
        ])->json('data.payment_request.id');
        $this->approve($id);
        $foreignPart = Instalment::where('sequence', 2)->firstOrFail();

        $this->as($token)->postJson('/api/v1/payment-requests', [
            'instalment_id' => $foreignPart->id, 'payment_method' => 'bank_transfer',
        ])->assertNotFound();
    }

    public function test_learner_cannot_change_the_plan(): void
    {
        $token = $this->learner('e@seg7.test');
        $this->as($token)->putJson("/api/v1/packages/{$this->package->id}/instalment-plan", ['instalment_count' => 12])
            ->assertStatus(403);
    }
}
