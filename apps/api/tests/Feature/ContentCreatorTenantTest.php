<?php

namespace Tests\Feature;

use App\Models\PlatformRole;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Tenant;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * SEG-1 (ADR-012): the `content_creator` tenant type.
 */
class ContentCreatorTenantTest extends TestCase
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
            'email' => 'superadmin@system.local',
            'password' => Hash::make('secret_platform_pass'),
            'role_id' => $role->id,
            'status' => 'active',
        ]);
        $this->platformToken = PlatformToken::createTokenFor($admin, 'Test Token')['plainTextToken'];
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

    private function createCreator(array $overrides = []): TestResponse
    {
        return $this->platform()->postJson('/api/v1/tenants', array_merge([
            'name' => 'قناة سارة للتصميم',
            'slug' => 'creator-'.uniqid(),
            'type' => 'content_creator',
            'owner' => [
                'name' => 'سارة',
                'email' => 'sara.'.uniqid().'@creator.local',
                'password' => 'ValidPassword123!',
            ],
        ], $overrides));
    }

    public function test_creator_is_online_only_with_three_roles_and_no_parents_offline_or_codes(): void
    {
        $res = $this->createCreator();
        $res->assertStatus(201);

        $tenant = Tenant::findOrFail($res->json('data.tenant.id'));
        $this->assertSame('content_creator', $tenant->type);
        $this->assertSame(['online'], $tenant->services);
        $this->assertTrue($tenant->hasFeature('online'));
        $this->assertTrue($tenant->hasFeature('assessment'));
        $this->assertTrue($tenant->hasFeature('billing'));
        $this->assertFalse($tenant->hasFeature('offline'));
        $this->assertFalse($tenant->hasFeature('parents'));
        $this->assertFalse($tenant->hasFeature('credentials'));

        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);

        $roles = Role::pluck('name')->sort()->values()->all();
        $this->assertSame(['assistant', 'owner', 'student'], $roles);
        $this->assertSame('teacher', Staff::first()->staff_type);

        $ownerPerms = Role::where('name', 'owner')->first()->permissions()->pluck('name')->all();
        $this->assertContains('payments.approve', $ownerPerms);
    }

    public function test_creator_cannot_take_the_offline_service(): void
    {
        $this->createCreator(['services' => ['online', 'offline']])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED');
    }

    public function test_super_admin_cannot_enable_forced_off_modules_for_a_creator(): void
    {
        $id = $this->createCreator()->json('data.tenant.id');

        $this->platform()->putJson("/api/v1/tenants/{$id}/modules", [
            'modules' => ['core', 'online', 'assessment', 'billing', 'analytics', 'parents'],
        ])->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->platform()->putJson("/api/v1/tenants/{$id}/modules", [
            'modules' => ['core', 'online', 'billing', 'analytics'],
        ])->assertOk();
        $this->assertFalse(Tenant::find($id)->hasFeature('assessment'));
    }

    public function test_creator_type_cannot_be_changed_or_converted(): void
    {
        $id = $this->createCreator()->json('data.tenant.id');

        $this->platform()->putJson("/api/v1/tenants/{$id}", ['type' => 'organization'])
            ->assertStatus(422)->assertJsonPath('error.code', 'TYPE_CONVERSION_NOT_SUPPORTED');
        $this->platform()->postJson("/api/v1/tenants/{$id}/convert-to-organization", ['organization_kind' => 'center'])
            ->assertStatus(422)->assertJsonPath('error.code', 'TYPE_CONVERSION_NOT_SUPPORTED');
        $this->assertSame('content_creator', Tenant::find($id)->type);
    }

    public function test_teacher_cannot_be_turned_into_a_creator_by_update(): void
    {
        $id = $this->platform()->postJson('/api/v1/tenants', [
            'name' => 'معلم', 'slug' => 'tchr-'.uniqid(), 'type' => 'individual_teacher', 'services' => ['online'],
        ])->json('data.tenant.id');

        $this->platform()->putJson("/api/v1/tenants/{$id}", ['type' => 'content_creator'])
            ->assertStatus(422);
    }

    public function test_creator_endpoints_require_the_platform_token(): void
    {
        $this->postJson('/api/v1/tenants', ['name' => 'x', 'slug' => 'x-'.uniqid(), 'type' => 'content_creator'])
            ->assertStatus(401);
    }
}
