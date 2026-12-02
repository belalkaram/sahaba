<?php

namespace Tests\Feature;

use App\Models\PlatformRole;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\Tenant;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TenantProvisioningTest extends TestCase
{
    use RefreshDatabase;

    protected string $platformToken;

    protected PlatformUser $superAdmin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cleanupTenantDbs();

        // Setup platform super admin
        $superAdminRole = PlatformRole::firstOrCreate(
            ['name' => 'super_admin'],
            ['label' => 'Super Administrator', 'description' => 'Full access', 'permissions' => ['*']]
        );

        $this->superAdmin = PlatformUser::create([
            'name' => 'Platform Super Admin',
            'email' => 'superadmin@system.local',
            'password' => Hash::make('secret_platform_pass'),
            'role_id' => $superAdminRole->id,
            'status' => 'active',
        ]);

        $tokenData = PlatformToken::createTokenFor($this->superAdmin, 'Test Token');
        $this->platformToken = $tokenData['plainTextToken'];
    }

    protected function tearDown(): void
    {
        $this->cleanupTenantDbs();
        parent::tearDown();
    }

    protected function cleanupTenantDbs(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
    }

    public function test_tenant_provisioning_creates_control_and_tenant_records_with_owner(): void
    {
        $slug = 'prov-'.uniqid();
        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->postJson('/api/v1/tenants', [
            'name' => 'Prov Academy',
            'slug' => $slug,
            'type' => 'school',
            'owner' => [
                'name' => 'Prov Owner',
                'email' => "owner@{$slug}.test",
                'password' => 'OwnerPass123',
            ],
            'modules' => ['courses', 'attendance', 'offline'],
        ]);

        $response->assertCreated();
        $tenantData = $response->json('data.tenant');
        $this->assertEquals($slug, $tenantData['slug']);
        $this->assertEquals('active', $tenantData['status']);

        // Control DB records
        $this->assertDatabaseHas('tenants', ['slug' => $slug]);
        $this->assertDatabaseHas('tenant_databases', ['connection_identifier' => "tenant_{$slug}"]);
        $this->assertDatabaseHas('tenant_domains', ['domain' => "{$slug}.localhost"]);
        $this->assertDatabaseHas('tenant_features', ['feature_key' => 'courses', 'enabled' => true]);

        // Owner can login immediately to the new tenant
        $loginRes = $this->withHeaders([
            'X-Tenant' => $slug,
        ])->postJson('/api/v1/auth/login', [
            'identifier' => "owner@{$slug}.test",
            'password' => 'OwnerPass123',
        ]);

        $loginRes->assertOk();
        $token = $loginRes->json('data.token');
        $this->assertNotNull($token);

        // /auth/me returns owner role and admin experience
        $meRes = $this->withHeaders([
            'X-Tenant' => $slug,
            'Authorization' => "Bearer {$token}",
        ])->getJson('/api/v1/auth/me');

        $meRes->assertOk();
        $this->assertEquals('admin', $meRes->json('data.experience'));
        $this->assertEquals('Prov Owner', $meRes->json('data.user.name'));
    }

    public function test_self_service_registration_creates_active_tenant_for_an_independent_teacher(): void
    {
        $slug = 'reg-'.uniqid();
        $response = $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Self Registered Teacher',
            'slug' => $slug,
            'type' => 'individual_teacher',
            'admin_name' => 'Teacher Huda',
            'admin_email' => "huda@{$slug}.test",
            'password' => 'PrincipalPass123',
        ]);

        $response->assertCreated();
        $this->assertEquals($slug, $response->json('data.tenant.slug'));
        $this->assertEquals("/login?tenant={$slug}", $response->json('data.login_url'));

        // Can log in
        $loginRes = $this->withHeaders([
            'X-Tenant' => $slug,
        ])->postJson('/api/v1/auth/login', [
            'identifier' => "huda@{$slug}.test",
            'password' => 'PrincipalPass123',
        ]);
        $loginRes->assertOk();
    }

    public function test_organization_sign_up_waits_for_platform_review_then_owner_signs_in(): void
    {
        $slug = 'org-'.uniqid();
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Reviewed Academy',
            'slug' => $slug,
            'type' => 'organization',
            'organization_kind' => 'academy',
            'services' => ['online'],
            'admin_name' => 'Principal Huda',
            'admin_email' => "huda@{$slug}.test",
            'password' => 'PrincipalPass123',
        ])->assertStatus(202)->assertJsonPath('data.status', 'pending_review');

        // OD-26: no tenant yet, the slug is held, and nobody can sign in.
        $this->assertDatabaseMissing('tenants', ['slug' => $slug]);
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Copycat', 'slug' => $slug, 'type' => 'organization',
            'admin_name' => 'X', 'admin_email' => 'x@x.test', 'password' => 'Whatever123',
        ])->assertStatus(422);

        $applications = $this->withHeaders(['Authorization' => "Bearer {$this->platformToken}"])
            ->getJson('/api/v1/platform/organization-applications?status=pending')->assertOk();
        $this->assertSame(1, $applications->json('data.pending_count'));
        $this->assertArrayNotHasKey('password_hash', $applications->json('data.applications.0'));
        $id = $applications->json('data.applications.0.id');

        $this->withHeaders(['Authorization' => "Bearer {$this->platformToken}"])
            ->postJson("/api/v1/platform/organization-applications/{$id}/approve")
            ->assertOk()->assertJsonPath('data.application.status', 'approved');

        $tenant = Tenant::where('slug', $slug)->firstOrFail();
        $this->assertSame('active', $tenant->status);
        $this->assertSame('organization', $tenant->type);
        $this->assertSame('academy', $tenant->organization_kind);
        $this->assertNull(\App\Models\OrganizationApplication::findOrFail($id)->password_hash);

        // The owner signs in with the password chosen at sign-up.
        $this->withHeaders(['X-Tenant' => $slug])->postJson('/api/v1/auth/login', [
            'identifier' => "huda@{$slug}.test",
            'password' => 'PrincipalPass123',
        ])->assertOk();

        // Already reviewed.
        $this->withHeaders(['Authorization' => "Bearer {$this->platformToken}"])
            ->postJson("/api/v1/platform/organization-applications/{$id}/reject", ['reason' => 'late'])
            ->assertStatus(422);
    }

    public function test_rejected_organization_application_creates_nothing_and_frees_the_slug(): void
    {
        $slug = 'rej-'.uniqid();
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Rejected Center', 'slug' => $slug, 'type' => 'center',
            'admin_name' => 'Someone', 'admin_email' => "s@{$slug}.test", 'password' => 'SomePass123',
        ])->assertStatus(202);
        $id = \App\Models\OrganizationApplication::where('slug', $slug)->value('id');

        $this->withHeaders(['Authorization' => "Bearer {$this->platformToken}"])
            ->postJson("/api/v1/platform/organization-applications/{$id}/reject", ['reason' => 'بيانات غير مكتملة'])
            ->assertOk();

        $this->assertDatabaseMissing('tenants', ['slug' => $slug]);
        $application = \App\Models\OrganizationApplication::findOrFail($id);
        $this->assertSame('rejected', $application->status);
        $this->assertNull($application->password_hash);

        // Anyone may apply with that slug again.
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Second Try', 'slug' => $slug, 'type' => 'center',
            'admin_name' => 'Someone', 'admin_email' => "s2@{$slug}.test", 'password' => 'SomePass123',
        ])->assertStatus(202);
    }

    public function test_organization_applications_need_a_platform_token(): void
    {
        $this->getJson('/api/v1/platform/organization-applications')->assertUnauthorized();
    }

    public function test_registration_rejects_reserved_slug_and_honeypot(): void
    {
        // 1. Reserved slug
        $reservedRes = $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Admin Academy',
            'slug' => 'admin',
            'admin_name' => 'Admin',
            'admin_email' => 'admin@admin.com',
            'password' => 'password123',
        ]);
        $reservedRes->assertStatus(422);

        // 2. Honeypot filled
        $spamRes = $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Spam Academy',
            'slug' => 'spam-academy',
            'admin_name' => 'Spammer',
            'admin_email' => 'spam@spam.com',
            'password' => 'password123',
            '_hp' => 'I am a bot',
        ]);
        $spamRes->assertStatus(422);
        $this->assertEquals('SPAM_DETECTED', $spamRes->json('error.code'));
    }

    public function test_platform_metrics_and_tenant_suspension(): void
    {
        $slug = 'prov-'.uniqid();
        $tenantRes = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->postJson('/api/v1/tenants', [
            'name' => 'Metric School',
            'slug' => $slug,
            'type' => 'school',
            'owner' => [
                'name' => 'Metric Owner',
                'email' => "metric@{$slug}.test",
                'password' => 'Secret123',
            ],
        ]);
        $tenantId = $tenantRes->json('data.tenant.id');

        // Suspend tenant
        $suspendRes = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->postJson("/api/v1/tenants/{$tenantId}/suspend");
        $suspendRes->assertOk();
        $this->assertEquals('suspended', $suspendRes->json('data.tenant.status'));

        // Activate tenant
        $activateRes = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->postJson("/api/v1/tenants/{$tenantId}/activate");
        $activateRes->assertOk();
        $this->assertEquals('active', $activateRes->json('data.tenant.status'));

        // Update modules
        $moduleRes = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->putJson("/api/v1/tenants/{$tenantId}/modules", [
            'modules' => ['courses', 'attendance'],
        ]);
        $moduleRes->assertOk();

        // Metrics are read from snapshots computed by the scheduled job (R8-7)
        $this->artisan('lms:refresh-platform-metrics')->assertSuccessful();

        // Get platform metrics
        $metricsRes = $this->withHeaders([
            'Authorization' => "Bearer {$this->platformToken}",
        ])->getJson('/api/v1/platform/metrics');
        $metricsRes->assertOk();
        $this->assertGreaterThanOrEqual(1, $metricsRes->json('data.summary.total_tenants'));
        $this->assertNotEmpty($metricsRes->json('data.tenants'));
    }

    public function test_applicant_gets_emails_and_follows_the_review_with_a_secret_code(): void
    {
        \Illuminate\Support\Facades\Queue::fake();
        $slug = 'trk-'.uniqid();
        $res = $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Tracked Academy', 'slug' => $slug, 'type' => 'organization', 'organization_kind' => 'academy',
            'admin_name' => 'Applicant', 'admin_email' => "a@{$slug}.test", 'password' => 'ApplyPass123',
        ])->assertStatus(202);
        $code = $res->json('data.tracking_code');
        $this->assertNotEmpty($code);
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Jobs\SendNotificationEmail::class, fn ($j) => $j->email === "a@{$slug}.test" && str_contains($j->body, $code));
        $this->assertSame(64, strlen((string) \App\Models\OrganizationApplication::where('slug', $slug)->value('tracking_hash'))); // only a hash is stored

        $this->getJson("/api/v1/public/organization-applications/status?slug={$slug}&code={$code}")
            ->assertOk()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.tenant_slug', null);
        // A wrong code, or someone else's slug, looks the same as no application.
        $this->getJson("/api/v1/public/organization-applications/status?slug={$slug}&code=wrong")->assertNotFound();

        $id = \App\Models\OrganizationApplication::where('slug', $slug)->value('id');
        $this->withHeaders(['Authorization' => "Bearer {$this->platformToken}"])
            ->postJson("/api/v1/platform/organization-applications/{$id}/approve")->assertOk();
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Jobs\SendNotificationEmail::class, fn ($j) => $j->title === 'تمت الموافقة على مؤسستك');
        $this->getJson("/api/v1/public/organization-applications/status?slug={$slug}&code={$code}")
            ->assertOk()->assertJsonPath('data.status', 'approved')->assertJsonPath('data.tenant_slug', $slug);
    }
}
