<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Course;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AbacAuthorizationGateTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected TenantUser $teacher1;

    protected TenantUser $teacher2;

    protected Course $course1;

    protected string $token1;

    protected string $token2;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'slug' => 'test-abac',
            'name' => 'Test ABAC Academy',
            'type' => 'school',
            'status' => 'active',
        ]);

        TenantDatabase::create([
            'tenant_id' => $this->tenant->id,
            'connection_identifier' => 'tenant_'.$this->tenant->slug,
            'status' => 'ready',
        ]);

        TenantDomain::create([
            'tenant_id' => $this->tenant->id,
            'domain' => 'test-abac.localhost',
            'active' => true,
        ]);

        $dbManager = app(TenantDatabaseManager::class);
        $dbManager->migrateTenant($this->tenant);
        $dbManager->configureConnection($this->tenant);

        app(TenantContext::class)->setTenant($this->tenant);
        app(RoleSynchronizer::class)->sync();
        $role = Role::where('name', 'teacher')->firstOrFail();

        $this->teacher1 = TenantUser::create([
            'name' => 'Teacher One',
            'email' => 't1@abac.com',
            'password' => 'secret',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $this->teacher1->roles()->attach($role->id);

        $staff1 = Staff::create([
            'user_id' => $this->teacher1->id,
            'department' => 'Math',
            'status' => 'active',
        ]);

        $this->teacher2 = TenantUser::create([
            'name' => 'Teacher Two',
            'email' => 't2@abac.com',
            'password' => 'secret',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $this->teacher2->roles()->attach($role->id);

        $staff2 = Staff::create([
            'user_id' => $this->teacher2->id,
            'department' => 'Science',
            'status' => 'active',
        ]);

        // Teacher 1 creates a course
        $this->course1 = Course::create([
            'teacher_staff_id' => $staff1->id,
            'title' => 'Math 101',
            'status' => 'published',
        ]);

        $this->token1 = TenantToken::createTokenFor($this->teacher1)['plainTextToken'];
        $this->token2 = TenantToken::createTokenFor($this->teacher2)['plainTextToken'];
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->configureConnection($this->tenant);
        DB::disconnect('tenant_'.$this->tenant->slug);

        parent::tearDown();
    }

    public function test_teacher_can_update_own_course()
    {
        $response = $this->withHeaders([
            'Authorization' => 'Bearer '.$this->token1,
            'X-Tenant' => 'test-abac',
        ])->putJson("/api/v1/courses/{$this->course1->id}", [
            'title' => 'Advanced Math 101',
        ]);

        $response->assertStatus(200);
        $this->assertEquals('Advanced Math 101', $this->course1->fresh()->title);
    }

    public function test_teacher_cannot_update_other_teachers_course()
    {
        // Teacher 2 tries to update Teacher 1's course
        $response = $this->withHeaders([
            'Authorization' => 'Bearer '.$this->token2,
            'X-Tenant' => 'test-abac',
        ])->putJson("/api/v1/courses/{$this->course1->id}", [
            'title' => 'Hacked Math 101',
        ]);

        // Should be forbidden by ABAC Engine (Deny Precedence)
        $response->assertStatus(403);
    }

    public function test_teacher_deletes_own_courses_only()
    {
        $this->as($this->token2)->deleteJson("/api/v1/courses/{$this->course1->id}")->assertForbidden();
        $this->assertNotNull(Course::find($this->course1->id));

        $this->as($this->token1)->deleteJson("/api/v1/courses/{$this->course1->id}")->assertOk();
    }

    /** DAC-1: the widest scope of all the user's roles decides, per permission; holding `teacher` takes nothing away. */
    public function test_teacher_with_a_wider_second_role_gets_that_scope_only_where_the_role_grants_it()
    {
        // center_admin grants courses.update on the whole academy, but not courses.delete.
        $this->teacher2->roles()->attach(Role::where('name', 'center_admin')->firstOrFail()->id);

        $this->as($this->token2)->putJson("/api/v1/courses/{$this->course1->id}", ['title' => 'Edited by admin'])->assertOk();
        $this->assertSame('Edited by admin', $this->course1->fresh()->title);
        $this->as($this->token2)->deleteJson("/api/v1/courses/{$this->course1->id}")->assertForbidden();

        $this->teacher2->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);
        $this->as($this->token2)->deleteJson("/api/v1/courses/{$this->course1->id}")->assertOk();
    }

    public function test_course_of_another_academy_is_not_reachable()
    {
        $other = Tenant::create(['slug' => 'test-abac-b', 'name' => 'Other', 'type' => 'school', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $other->id, 'connection_identifier' => 'tenant_test-abac-b', 'status' => 'ready']);
        app(TenantDatabaseManager::class)->migrateTenant($other);

        $this->withHeaders(['Authorization' => 'Bearer '.$this->token1, 'X-Tenant' => 'test-abac-b'])
            ->putJson("/api/v1/courses/{$this->course1->id}", ['title' => 'Cross'])->assertUnauthorized();
    }

    private function as(string $token): self
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$token, 'X-Tenant' => 'test-abac']);
    }
}
