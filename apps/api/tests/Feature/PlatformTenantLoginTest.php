<?php

namespace Tests\Feature;

use App\Models\OrganizationApplication;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** An account made in the super admin console must open from the ordinary sign-in page, for every account type. */
class PlatformTenantLoginTest extends TestCase
{
    use RefreshDatabase;

    private const TOKEN = 'test-platform-admin-token-for-tests';

    protected function setUp(): void
    {
        parent::setUp();
        config(['platform.admin_token' => self::TOKEN]);
    }

    private function provision(array $data = [], array $owner = []): TestResponse
    {
        $this->flushHeaders();

        return $this->withHeaders(['Authorization' => 'Bearer '.self::TOKEN])->postJson('/api/v1/tenants', $data + [
            'name' => 'مريم',
            'slug' => 'login-'.Str::lower(Str::random(6)),
            'type' => 'organization',
            'organization_kind' => 'center',
            'owner' => $owner + ['name' => 'مريم أحمد', 'email' => 'mariam@example.com', 'password' => 'Secret-123'],
        ]);
    }

    private function login(string $slug, string $identifier, string $password): TestResponse
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $slug])->postJson('/api/v1/auth/login', ['identifier' => $identifier, 'password' => $password]);
    }

    /** @return array<string, array{string, string}> */
    public static function types(): array
    {
        return [
            'organization' => ['organization', 'admin'],
            'independent teacher' => ['individual_teacher', 'admin'],
            'content creator' => ['content_creator', 'admin'],
        ];
    }

    #[DataProvider('types')]
    public function test_the_owner_signs_in_right_after_the_account_is_made(string $type, string $experience): void
    {
        $slug = $this->provision(['type' => $type])->assertCreated()->json('data.tenant.slug');
        $this->assertDatabaseHas('tenants', ['slug' => $slug, 'status' => 'active', 'type' => $type]);

        $token = $this->login($slug, 'mariam@example.com', 'Secret-123')->assertOk()->json('data.token');

        $this->flushHeaders();
        $this->withHeaders(['X-Tenant-Slug' => $slug, 'Authorization' => 'Bearer '.$token])->getJson('/api/v1/auth/me')
            ->assertOk()->assertJsonPath('data.experience', $experience)->assertJsonPath('data.tenant.slug', $slug);
    }

    public function test_letter_case_and_spaces_in_the_email_do_not_matter(): void
    {
        $slug = $this->provision([], ['email' => 'Mariam.Ahmed@Example.com'])->assertCreated()->json('data.tenant.slug');

        foreach (['mariam.ahmed@example.com', 'Mariam.Ahmed@Example.com', ' MARIAM.AHMED@EXAMPLE.COM '] as $typed) {
            $this->login($slug, $typed, 'Secret-123')->assertOk();
        }
        $this->login($slug, 'mariam.ahmed@example.com', 'wrong-one')->assertUnauthorized();
    }

    public function test_the_password_is_stored_exactly_as_it_was_typed(): void
    {
        $slug = $this->provision([], ['password' => 'Secret-123 '])->assertCreated()->json('data.tenant.slug');

        $this->login($slug, 'mariam@example.com', 'Secret-123 ')->assertOk();
        $this->login($slug, 'mariam@example.com', 'Secret-123')->assertUnauthorized();
    }

    public function test_an_account_code_the_sign_in_page_would_refuse_is_not_accepted(): void
    {
        foreach (['----', '-mariam', 'mariam-', 'مريم', 'ma ri am', 'admin'] as $slug) {
            $this->provision(['slug' => $slug])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['slug']]]);
        }
        $this->assertSame(0, Tenant::count());
    }

    public function test_an_account_code_waiting_in_a_sign_up_request_is_not_given_away(): void
    {
        OrganizationApplication::create(['tracking_hash' => str_repeat('a', 64), 'name' => 'مركز', 'slug' => 'held-code', 'organization_kind' => 'center', 'services' => ['online'],
            'admin_name' => 'أحمد', 'admin_email' => 'a@example.com', 'password_hash' => 'x', 'status' => 'pending']);

        $this->provision(['slug' => 'held-code'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['slug']]]);
    }

    public function test_a_suspended_account_says_so_and_opens_again_after_activation(): void
    {
        $tenant = $this->provision()->assertCreated()->json('data.tenant');
        $console = fn (string $action) => $this->flushHeaders()->withHeaders(['Authorization' => 'Bearer '.self::TOKEN])->postJson("/api/v1/tenants/{$tenant['id']}/{$action}")->assertOk();

        $console('suspend');
        $this->login($tenant['slug'], 'mariam@example.com', 'Secret-123')->assertForbidden()->assertJsonPath('error.code', 'TENANT_INACTIVE');
        $console('activate');
        $this->login($tenant['slug'], 'mariam@example.com', 'Secret-123')->assertOk();
    }
}
