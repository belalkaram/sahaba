<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\OrganizationApplication;
use App\Models\PlatformRole;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\Tenant;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * SEG-8 (ADR-012 §1): super admin creator sign-up switch, creator application queue,
 * public creator sign-up, and approval provisioning a content_creator tenant.
 */
class CreatorSignupControlsTest extends TestCase
{
    use RefreshDatabase;

    protected string $platformToken;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $role = PlatformRole::firstOrCreate(
            ['name' => 'super_admin'],
            ['label' => 'Super Administrator', 'description' => 'Full access', 'permissions' => ['*']]
        );
        $admin = PlatformUser::create([
            'name' => 'Platform Super Admin',
            'email' => 'sa-seg8@platform.test',
            'password' => Hash::make('PlatformSecret2026!'),
            'role_id' => $role->id,
            'status' => 'active',
        ]);
        $this->platformToken = PlatformToken::createTokenFor($admin, 'SEG-8 Test')['plainTextToken'];
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    private function platform(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$this->platformToken]);
    }

    public function test_creator_signup_is_off_by_default_and_refuses_public_applications(): void
    {
        $this->getJson('/api/v1/public/config')
            ->assertOk()
            ->assertJsonPath('data.creator_signup_enabled', false);

        $this->platform()->getJson('/api/v1/platform/settings')
            ->assertOk()
            ->assertJsonPath('data.creator_signup_enabled', false);

        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'قناة كريم',
            'slug' => 'karim-'.uniqid(),
            'type' => 'content_creator',
            'admin_name' => 'كريم',
            'admin_email' => 'karim@example.com',
            'password' => 'StrongPass123!',
        ])->assertStatus(403)
            ->assertJsonPath('error.code', 'CREATOR_SIGNUP_DISABLED');

        $this->assertSame(0, OrganizationApplication::count());
    }

    public function test_super_admin_can_toggle_creator_signup_and_it_is_audited(): void
    {
        $this->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => true])
            ->assertUnauthorized();

        $this->platform()->putJson('/api/v1/platform/settings', [])
            ->assertStatus(422);

        $this->platform()->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => true])
            ->assertOk()
            ->assertJsonPath('data.creator_signup_enabled', true)
            ->assertJsonPath('data.demo_login_enabled', false);

        $this->getJson('/api/v1/public/config')
            ->assertOk()
            ->assertJsonPath('data.creator_signup_enabled', true);

        $this->assertTrue(AuditLog::where('action', 'platform.settings.updated')->exists());

        $this->platform()->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => false])
            ->assertOk()
            ->assertJsonPath('data.creator_signup_enabled', false);
    }

    public function test_creator_signup_refuses_offline_service_when_enabled(): void
    {
        $this->platform()->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => true])->assertOk();

        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'قناة سلمى',
            'slug' => 'salma-'.uniqid(),
            'type' => 'content_creator',
            'services' => ['online', 'offline'],
            'admin_name' => 'سلمى',
            'admin_email' => 'salma@example.com',
            'password' => 'StrongPass123!',
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED');
    }

    public function test_creator_application_queues_filters_and_approves_as_content_creator_tenant(): void
    {
        $this->platform()->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => true])->assertOk();

        $orgSlug = 'org-'.uniqid();
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'أكاديمية النور',
            'slug' => $orgSlug,
            'type' => 'organization',
            'organization_kind' => 'academy',
            'admin_name' => 'هدى',
            'admin_email' => "huda@{$orgSlug}.test",
            'password' => 'StrongPass123!',
        ])->assertStatus(202);

        $creatorSlug = 'creator-'.uniqid();
        $signup = $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'استوديو طارق للتصميم',
            'slug' => $creatorSlug,
            'type' => 'content_creator',
            'admin_name' => 'طارق',
            'admin_email' => "tariq@{$creatorSlug}.test",
            'password' => 'CreatorPass123!',
        ])->assertStatus(202)
            ->assertJsonPath('data.status', 'pending_review')
            ->assertJsonPath('data.application.organization_kind', 'content_creator');

        $trackingCode = $signup->json('data.tracking_code');
        $this->assertNotEmpty($trackingCode);
        $this->assertDatabaseMissing('tenants', ['slug' => $creatorSlug]);

        // Filter queue by kind=content_creator vs kind=organization
        $creatorsOnly = $this->platform()
            ->getJson('/api/v1/platform/organization-applications?status=pending&kind=content_creator')
            ->assertOk();
        $this->assertCount(1, $creatorsOnly->json('data.applications'));
        $this->assertSame($creatorSlug, $creatorsOnly->json('data.applications.0.slug'));

        $orgsOnly = $this->platform()
            ->getJson('/api/v1/platform/organization-applications?status=pending&kind=organization')
            ->assertOk();
        $this->assertCount(1, $orgsOnly->json('data.applications'));
        $this->assertSame($orgSlug, $orgsOnly->json('data.applications.0.slug'));

        $appId = $creatorsOnly->json('data.applications.0.id');

        // Approve → provisions content_creator tenant (online-only, forced-off modules)
        $this->platform()
            ->postJson("/api/v1/platform/organization-applications/{$appId}/approve")
            ->assertOk()
            ->assertJsonPath('data.application.status', 'approved');

        $tenant = Tenant::where('slug', $creatorSlug)->firstOrFail();
        $this->assertSame('content_creator', $tenant->type);
        $this->assertNull($tenant->organization_kind);
        $this->assertSame(['online'], $tenant->services);
        $this->assertFalse($tenant->hasFeature('offline'));
        $this->assertFalse($tenant->hasFeature('parents'));
        $this->assertFalse($tenant->hasFeature('credentials'));

        // Public status reflects approval
        $this->getJson("/api/v1/public/organization-applications/status?slug={$creatorSlug}&code={$trackingCode}")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.tenant_slug', $creatorSlug);

        // Creator owner logs in with the password chosen at sign-up
        $this->withHeaders(['X-Tenant' => $creatorSlug])->postJson('/api/v1/auth/login', [
            'identifier' => "tariq@{$creatorSlug}.test",
            'password' => 'CreatorPass123!',
        ])->assertOk();
    }

    public function test_rejected_creator_application_creates_no_tenant_and_frees_slug(): void
    {
        $this->platform()->putJson('/api/v1/platform/settings', ['creator_signup_enabled' => true])->assertOk();

        $slug = 'rej-creator-'.uniqid();
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'قناة مرفوضة',
            'slug' => $slug,
            'type' => 'content_creator',
            'admin_name' => 'سامي',
            'admin_email' => "sami@{$slug}.test",
            'password' => 'CreatorPass123!',
        ])->assertStatus(202);

        $appId = OrganizationApplication::where('slug', $slug)->value('id');
        $this->platform()
            ->postJson("/api/v1/platform/organization-applications/{$appId}/reject", ['reason' => 'بيانات ناقصة'])
            ->assertOk();

        $this->assertDatabaseMissing('tenants', ['slug' => $slug]);

        // Slug is free again
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'قناة جديدة',
            'slug' => $slug,
            'type' => 'content_creator',
            'admin_name' => 'سامي',
            'admin_email' => "sami2@{$slug}.test",
            'password' => 'CreatorPass123!',
        ])->assertStatus(202);
    }
}
