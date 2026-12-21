<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Credentials\Services\CredentialLifecycleService;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Audit 2026-12-12: issuing, replacing and revoking a student's card must check the student is within
 * the staff member's scope, not only that the permission exists. Uses the real catalog roles.
 */
class CredentialScopeTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'credscope-academy';

    protected array $owner;

    protected array $assistant;

    protected Student $assignedStudent;

    protected Student $otherStudent;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $tenant = Tenant::create(['name' => self::SLUG, 'slug' => self::SLUG, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'credscope_test_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => self::SLUG.'.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        $this->owner = $this->staff('owner@credscope.test', 'owner');
        $this->assistant = $this->staff('assistant@credscope.test', 'assistant');
        $this->assignedStudent = $this->student('assigned@credscope.test');
        $this->otherStudent = $this->student('other@credscope.test');

        // The system assistant role no longer issues access codes (OD-52); an academy may still give it through a custom role.
        $issuer = Role::create(['name' => 'code_issuer', 'label' => 'مسؤول الأكواد', 'is_system' => false]);
        foreach (['credentials.view', 'credentials.create', 'credentials.issue', 'credentials.manage_devices', 'devices.replace'] as $name) {
            $issuer->permissions()->attach(Permission::where('name', $name)->firstOrFail()->id, ['scope' => 'assigned']);
        }
        $this->assistant['user']->roles()->attach($issuer->id);

        StaffAssignment::create([
            'staff_id' => $this->assistant['staff']->id,
            'assignable_type' => 'student',
            'assignable_id' => $this->assignedStudent->id,
            'role_context' => 'assistant',
        ]);
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_assistant_issues_cards_only_for_assigned_students(): void
    {
        $this->as($this->assistant)
            ->postJson('/api/v1/credentials', ['student_id' => $this->otherStudent->id])
            ->assertForbidden();

        $this->as($this->assistant)
            ->postJson('/api/v1/credentials', ['student_id' => $this->assignedStudent->id])
            ->assertCreated();
    }

    public function test_assistant_cannot_replace_the_device_of_an_unassigned_students_card(): void
    {
        $service = app(CredentialLifecycleService::class);
        $other = $service->issueCredential($this->otherStudent, $this->owner['user'], null)['credential'];
        $mine = $service->issueCredential($this->assignedStudent, $this->owner['user'], null)['credential'];

        $this->as($this->assistant)
            ->postJson("/api/v1/credentials/{$other->id}/replace-device", ['reason' => 'lost phone'])
            ->assertForbidden();

        $this->as($this->assistant)
            ->postJson("/api/v1/credentials/{$mine->id}/replace-device", ['reason' => 'lost phone'])
            ->assertOk();
    }

    public function test_owner_still_revokes_any_card(): void
    {
        $credential = app(CredentialLifecycleService::class)->issueCredential($this->otherStudent, $this->owner['user'], null)['credential'];

        $this->as($this->owner)
            ->postJson("/api/v1/credentials/{$credential->id}/revoke", ['reason' => 'graduated'])
            ->assertOk();
    }

    private function student(string $email): Student
    {
        $u = $this->user($email, 'student', 'student');

        return Student::create(['user_id' => $u['user']->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);
    }

    private function user(string $email, string $type, string $role): array
    {
        $user = TenantUser::create(['name' => $email, 'email' => $email, 'password' => Hash::make('secret123'), 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return ['user' => $user, 'token' => TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function staff(string $email, string $role): array
    {
        $u = $this->user($email, 'staff', $role);
        $u['staff'] = Staff::create(['user_id' => $u['user']->id, 'staff_type' => $role === 'owner' ? 'admin' : $role, 'status' => 'active']);

        return $u;
    }

    private function as(array $actor)
    {
        return $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.$actor['token']]);
    }
}
