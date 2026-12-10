<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * SEG-10 (P5 / OD-30): places & external centers, hall/teacher/class conflict blocking (409),
 * and classroom capacity warning.
 */
class SchedulingConflictTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $adminToken;

    protected string $teacherAToken;

    protected string $teacherBToken;

    protected Staff $teacherA;

    protected Staff $teacherB;

    protected Branch $center;

    protected Classroom $hall1;

    protected Classroom $hall2;

    protected SchoolClass $classA1;

    protected SchoolClass $classA2;

    protected SchoolClass $classB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = Tenant::create([
            'name' => 'p5-center',
            'slug' => 'p5-'.uniqid(),
            'type' => 'organization',
            'organization_kind' => 'center',
            'services' => ['online', 'offline'],
            'status' => 'active',
        ]);
        TenantDatabase::create([
            'tenant_id' => $this->tenant->id,
            'connection_identifier' => 'tenant_'.$this->tenant->slug,
            'status' => 'ready',
        ]);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.organization.roles'), 'organization');

        $admin = TenantUser::create(['name' => 'Admin', 'email' => 'admin@p5.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $admin->roles()->attach(Role::where('name', 'owner')->value('id'));
        $this->adminToken = TenantToken::createTokenFor($admin)['plainTextToken'];

        $userA = TenantUser::create(['name' => 'Teacher A', 'email' => 'ta@p5.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $userA->roles()->attach(Role::where('name', 'teacher')->value('id'));
        $this->teacherA = Staff::create(['user_id' => $userA->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->teacherAToken = TenantToken::createTokenFor($userA)['plainTextToken'];

        $userB = TenantUser::create(['name' => 'Teacher B', 'email' => 'tb@p5.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $userB->roles()->attach(Role::where('name', 'teacher')->value('id'));
        $this->teacherB = Staff::create(['user_id' => $userB->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->teacherBToken = TenantToken::createTokenFor($userB)['plainTextToken'];

        $this->center = Branch::create([
            'name' => 'سنتر الأمل',
            'ownership' => 'external_center',
            'host_name' => 'مؤسسة الأمل التعليمية',
            'city' => 'الرياض',
            'status' => 'active',
        ]);
        $this->hall1 = Classroom::create(['branch_id' => $this->center->id, 'name' => 'قاعة 1', 'capacity' => 2, 'room_type' => 'lecture', 'status' => 'active']);
        $this->hall2 = Classroom::create(['branch_id' => $this->center->id, 'name' => 'قاعة 2', 'capacity' => 30, 'room_type' => 'lab', 'status' => 'active']);

        $this->classA1 = SchoolClass::create(['name' => 'رياضيات أ', 'teacher_staff_id' => $this->teacherA->id, 'branch_id' => $this->center->id, 'status' => 'active']);
        $this->classA2 = SchoolClass::create(['name' => 'رياضيات ب', 'teacher_staff_id' => $this->teacherA->id, 'branch_id' => $this->center->id, 'status' => 'active']);
        $this->classB = SchoolClass::create(['name' => 'فيزياء أ', 'teacher_staff_id' => $this->teacherB->id, 'branch_id' => $this->center->id, 'status' => 'active']);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function as(string $token): self
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => 'Bearer '.$token]);
    }

    public function test_external_center_fields_are_persisted_on_branch(): void
    {
        $res = $this->as($this->adminToken)->postJson('/api/v1/branches', [
            'name' => 'سنتر النجاح',
            'ownership' => 'external_center',
            'host_name' => 'سنتر النجاح التعليمي',
            'address' => 'شارع العليا',
            'city' => 'الرياض',
            'map_url' => 'https://maps.google.com/?q=24.7136,46.6753',
            'contact_phone' => '+966501112233',
        ])->assertStatus(201);

        $res->assertJsonPath('data.branch.ownership', 'external_center')
            ->assertJsonPath('data.branch.host_name', 'سنتر النجاح التعليمي')
            ->assertJsonPath('data.branch.city', 'الرياض');
    }

    public function test_classroom_double_booking_is_refused_with_409(): void
    {
        $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classA1->id}/sessions", [
            'title' => 'حصة 1',
            'classroom_id' => $this->hall1->id,
            'starts_at' => '2026-12-15T10:00:00Z',
            'ends_at' => '2026-12-15T11:30:00Z',
        ])->assertStatus(201);

        // Different teacher & class, SAME hall, overlapping time → 409 SCHEDULE_CONFLICT
        $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classB->id}/sessions", [
            'title' => 'حصة متعارضة',
            'classroom_id' => $this->hall1->id,
            'starts_at' => '2026-12-15T11:00:00Z',
            'ends_at' => '2026-12-15T12:00:00Z',
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT')
            ->assertJsonPath('error.details.conflicts.0.type', 'classroom_conflict');

        // Immediately after (11:30–12:30) is allowed (no overlap)
        $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classB->id}/sessions", [
            'title' => 'حصة تالية',
            'classroom_id' => $this->hall1->id,
            'starts_at' => '2026-12-15T11:30:00Z',
            'ends_at' => '2026-12-15T12:30:00Z',
        ])->assertStatus(201);
    }

    public function test_teacher_double_booking_across_different_halls_is_refused(): void
    {
        $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classA1->id}/sessions", [
            'title' => 'حصة أ',
            'classroom_id' => $this->hall1->id,
            'starts_at' => '2026-12-16T14:00:00Z',
            'ends_at' => '2026-12-16T15:00:00Z',
        ])->assertStatus(201);

        // Same teacher A, DIFFERENT hall2, overlapping time → 409 teacher_conflict
        $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classA2->id}/sessions", [
            'title' => 'حصة ب',
            'classroom_id' => $this->hall2->id,
            'starts_at' => '2026-12-16T14:30:00Z',
            'ends_at' => '2026-12-16T15:30:00Z',
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT')
            ->assertJsonPath('error.details.conflicts.0.type', 'teacher_conflict');
    }

    public function test_capacity_warning_is_returned_without_blocking(): void
    {
        // hall1 capacity = 2; enroll 3 students into classA1
        for ($i = 1; $i <= 3; $i++) {
            $u = TenantUser::create(['name' => "S{$i}", 'email' => "s{$i}@p5.test", 'password' => 'Secret1234', 'type' => 'student', 'status' => 'active']);
            $st = Student::create(['user_id' => $u->id, 'student_code' => "STD-{$i}", 'status' => 'active']);
            $this->classA1->students()->attach($st->id, ['id' => (string) Str::uuid(), 'status' => 'active']);
        }

        $res = $this->as($this->adminToken)->postJson("/api/v1/classes/{$this->classA1->id}/sessions", [
            'title' => 'حصة مكتظة',
            'classroom_id' => $this->hall1->id,
            'starts_at' => '2026-12-17T09:00:00Z',
            'ends_at' => '2026-12-17T10:00:00Z',
        ])->assertStatus(201);

        $res->assertJsonPath('data.warnings.0.type', 'capacity_warning')
            ->assertJsonPath('data.warnings.0.classroom_capacity', 2)
            ->assertJsonPath('data.warnings.0.enrolled_students', 3);
    }

    public function test_teacher_cannot_create_schedule_for_another_teachers_class(): void
    {
        $this->as($this->teacherAToken)->postJson("/api/v1/classes/{$this->classB->id}/schedules", [
            'classroom_id' => $this->hall2->id,
            'day_of_week' => 1,
            'start_time' => '16:00',
            'end_time' => '17:00',
            'effective_from' => '2026-12-14',
        ])->assertStatus(403);
    }
}
