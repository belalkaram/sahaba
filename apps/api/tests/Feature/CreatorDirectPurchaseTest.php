<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Course;
use App\Models\Entitlement;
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
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * SEG-5 (ADR-012 §6): a visitor buys a creator's course from its public page —
 * sign up → see the offer → pay by transfer with proof → the creator approves → the course opens.
 */
class CreatorDirectPurchaseTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $ownerToken;

    protected Course $course;

    protected Package $package;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $this->tenant = Tenant::create([
            'name' => 'قناة البرمجة', 'slug' => 'seg5-'.uniqid(), 'type' => 'content_creator', 'status' => 'active',
            'accepts_registrations' => true, 'seat_quota' => 20,
        ]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$this->tenant->slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.content_creator.roles'), 'content_creator');

        $owner = TenantUser::create(['name' => 'المنشئ', 'email' => 'owner@seg5.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];

        $this->course = Course::create(['title' => 'Laravel من الصفر', 'status' => 'published', 'is_public' => true, 'is_free' => false]);
        $this->package = Package::create(['name' => 'كورس Laravel', 'price' => 199, 'currency' => 'SAR', 'status' => 'active', 'billing_cycle' => 'one_time']);
        PackageEntitlement::create(['package_id' => $this->package->id, 'entitlement_key' => 'course:'.$this->course->id]);
        Package::create(['name' => 'باقة لا تخص الكورس', 'price' => 50, 'status' => 'active']);

        TenantSetting::setValue(TenantSetting::PAYMENT_SETTINGS, ['accepted_methods' => ['bank_transfer'], 'iban' => 'SA0000000000000000000000']);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function as(?string $token): self
    {
        $headers = ['X-Tenant-Slug' => $this->tenant->slug];
        if ($token) {
            $headers['Authorization'] = 'Bearer '.$token;
        }

        return $this->withHeaders($headers);
    }

    public function test_visitor_buys_a_course_end_to_end(): void
    {
        // 1. The public course page shows only the offer that opens this course, with a server-side price.
        $page = $this->as(null)->getJson("/api/v1/public/academy/courses/{$this->course->id}")->assertOk();
        $page->assertJsonCount(1, 'data.course.offers')
            ->assertJsonPath('data.course.offers.0.package_id', $this->package->id)
            ->assertJsonPath('data.course.offers.0.price', 199)
            ->assertJsonPath('data.course.payment_methods', ['bank_transfer']);

        // 2. Sign up (adult learner) — no access yet.
        $token = $this->as(null)->postJson('/api/v1/public/learners/signup', [
            'name' => 'Karim Adel', 'email' => 'karim@seg5.test', 'country' => 'SA', 'device_id' => 'dev-1',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234',
        ])->assertStatus(201)->json('data.token');

        $this->as($token)->getJson("/api/v1/courses/{$this->course->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCESS_REQUIRES_SUBSCRIPTION')
            ->assertJsonPath('error.details.required_package_ids', [$this->package->id]);

        // 3. Pay by transfer with a proof; an amount sent by the client is ignored.
        $paymentId = $this->as($token)->post('/api/v1/payment-requests', [
            'package_id' => $this->package->id,
            'amount' => 1,
            'payment_method' => 'bank_transfer',
            'proof' => UploadedFile::fake()->image('receipt.jpg'),
        ], ['Accept' => 'application/json'])->assertStatus(201)->json('data.payment_request.id');

        $this->assertDatabaseHas('payment_requests', ['id' => $paymentId, 'amount' => 199], 'tenant');

        // 4. The creator (owner) approves; the course opens without signing in again.
        $this->as($this->ownerToken)->postJson("/api/v1/payment-requests/{$paymentId}/approve", ['notes' => 'ok'])->assertOk();

        $this->as($token)->getJson("/api/v1/courses/{$this->course->id}")
            ->assertOk()
            ->assertJsonPath('data.course.access.allowed', true);

        // A course bought once stays open: no end date on the subscription or the entitlement.
        $this->assertNull(Subscription::where('payment_request_id', $paymentId)->value('ends_at'));
        $this->assertNull(Entitlement::where('entitlement_key', 'course:'.$this->course->id)->value('expires_at'));
    }

    public function test_yearly_package_gives_twelve_months(): void
    {
        $this->package->update(['billing_cycle' => 'yearly']);
        $token = $this->as(null)->postJson('/api/v1/public/learners/signup', [
            'name' => 'Sara', 'email' => 'sara@seg5.test', 'country' => 'SA', 'device_id' => 'dev-1',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234',
        ])->json('data.token');
        $paymentId = $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX-Y',
        ])->assertStatus(201)->json('data.payment_request.id');

        $this->as($this->ownerToken)->postJson("/api/v1/payment-requests/{$paymentId}/approve")->assertOk();

        $sub = Subscription::where('payment_request_id', $paymentId)->firstOrFail();
        $this->assertSame(12, (int) round($sub->starts_at->diffInMonths($sub->ends_at)));
    }

    public function test_unpublished_or_private_course_is_not_offered(): void
    {
        $this->course->update(['is_public' => false]);

        $this->as(null)->getJson("/api/v1/public/academy/courses/{$this->course->id}")->assertNotFound();
    }

    public function test_learner_cannot_approve_their_own_payment(): void
    {
        $token = $this->as(null)->postJson('/api/v1/public/learners/signup', [
            'name' => 'Karim Adel', 'email' => 'karim2@seg5.test', 'country' => 'SA', 'device_id' => 'dev-1',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234',
        ])->json('data.token');

        $paymentId = $this->as($token)->postJson('/api/v1/payment-requests', [
            'package_id' => $this->package->id, 'payment_method' => 'bank_transfer', 'reference_code' => 'TX-1',
        ])->assertStatus(201)->json('data.payment_request.id');

        $this->as($token)->postJson("/api/v1/payment-requests/{$paymentId}/approve")->assertStatus(403);
    }
}
