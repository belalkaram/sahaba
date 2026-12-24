<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Platform\Billing\TenantPlanService;
use App\Models\PlatformInvoice;
use App\Models\PlatformRole;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantPlan;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * SEG-6 (ADR-012 §5): the super admin sets each tenant's platform plan (monthly or lifetime);
 * invoices, proof upload, review, and the past-due growth stop.
 */
class PlatformPlanTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $platformToken;

    protected string $ownerToken;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $role = PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'Super', 'description' => 'All', 'permissions' => ['*']]);
        $admin = PlatformUser::create(['name' => 'Admin', 'email' => 'sa@seg6.test', 'password' => Hash::make('secret_pass_123'), 'role_id' => $role->id, 'status' => 'active']);
        $admin->roles()->attach(PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'Super Administrator'])->id);
        $this->platformToken = PlatformToken::createTokenFor($admin, 't')['plainTextToken'];

        $this->tenant = Tenant::create(['name' => 'seg6', 'slug' => 'seg6-'.uniqid(), 'type' => 'content_creator', 'status' => 'active', 'seat_quota' => 50]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$this->tenant->slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.content_creator.roles'), 'content_creator');

        $owner = TenantUser::create(['name' => 'Owner', 'email' => 'owner@seg6.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function platform(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$this->platformToken]);
    }

    private function owner(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$this->ownerToken, 'X-Tenant-Slug' => $this->tenant->slug]);
    }

    private function setPlan(array $body)
    {
        return $this->platform()->putJson("/api/v1/platform/tenants/{$this->tenant->id}/plan", $body);
    }

    public function test_monthly_plan_issues_one_invoice_per_month(): void
    {
        $start = CarbonImmutable::today()->subMonths(2)->toDateString();
        $this->setPlan(['billing_cycle' => 'monthly', 'amount' => 300, 'starts_at' => $start, 'grace_days' => 7])
            ->assertOk()->assertJsonPath('data.plan.billing_cycle', 'monthly');

        // Start two months ago ⇒ 3 periods due (start, +1, +2).
        $this->assertSame(3, PlatformInvoice::where('tenant_id', $this->tenant->id)->count());

        // The daily job is idempotent.
        app(TenantPlanService::class)->runDaily();
        $this->assertSame(3, PlatformInvoice::where('tenant_id', $this->tenant->id)->count());
    }

    public function test_lifetime_plan_issues_a_single_invoice(): void
    {
        $this->setPlan(['billing_cycle' => 'lifetime', 'amount' => 5000])->assertOk();
        app(TenantPlanService::class)->runDaily(CarbonImmutable::today()->addYear());

        $this->assertSame(1, PlatformInvoice::where('tenant_id', $this->tenant->id)->count());
        $this->assertNull(TenantPlan::first()->next_due_at);
    }

    public function test_overdue_tenant_cannot_add_learners_until_the_invoice_is_paid(): void
    {
        $this->setPlan(['billing_cycle' => 'monthly', 'amount' => 300, 'starts_at' => CarbonImmutable::today()->subDays(20)->toDateString(), 'grace_days' => 7])
            ->assertOk()->assertJsonPath('data.plan.status', 'past_due');

        $this->owner()->postJson('/api/v1/students', ['name' => 'Learner', 'email' => 'l@seg6.test'])
            ->assertStatus(402)->assertJsonPath('error.code', 'PLAN_PAST_DUE');
        $this->owner()->postJson('/api/v1/courses', ['title' => 'New'])
            ->assertStatus(402);

        // Tenant uploads the proof; the super admin marks it paid; growth is open again.
        $invoiceId = $this->owner()->getJson('/api/v1/tenant/plan')->assertOk()->json('data.invoices.0.id');
        $this->owner()->post("/api/v1/tenant/plan/invoices/{$invoiceId}/proof", ['proof' => UploadedFile::fake()->image('p.jpg')], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.invoice.status', 'submitted');

        $this->platform()->getJson('/api/v1/platform/invoices?status=submitted')->assertOk()->assertJsonCount(1, 'data.invoices');
        $this->platform()->postJson("/api/v1/platform/invoices/{$invoiceId}/mark-paid")
            ->assertOk()->assertJsonPath('data.plan.status', 'active');
        $this->platform()->postJson("/api/v1/platform/invoices/{$invoiceId}/mark-paid")->assertStatus(409);

        $this->owner()->postJson('/api/v1/students', ['name' => 'Learner', 'email' => 'l@seg6.test'])->assertStatus(201);
    }

    public function test_returned_proof_goes_back_to_pending(): void
    {
        $this->setPlan(['billing_cycle' => 'lifetime', 'amount' => 1000])->assertOk();
        $invoiceId = PlatformInvoice::first()->id;
        $this->owner()->post("/api/v1/tenant/plan/invoices/{$invoiceId}/proof", ['proof' => UploadedFile::fake()->image('p.jpg')], ['Accept' => 'application/json'])->assertOk();

        $this->platform()->postJson("/api/v1/platform/invoices/{$invoiceId}/return", [])->assertStatus(422);
        $this->platform()->postJson("/api/v1/platform/invoices/{$invoiceId}/return", ['reason' => 'صورة غير واضحة'])
            ->assertOk()->assertJsonPath('data.invoice.status', 'pending');
    }

    public function test_tenant_without_plan_is_not_billed_or_blocked(): void
    {
        $this->owner()->getJson('/api/v1/tenant/plan')->assertOk()->assertJsonPath('data.plan', null);
        $this->owner()->postJson('/api/v1/students', ['name' => 'Learner', 'email' => 'free@seg6.test'])->assertStatus(201);
    }

    public function test_plan_endpoints_are_platform_only_and_invoices_are_tenant_bound(): void
    {
        $this->owner()->putJson("/api/v1/platform/tenants/{$this->tenant->id}/plan", ['billing_cycle' => 'monthly', 'amount' => 0])
            ->assertStatus(401);
        $this->setPlan(['billing_cycle' => 'monthly', 'amount' => -5])->assertStatus(422);

        // An invoice of another tenant is not reachable from this tenant.
        $other = Tenant::create(['name' => 'other', 'slug' => 'other-'.uniqid(), 'type' => 'individual_teacher', 'status' => 'active']);
        $foreign = PlatformInvoice::create([
            'tenant_id' => $other->id, 'billing_cycle' => 'lifetime', 'period_start' => now()->toDateString(),
            'amount' => 10, 'currency' => 'SAR', 'due_at' => now()->toDateString(), 'status' => 'pending',
        ]);
        $this->owner()->post("/api/v1/tenant/plan/invoices/{$foreign->id}/proof", ['proof' => UploadedFile::fake()->image('p.jpg')], ['Accept' => 'application/json'])
            ->assertNotFound();
    }
}
