<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\LearnerDevice;
use App\Models\Role;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * SEG-4 (ADR-012 §4): the creator chooses how many devices a learner may use.
 */
class LearnerDeviceLimitTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $ownerToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = $this->makeTenant('content_creator');
        $owner = TenantUser::create(['name' => 'Owner', 'email' => 'owner@seg4.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function makeTenant(string $type): Tenant
    {
        $tenant = Tenant::create([
            'name' => 'seg4', 'slug' => 'seg4-'.uniqid(), 'type' => $type, 'status' => 'active',
            'accepts_registrations' => true, 'seat_quota' => 20,
        ]);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$tenant->slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        $db->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync(config("tenant_profiles.types.{$type}.roles"), $type);

        return $tenant;
    }

    private function owner(): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$this->ownerToken, 'X-Tenant-Slug' => $this->tenant->slug]);
    }

    private function signup(): string
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug])->postJson('/api/v1/public/learners/signup', [
            'name' => 'Omar', 'email' => 'omar@seg4.test', 'country' => 'AE',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234', 'device_id' => 'dev-1',
        ])->assertStatus(201)->json('data.user.id') ?? Student::first()->user_id;
    }

    private function login(?string $device)
    {
        $body = ['identifier' => 'omar@seg4.test', 'password' => 'Secret1234'];
        if ($device !== null) {
            $body['device_id'] = $device;
        }

        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug])->postJson('/api/v1/auth/login', $body);
    }

    public function test_default_limit_is_two_devices_and_a_third_is_refused(): void
    {
        $this->signup();

        $this->login('dev-1')->assertOk();
        $this->login('dev-2')->assertOk();
        $this->login('dev-3')->assertStatus(403)->assertJsonPath('error.code', 'DEVICE_LIMIT_REACHED');
        $this->login('dev-1')->assertOk(); // a known device still works
        $this->assertSame(2, LearnerDevice::count());
    }

    public function test_device_id_is_required_for_creator_learners(): void
    {
        $this->signup();
        $this->login(null)->assertStatus(422)->assertJsonPath('error.code', 'DEVICE_ID_REQUIRED');
    }

    public function test_owner_sets_the_limit_within_one_to_five(): void
    {
        $this->owner()->getJson('/api/v1/tenant/learner-access')->assertOk()->assertJsonPath('data.device_limit', 2);
        $this->owner()->putJson('/api/v1/tenant/learner-access', ['device_limit' => 6])->assertStatus(422);
        $this->owner()->putJson('/api/v1/tenant/learner-access', ['device_limit' => 1])->assertOk()->assertJsonPath('data.device_limit', 1);

        $this->signup();
        $this->login('dev-2')->assertStatus(403)->assertJsonPath('error.details.limit', 1);
    }

    public function test_owner_turns_exams_and_assignments_on_and_off(): void
    {
        $this->owner()->putJson('/api/v1/tenant/learner-access', ['assessments_enabled' => false])
            ->assertOk()
            ->assertJsonPath('data.assessments_enabled', false)
            ->assertJsonPath('data.device_limit', 2);
        $this->assertFalse($this->tenant->fresh()->hasFeature('assessment'));

        $this->owner()->putJson('/api/v1/tenant/learner-access', ['assessments_enabled' => true])
            ->assertOk()
            ->assertJsonPath('data.assessments_enabled', true);
        $this->assertTrue($this->tenant->fresh()->hasFeature('assessment'));
    }

    public function test_owner_lists_and_resets_a_learners_devices(): void
    {
        $this->signup();
        $this->login('dev-2')->assertOk();
        $studentId = Student::first()->id;

        $this->owner()->getJson("/api/v1/students/{$studentId}/devices")->assertOk()->assertJsonCount(2, 'data.devices');
        $this->owner()->deleteJson("/api/v1/students/{$studentId}/devices")->assertOk()->assertJsonPath('data.removed', 2);

        $this->login('dev-3')->assertOk();
        $this->login('dev-4')->assertOk();
    }

    public function test_learner_cannot_read_or_reset_devices(): void
    {
        $this->signup();
        $token = $this->login('dev-1')->json('data.token');
        $studentId = Student::first()->id;

        $this->withHeaders(['Authorization' => 'Bearer '.$token, 'X-Tenant-Slug' => $this->tenant->slug])
            ->deleteJson("/api/v1/students/{$studentId}/devices")->assertStatus(403);
        $this->withHeaders(['Authorization' => 'Bearer '.$token, 'X-Tenant-Slug' => $this->tenant->slug])
            ->putJson('/api/v1/tenant/learner-access', ['device_limit' => 5])->assertStatus(403);
    }

    public function test_school_tenants_are_not_affected(): void
    {
        $this->tenant = $this->makeTenant('individual_teacher');
        $owner = TenantUser::create(['name' => 'T', 'email' => 't@seg4.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];

        $this->owner()->getJson('/api/v1/tenant/learner-access')->assertStatus(422)->assertJsonPath('error.code', 'NOT_APPLICABLE');
        $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug])
            ->postJson('/api/v1/auth/login', ['identifier' => 't@seg4.test', 'password' => 'Secret1234'])
            ->assertOk();
    }
}
