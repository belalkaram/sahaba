<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Platform\Services\TenantLandingService;
use App\Models\AccessPolicy;
use App\Models\AuditLog;
use App\Models\PlatformRole;
use App\Models\PlatformUser;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Tenancy\TenantDatabaseManager;
use App\Tenancy\TenantProvisioningService;
use App\Tenancy\TenantRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** OD-70: the super admin repairs an owner's sign-in, empties an account, and deletes it, without touching any other. */
class PlatformTenantControlTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $mariam;

    private Tenant $other;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->mariam = $this->academy('mariam-1', 'individual_teacher');
        $this->other = $this->academy('other-1', 'organization');
        $this->token = $this->platformToken('super_admin');
    }

    private function academy(string $slug, string $type): Tenant
    {
        $tenant = app(TenantProvisioningService::class)->provision(['name' => $slug, 'slug' => $slug, 'type' => $type, 'brand_tagline' => 'وصف',
            'owner' => ['name' => 'مالك', 'email' => 'owner@example.com', 'password' => 'Secret-123']]);
        app(TenantRunner::class)->run($tenant, function () {
            $user = TenantUser::create(['name' => 'طالب', 'email' => 'student@example.com', 'password' => 'Secret-123', 'type' => 'student', 'status' => 'active']);
            Student::create(['user_id' => $user->id, 'student_code' => 'STU-1', 'status' => 'active']);
        });
        foreach (['materials/a.pdf', 'proofs/b.png', 'images/staff/c.png', 'images/logo/d.png'] as $file) {
            Storage::disk('local')->put("tenants/{$slug}/{$file}", 'x');
        }
        Storage::disk('local')->put("reports/{$tenant->id}/r.csv", 'x');
        Storage::disk('local')->put("platform-invoice-proofs/{$tenant->id}/p.png", 'x');
        AccessPolicy::create(['scope' => 'tenant', 'scope_key' => $tenant->id, 'rules' => ['pages' => []], 'version' => 1]);

        return $tenant;
    }

    private function platformToken(string $role, bool $confirmed = true): string
    {
        $user = PlatformUser::create(['name' => 'مدير', 'email' => Str::random(6).'@platform.test', 'password' => 'secret123', 'status' => 'active']);
        $user->roles()->attach(PlatformRole::firstOrCreate(['name' => $role], ['label' => $role])->id);
        $token = $user->createToken()['plainTextToken'];
        if ($confirmed) {
            $this->console('POST', '/platform/auth/confirm', ['password' => 'secret123'], $token)->assertOk();
        }

        return $token;
    }

    private function console(string $method, string $path, array $body = [], ?string $token = null): TestResponse
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['Authorization' => 'Bearer '.($token ?? $this->token)])->json($method, '/api/v1'.$path, $body);
    }

    private function login(Tenant $tenant, string $email = 'owner@example.com', string $password = 'Secret-123'): TestResponse
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $tenant->slug])->postJson('/api/v1/auth/login', ['identifier' => $email, 'password' => $password]);
    }

    private function me(Tenant $tenant, string $token): TestResponse
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $tenant->slug, 'Authorization' => 'Bearer '.$token])->getJson('/api/v1/auth/me');
    }

    private function assertOtherIsUntouched(): void
    {
        $this->assertSame('active', $this->other->fresh()->status);
        $this->login($this->other)->assertOk();
        $this->assertSame(1, app(TenantRunner::class)->run($this->other, fn () => Student::count()));
        Storage::disk('local')->assertExists(['tenants/other-1/materials/a.pdf', "reports/{$this->other->id}/r.csv"]);
        $this->assertSame(1, AccessPolicy::where('scope_key', $this->other->id)->count());
    }

    public function test_overview_shows_the_owners_and_what_the_account_holds(): void
    {
        $data = $this->console('GET', "/tenants/{$this->mariam->id}/overview")->assertOk()->json('data');
        $this->assertSame('owner@example.com', $data['owners'][0]['email']);
        $this->assertSame(['students' => 1, 'staff' => 1, 'parents' => 0, 'courses' => 0, 'payments' => 0], $data['counts']);
        $this->assertArrayNotHasKey('password', $data['owners'][0]);
    }

    public function test_a_new_password_and_email_let_the_owner_in_and_end_old_sessions(): void
    {
        $session = $this->login($this->mariam)->assertOk()->json('data.token');
        $owner = $this->console('GET', "/tenants/{$this->mariam->id}/overview")->json('data.owners.0.id');
        $url = "/tenants/{$this->mariam->id}/owners/{$owner}";

        $this->console('PUT', $url, ['email' => 'Student@example.com'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['email']]]);
        $this->console('PUT', $url, ['email' => 'Mariam@Example.com', 'password' => 'New-Secret-9'])->assertOk()->assertJsonPath('data.owner.email', 'mariam@example.com');

        $this->me($this->mariam, $session)->assertUnauthorized();
        $this->login($this->mariam)->assertUnauthorized();
        $this->login($this->mariam, 'mariam@example.com', 'New-Secret-9')->assertOk();
        $this->login($this->other)->assertOk();

        $log = AuditLog::where('action', 'tenant.owner_updated')->firstOrFail();
        $this->assertStringNotContainsString('New-Secret-9', json_encode($log->payload));
        $this->assertSame($this->mariam->id, $log->tenant_id);
    }

    public function test_only_owner_accounts_can_be_changed_and_a_second_owner_can_be_added(): void
    {
        $student = app(TenantRunner::class)->run($this->mariam, fn () => TenantUser::where('type', 'student')->value('id'));
        $this->console('PUT', "/tenants/{$this->mariam->id}/owners/{$student}", ['password' => 'New-Secret-9'])->assertNotFound();

        $this->console('POST', "/tenants/{$this->mariam->id}/owners", ['name' => 'مالك ثان', 'email' => 'second@example.com', 'password' => 'Secret-456'])->assertCreated();
        $this->login($this->mariam, 'second@example.com', 'Secret-456')->assertOk()->assertJsonPath('data.experience', 'admin');
    }

    public function test_wiping_leaves_an_empty_account_its_owner_can_open(): void
    {
        $session = $this->login($this->mariam)->json('data.token');
        $this->console('POST', "/tenants/{$this->mariam->id}/wipe-data", ['confirm_slug' => 'mariam-1'])->assertOk()->assertJsonPath('data.files_deleted', true);

        $this->me($this->mariam, $session)->assertUnauthorized();
        $token = $this->login($this->mariam)->assertOk()->json('data.token');
        $this->me($this->mariam, $token)->assertOk();
        $this->login($this->mariam, 'student@example.com')->assertUnauthorized();
        $counts = $this->console('GET', "/tenants/{$this->mariam->id}/overview")->json('data.counts');
        $this->assertSame(['students' => 0, 'staff' => 1, 'parents' => 0, 'courses' => 0, 'payments' => 0], $counts);

        $tenant = $this->mariam->fresh();
        $this->assertSame(['active', 'وصف'], [$tenant->status, $tenant->brand_tagline]);
        Storage::disk('local')->assertMissing(['tenants/mariam-1/materials/a.pdf', 'tenants/mariam-1/proofs/b.png', 'tenants/mariam-1/images/staff/c.png', "reports/{$tenant->id}/r.csv"]);
        Storage::disk('local')->assertExists(['tenants/mariam-1/images/logo/d.png', "platform-invoice-proofs/{$tenant->id}/p.png"]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'tenant.data_wiped', 'tenant_id' => $tenant->id]);
        $this->assertNoSchemaLeftAside();
        $this->assertOtherIsUntouched();
    }

    public function test_a_failed_wipe_puts_the_data_back(): void
    {
        $this->mock(RoleSynchronizer::class)->shouldReceive('sync')->andThrow(new \RuntimeException('no'));

        $this->console('POST', "/tenants/{$this->mariam->id}/wipe-data", ['confirm_slug' => 'mariam-1'])->assertStatus(500)->assertJsonPath('error.code', 'TENANT_REMOVAL_FAILED');
        $this->assertSame('active', $this->mariam->fresh()->status);
        $this->login($this->mariam, 'student@example.com')->assertOk();
        Storage::disk('local')->assertExists('tenants/mariam-1/materials/a.pdf');
        $this->assertNoSchemaLeftAside();
    }

    public function test_a_wipe_cut_off_half_way_continues_from_the_real_data(): void
    {
        // The process died after the live schema was set aside and an empty one was made.
        $databases = app(TenantDatabaseManager::class);
        $databases->renameSchema($databases->getSchemaName($this->mariam), '_aside_'.str_replace('-', '', $this->mariam->id));
        $databases->migrateTenant($this->mariam);

        $this->console('POST', "/tenants/{$this->mariam->id}/wipe-data", ['confirm_slug' => 'mariam-1'])->assertOk();
        $this->login($this->mariam)->assertOk();
        $this->assertNoSchemaLeftAside();
    }

    public function test_deleting_removes_everything_and_the_code_opens_nothing_old(): void
    {
        $id = $this->mariam->id;
        $schema = app(TenantDatabaseManager::class)->getSchemaName($this->mariam);
        $this->console('DELETE', "/tenants/{$id}", ['confirm_slug' => 'mariam-1'])->assertOk()->assertJsonPath('data.files_deleted', true);

        $this->assertDatabaseMissing('tenants', ['id' => $id]);
        foreach (['tenant_domains', 'tenant_databases', 'tenant_features', 'support_access_logs', 'tenant_plans', 'public_directory_entries'] as $table) {
            $this->assertSame(0, DB::table($table)->where('tenant_id', $id)->count(), $table);
        }
        $this->assertSame(0, AccessPolicy::where('scope_key', $id)->count());
        $this->assertFalse(app(TenantDatabaseManager::class)->schemaExists($schema));
        $this->assertSame([], Storage::disk('local')->allFiles('tenants/mariam-1'));
        $this->login($this->mariam)->assertNotFound()->assertJsonPath('error.code', 'TENANT_NOT_FOUND');
        $log = AuditLog::where('action', 'tenant.deleted')->firstOrFail();
        $this->assertSame([$id, 'mariam-1'], [$log->tenant_id, $log->payload['slug']]);
        $this->assertCount(1, $this->console('GET', '/tenants')->json('data.tenants'));
        $this->console('GET', '/platform/audit-logs')->assertOk();
        $this->assertOtherIsUntouched();

        // The same code again is a new, empty account.
        $this->console('POST', '/tenants', ['name' => 'مريم', 'slug' => 'mariam-1', 'type' => 'organization',
            'owner' => ['name' => 'مريم', 'email' => 'new@example.com', 'password' => 'Secret-789']])->assertCreated();
        $again = Tenant::where('slug', 'mariam-1')->firstOrFail();
        $this->login($again, 'new@example.com', 'Secret-789')->assertOk();
        $this->login($again, 'student@example.com')->assertUnauthorized();
    }

    public function test_the_code_must_be_typed_exactly(): void
    {
        foreach ([[], ['confirm_slug' => ''], ['confirm_slug' => 'other-1']] as $body) {
            $this->console('DELETE', "/tenants/{$this->mariam->id}", $body)->assertUnprocessable();
            $this->console('POST', "/tenants/{$this->mariam->id}/wipe-data", $body)->assertUnprocessable();
        }
        $this->login($this->mariam, 'student@example.com')->assertOk();
    }

    public function test_who_may_not_delete(): void
    {
        $id = $this->mariam->id;
        $body = ['confirm_slug' => 'mariam-1'];
        foreach (['platform_operations', 'platform_support', 'platform_finance'] as $role) {
            $token = $this->platformToken($role);
            $this->console('DELETE', "/tenants/{$id}", $body, $token)->assertForbidden()->assertJsonPath('error.code', 'PLATFORM_FORBIDDEN');
            $this->console('POST', "/tenants/{$id}/wipe-data", $body, $token)->assertForbidden()->assertJsonPath('error.code', 'PLATFORM_FORBIDDEN');
        }
        $this->console('GET', "/tenants/{$id}/overview", [], $token)->assertForbidden();

        // The password was not typed again.
        $unconfirmed = $this->platformToken('super_admin', confirmed: false);
        $this->console('DELETE', "/tenants/{$id}", $body, $unconfirmed)->assertForbidden()->assertJsonPath('error.code', 'CONFIRMATION_REQUIRED');

        // The academy's own owner has no way in.
        $owner = $this->login($this->mariam)->json('data.token');
        $this->console('DELETE', "/tenants/{$id}", $body, $owner)->assertUnauthorized();
        $this->assertDatabaseHas('tenants', ['id' => $id, 'status' => 'active']);
    }

    public function test_an_old_schema_with_the_same_code_is_never_given_to_a_new_owner(): void
    {
        DB::connection('tenant')->statement('create schema tenant_ghost');
        DB::connection('tenant')->statement('create table tenant_ghost.keep (id int)');

        $this->console('POST', '/tenants', ['name' => 'جديد', 'slug' => 'ghost', 'type' => 'organization',
            'owner' => ['name' => 'مالك', 'email' => 'a@example.com', 'password' => 'Secret-123']])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['slug']]]);
        $this->assertTrue(app(TenantDatabaseManager::class)->schemaExists('tenant_ghost'));
    }

    public function test_ending_a_support_session_closes_it_and_a_code_opens_one_academy_only(): void
    {
        $exchange = function (Tenant $tenant, string $code) {
            $this->flushHeaders();

            return $this->withHeaders(['X-Tenant-Slug' => $tenant->slug])->postJson('/api/v1/auth/support/exchange', ['code' => $code]);
        };
        $issued = $this->console('POST', "/tenants/{$this->mariam->id}/support-access", ['reason' => 'مراجعة مشكلة'])->assertOk()->json('data');

        $exchange($this->other, $issued['support_code'])->assertUnauthorized()->assertJsonPath('error.code', 'SUPPORT_CODE_TENANT_MISMATCH');
        $token = $exchange($this->mariam, $issued['support_code'])->assertOk()->json('data.token');
        $this->me($this->mariam, $token)->assertOk();

        $this->console('POST', "/platform/support-sessions/{$issued['audit_log_id']}/end")->assertOk();
        $this->me($this->mariam, $token)->assertUnauthorized();

        DB::table('support_access_logs')->where('id', $issued['audit_log_id'])->update(['status' => 'active', 'expires_at' => now()->subMinute()]);
        $this->assertSame('expired', $this->console('GET', '/platform/support-sessions')->json('data.support_sessions.0.status'));
    }

    private function assertNoSchemaLeftAside(): void
    {
        $this->assertSame(0, (int) DB::connection('tenant')->selectOne("select count(*) c from pg_namespace where nspname like '\\_aside\\_%' or nspname like '\\_done\\_%'")->c);
    }

    public function test_the_platform_controls_the_contact_shown_on_an_accounts_public_page(): void
    {
        $landing = app(TenantLandingService::class);

        // OD-74: the email typed for a new account is the one on its public page.
        $this->assertSame('owner@example.com', $landing->resolvePublic($this->mariam)['content']['contact']['email']);

        $url = "/api/v1/tenants/{$this->mariam->id}";
        $headers = ['Authorization' => "Bearer {$this->token}"];
        $this->putJson($url, ['contact' => ['phone' => '0100']], $headers)->assertStatus(422);
        $this->putJson($url, ['contact' => ['phone' => '+201001234567', 'phone_published' => true,
            'whatsapp' => '+201007654321', 'whatsapp_published' => false]], $headers)->assertOk();

        $public = $landing->resolvePublic($this->mariam->fresh())['content']['contact'];
        $this->assertSame('+201001234567', $public['phone']);
        $this->assertArrayNotHasKey('whatsapp', $public);
        $this->assertSame('+201001234567', $this->mariam->fresh()->contact_phone);
        $this->getJson("{$url}/overview", $headers)->assertOk()->assertJsonPath('data.contact.whatsapp', '+201007654321');
        $this->assertSame('owner@example.com', $landing->resolvePublic($this->other)['content']['contact']['email']);
    }
}
