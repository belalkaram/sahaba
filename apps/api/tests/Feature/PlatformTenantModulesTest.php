<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Tenant;
use App\Models\TenantFeature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * DAC-1: the super admin's module switches. The catalog comes from the server, an unknown name is refused instead
 * of ignored, `core` cannot be switched off, and code-only sign-in keeps the module that issues the codes.
 */
class PlatformTenantModulesTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-platform-admin-token-for-tests';

    protected function setUp(): void
    {
        parent::setUp();
        config(['platform.admin_token' => self::TOKEN]);
    }

    private function platform(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.self::TOKEN]);
    }

    private function tenant(array $attributes = []): Tenant
    {
        $slug = 'mod-'.uniqid();

        return Tenant::create(array_merge(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'status' => 'active', 'auth_mode' => 'hybrid'], $attributes));
    }

    /** @return string[] */
    private function allModules(): array
    {
        return array_keys(config('authorization.modules'));
    }

    /** @return string[] */
    private function enabled(Tenant $tenant): array
    {
        $fresh = Tenant::findOrFail($tenant->id);

        return array_values(array_filter($this->allModules(), fn (string $key) => $fresh->hasFeature($key)));
    }

    public function test_catalog_lists_every_configured_module_in_order(): void
    {
        $modules = $this->platform()->getJson('/api/v1/platform/modules')->assertOk()->json('data.modules');

        $this->assertSame($this->allModules(), array_column($modules, 'key'));
        foreach ($modules as $module) {
            $this->assertSame(['key', 'label', 'description', 'locked', 'disallowed_types'], array_keys($module));
            $this->assertSame(config("authorization.modules.{$module['key']}.label"), $module['label']);
            $this->assertSame(config("authorization.modules.{$module['key']}.description"), $module['description']);
            $this->assertSame($module['key'] === 'core', $module['locked']);
            $forced = in_array($module['key'], ['offline', 'parents', 'credentials'], true);
            $this->assertSame($forced ? ['content_creator'] : [], $module['disallowed_types']);
        }
    }

    public function test_catalog_and_switches_need_a_platform_account(): void
    {
        $tenant = $this->tenant();

        $this->getJson('/api/v1/platform/modules')->assertUnauthorized();
        $this->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => ['core']])->assertUnauthorized();
        $this->assertSame($this->allModules(), $this->enabled($tenant));
    }

    public function test_every_catalog_module_can_be_switched_off_and_on_for_one_tenant_only(): void
    {
        $tenant = $this->tenant();
        $other = $this->tenant();

        foreach (array_diff($this->allModules(), ['core']) as $module) {
            $without = array_values(array_diff($this->allModules(), [$module]));
            $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => $without])->assertOk();
            $this->assertSame($without, $this->enabled($tenant));
        }
        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => $this->allModules()])->assertOk();

        $this->assertSame($this->allModules(), $this->enabled($tenant));
        $this->assertSame(0, TenantFeature::where('tenant_id', $other->id)->count());
    }

    public function test_unknown_module_is_refused_and_nothing_changes(): void
    {
        $tenant = $this->tenant();

        $res = $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => ['core', 'online', 'courses', 'meetings']])
            ->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $message = $res->json('error.details.modules.0');
        $this->assertStringContainsString('courses', $message);
        $this->assertStringContainsString('meetings', $message);
        $this->assertStringNotContainsString('online', $message);
        $this->assertSame(0, TenantFeature::where('tenant_id', $tenant->id)->count());
        $this->assertSame(0, AuditLog::where('action', 'tenant.modules_updated')->count());
    }

    public function test_provisioning_refuses_an_unknown_module(): void
    {
        $slug = 'mod-'.uniqid();

        $this->platform()->postJson('/api/v1/tenants', ['name' => 'New', 'slug' => $slug, 'type' => 'individual_teacher', 'modules' => ['online', 'courses']])
            ->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->assertDatabaseMissing('tenants', ['slug' => $slug]);
    }

    public function test_core_stays_on_when_omitted_and_the_audit_entry_has_before_and_after(): void
    {
        $tenant = $this->tenant();

        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => ['billing', 'online']])->assertOk();

        $this->assertSame(['core', 'online', 'billing'], $this->enabled($tenant));
        $payload = AuditLog::where('action', 'tenant.modules_updated')->where('tenant_id', $tenant->id)->sole()->payload;
        $this->assertSame($this->allModules(), $payload['before']);
        $this->assertSame(['core', 'online', 'billing'], $payload['after']);
    }

    public function test_modules_a_type_may_never_enable_are_still_refused(): void
    {
        $tenant = $this->tenant(['type' => 'content_creator']);

        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => ['core', 'online', 'offline']])
            ->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->assertSame(0, TenantFeature::where('tenant_id', $tenant->id)->count());
    }

    public function test_credentials_cannot_be_switched_off_while_sign_in_is_by_code_only(): void
    {
        $tenant = $this->tenant(['auth_mode' => 'coupon']);
        $without = array_values(array_diff($this->allModules(), ['credentials']));

        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => $without])
            ->assertStatus(422)->assertJsonPath('error.code', 'MODULE_REQUIRED_BY_AUTH_MODE');
        $this->assertSame(0, TenantFeature::where('tenant_id', $tenant->id)->count());

        // Other modules can still change, and the switch works once the sign-in mode does not need it.
        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => ['credentials']])->assertOk();
        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}", ['auth_mode' => 'hybrid'])->assertOk();
        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}/modules", ['modules' => $without])->assertOk();
        $this->assertSame($without, $this->enabled($tenant));
    }

    public function test_code_only_sign_in_is_refused_while_credentials_is_off(): void
    {
        $tenant = $this->tenant();
        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'credentials', 'enabled' => false]);

        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}", ['auth_mode' => 'coupon', 'name' => 'Changed'])
            ->assertStatus(422)->assertJsonPath('error.code', 'MODULE_REQUIRED_BY_AUTH_MODE');
        $this->assertSame('hybrid', $tenant->fresh()->auth_mode);
        $this->assertNotSame('Changed', $tenant->fresh()->name);

        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}", ['auth_mode' => 'password'])->assertOk();

        TenantFeature::where('tenant_id', $tenant->id)->update(['enabled' => true]);
        $this->platform()->putJson("/api/v1/tenants/{$tenant->id}", ['auth_mode' => 'coupon'])->assertOk();
        $this->assertSame('coupon', $tenant->fresh()->auth_mode);
    }
}
