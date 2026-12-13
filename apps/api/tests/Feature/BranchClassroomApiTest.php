<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantFeature;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class BranchClassroomApiTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $tenantConn;

    protected TenantUser $adminUser;

    protected string $adminToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenantConn = 'branch_test_'.uniqid();
        $this->cleanupTenantDb();

        $this->tenant = Tenant::create([
            'name' => 'Branch Academy',
            'slug' => 'branch-academy',
            'type' => 'school',
            'status' => 'active',
        ]);

        TenantDatabase::create([
            'tenant_id' => $this->tenant->id,
            'connection_identifier' => $this->tenantConn,
            'status' => 'ready',
        ]);

        TenantDomain::create([
            'tenant_id' => $this->tenant->id,
            'domain' => 'branch-academy.localhost',
            'active' => true,
        ]);

        // Enable offline module
        TenantFeature::create([
            'tenant_id' => $this->tenant->id,
            'feature_key' => 'offline',
            'enabled' => true,
        ]);

        $dbManager = app(TenantDatabaseManager::class);
        $dbManager->migrateTenant($this->tenant);
        $dbManager->configureConnection($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);

        app(RoleSynchronizer::class)->sync();

        $this->adminUser = TenantUser::create([
            'name' => 'Branch Admin',
            'email' => 'admin@branch-academy.test',
            'password' => Hash::make('password123'),
            'type' => 'staff',
            'status' => 'active',
        ]);
        $ownerRole = Role::where('name', 'owner')->firstOrFail();
        $this->adminUser->roles()->attach($ownerRole->id);

        $tokenResult = TenantToken::createTokenFor($this->adminUser);
        $this->adminToken = $tokenResult['plainTextToken'];
    }

    protected function tearDown(): void
    {
        $this->cleanupTenantDb();
        parent::tearDown();
    }

    protected function cleanupTenantDb(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
    }

    public function test_branch_crud_operations(): void
    {
        // 1. Create branch
        $createRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->postJson('/api/v1/branches', [
            'name' => 'Riyadh Main Branch',
            'code' => 'RUH-01',
        ]);
        $createRes->assertCreated();
        $branchId = $createRes->json('data.branch.id');

        // 2. Read branch
        $getRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/v1/branches/{$branchId}");
        $getRes->assertOk();
        $this->assertEquals('Riyadh Main Branch', $getRes->json('data.branch.name'));

        // 3. Update branch
        $updateRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->putJson("/api/v1/branches/{$branchId}", [
            'name' => 'Riyadh Central Branch',
        ]);
        $updateRes->assertOk();
        $this->assertEquals('Riyadh Central Branch', $updateRes->json('data.branch.name'));

        // 4. Delete branch
        $deleteRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->deleteJson("/api/v1/branches/{$branchId}");
        $deleteRes->assertOk();
        $this->assertEquals(0, Branch::count());
    }

    public function test_classroom_crud_in_branch(): void
    {
        $branch = Branch::create(['name' => 'Jeddah Branch', 'code' => 'JED']);

        // 1. Create classroom in branch
        $createRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->postJson("/api/v1/branches/{$branch->id}/classrooms", [
            'name' => 'Lab A1',
            'capacity' => 25,
        ]);
        $createRes->assertCreated();
        $classroomId = $createRes->json('data.classroom.id');
        $this->assertEquals($branch->id, $createRes->json('data.classroom.branch_id'));

        // 2. List classrooms in branch
        $listRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/v1/branches/{$branch->id}/classrooms");
        $listRes->assertOk();
        $this->assertCount(1, $listRes->json('data.classrooms'));

        // 3. Update classroom
        $updateRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->putJson("/api/v1/classrooms/{$classroomId}", [
            'capacity' => 30,
        ]);
        $updateRes->assertOk();
        $this->assertEquals(30, $updateRes->json('data.classroom.capacity'));

        // 4. Delete classroom
        $deleteRes = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->deleteJson("/api/v1/classrooms/{$classroomId}");
        $deleteRes->assertOk();
        $this->assertEquals(0, Classroom::count());
    }

    public function test_cannot_delete_branch_with_classrooms(): void
    {
        $branch = Branch::create(['name' => 'Dammam Branch', 'code' => 'DMM']);
        Classroom::create(['branch_id' => $branch->id, 'name' => 'Room 101', 'capacity' => 20]);

        $response = $this->withHeaders([
            'X-Tenant' => 'branch-academy',
            'Authorization' => "Bearer {$this->adminToken}",
        ])->deleteJson("/api/v1/branches/{$branch->id}");

        $response->assertStatus(422);
        $this->assertEquals('BRANCH_NOT_EMPTY', $response->json('error.code'));
        $this->assertEquals(1, Branch::count());
    }

    public function test_branch_manager_reaches_only_their_own_branch(): void
    {
        $own = Branch::create(['name' => 'Own Branch', 'code' => 'OWN']);
        $other = Branch::create(['name' => 'Other Branch', 'code' => 'OTH']);
        $ownRoom = Classroom::create(['branch_id' => $own->id, 'name' => 'Own Room', 'capacity' => 20]);
        $otherRoom = Classroom::create(['branch_id' => $other->id, 'name' => 'Other Room', 'capacity' => 20]);

        $manager = TenantUser::create(['name' => 'Branch Manager', 'email' => 'bm@branch-academy.test', 'password' => Hash::make('password123'), 'type' => 'staff', 'status' => 'active']);
        $manager->roles()->attach(Role::where('name', 'branch_manager')->firstOrFail()->id);
        $staff = Staff::create(['user_id' => $manager->id, 'staff_type' => 'branch_manager', 'status' => 'active']);
        $staff->branches()->attach($own->id, ['id' => (string) Str::uuid()]);
        $headers = ['X-Tenant' => 'branch-academy', 'Authorization' => 'Bearer '.TenantToken::createTokenFor($manager)['plainTextToken']];

        $ids = collect($this->withHeaders($headers)->getJson('/api/v1/branches')->assertOk()->json('data.branches'))->pluck('id');
        $this->assertSame([$own->id], $ids->all());
        $this->withHeaders($headers)->getJson("/api/v1/branches/{$own->id}")->assertOk();
        $this->withHeaders($headers)->getJson("/api/v1/branches/{$other->id}")->assertForbidden();
        $this->withHeaders($headers)->getJson("/api/v1/branches/{$other->id}/classrooms")->assertForbidden();
        $this->withHeaders($headers)->postJson("/api/v1/branches/{$other->id}/classrooms", ['name' => 'X'])->assertForbidden();
        $this->withHeaders($headers)->postJson("/api/v1/branches/{$own->id}/classrooms", ['name' => 'New Room'])->assertCreated();

        $roomIds = collect($this->withHeaders($headers)->getJson('/api/v1/classrooms')->assertOk()->json('data.classrooms'))->pluck('id');
        $this->assertTrue($roomIds->contains($ownRoom->id));
        $this->assertFalse($roomIds->contains($otherRoom->id));
        $this->withHeaders($headers)->getJson("/api/v1/classrooms/{$otherRoom->id}")->assertForbidden();
        $this->withHeaders($headers)->putJson("/api/v1/classrooms/{$otherRoom->id}", ['capacity' => 5])->assertForbidden();
        $this->withHeaders($headers)->putJson("/api/v1/classrooms/{$ownRoom->id}", ['branch_id' => $other->id])->assertForbidden();
        $this->withHeaders($headers)->deleteJson("/api/v1/classrooms/{$otherRoom->id}")->assertForbidden();
        $this->assertSame(20, $otherRoom->fresh()->capacity);
        $this->assertSame($own->id, $ownRoom->fresh()->branch_id);
    }
}
