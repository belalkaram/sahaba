<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Support\Phone\InternationalPhone;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * SEG-3 (ADR-012 §3): adult learner sign-up for content creators.
 */
class LearnerSignupTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = $this->makeTenant('content_creator', true);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function makeTenant(string $type, bool $accepts): Tenant
    {
        $tenant = Tenant::create([
            'name' => 'قناة '.$type,
            'slug' => 'seg3-'.uniqid(),
            'type' => $type,
            'status' => 'active',
            'accepts_registrations' => $accepts,
            'seat_quota' => 50,
        ]);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$tenant->slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        $db->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync(config("tenant_profiles.types.{$type}.roles"), $type);

        return $tenant;
    }

    private function payload(array $override = []): array
    {
        return array_merge([
            'name' => 'Laila Hassan',
            'email' => 'Laila@Example.com',
            'phone' => '+20 100 123 4567',
            'country' => 'eg',
            'password' => 'Secret1234',
            'password_confirmation' => 'Secret1234',
            'device_id' => 'device-signup',
        ], $override);
    }

    private function signup(array $override = [], ?Tenant $tenant = null)
    {
        return $this->withHeaders(['X-Tenant-Slug' => ($tenant ?? $this->tenant)->slug])
            ->postJson('/api/v1/public/learners/signup', $this->payload($override));
    }

    public function test_adult_learner_signs_up_without_parent_or_school_profile_and_gets_a_token(): void
    {
        $res = $this->signup();

        $res->assertStatus(201)
            ->assertJsonPath('data.experience', 'student')
            ->assertJsonPath('data.tenant.profile.parent_required', false)
            ->assertJsonPath('data.tenant.profile.learner_profile', 'adult');
        $this->assertNotEmpty($res->json('data.token'));

        $student = Student::with(['user', 'parents'])->firstOrFail();
        $this->assertSame('laila@example.com', $student->user->email);
        $this->assertSame('+201001234567', $student->user->phone);
        $this->assertSame('EG', $student->country);
        $this->assertNull($student->education_stage);
        $this->assertCount(0, $student->parents);
    }

    public function test_signed_up_learner_can_log_in_with_international_phone(): void
    {
        $this->signup()->assertStatus(201);

        $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug])
            ->postJson('/api/v1/auth/login', ['identifier' => '+201001234567', 'password' => 'Secret1234', 'device_id' => 'device-signup'])
            ->assertOk();
    }

    public function test_invalid_phone_country_or_password_is_rejected(): void
    {
        $this->signup(['phone' => '0100'])->assertStatus(422);
        $this->signup(['country' => 'Egypt'])->assertStatus(422);
        $this->signup(['password' => 'short', 'password_confirmation' => 'short'])->assertStatus(422);
        $this->assertSame(0, Student::count());
    }

    public function test_duplicate_email_is_rejected(): void
    {
        $this->signup()->assertStatus(201);
        $this->signup(['phone' => null])->assertStatus(422);
        $this->assertSame(1, Student::count());
    }

    public function test_signup_is_closed_when_the_creator_does_not_accept_registrations(): void
    {
        $this->tenant->update(['accepts_registrations' => false]);

        $this->signup()->assertStatus(403)->assertJsonPath('error.code', 'SIGNUP_NOT_AVAILABLE');
    }

    public function test_school_tenants_do_not_get_adult_signup(): void
    {
        $teacher = $this->makeTenant('individual_teacher', true);

        $this->signup([], $teacher)->assertStatus(403)->assertJsonPath('error.code', 'SIGNUP_NOT_AVAILABLE');
    }

    public function test_phone_normalisation(): void
    {
        $this->assertSame('+966501234567', InternationalPhone::normalize('00966 50 123 4567'));
        $this->assertSame('+971501234567', InternationalPhone::normalize('+٩٧١٥٠١٢٣٤٥٦٧'));
        $this->assertNull(InternationalPhone::normalize('0501234567'));
        $this->assertNull(InternationalPhone::normalize('+0123456789'));
    }
}
