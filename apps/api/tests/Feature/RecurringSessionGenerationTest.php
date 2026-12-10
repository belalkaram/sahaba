<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\ClassSession;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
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
 * SEG-10 (P5 / OD-30): recurring weekly schedule creation, conflict refusal between
 * recurring rules, and idempotent session generation.
 */
class RecurringSessionGenerationTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected string $adminToken;

    protected Classroom $hall;

    protected SchoolClass $classA;

    protected SchoolClass $classB;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = Tenant::create([
            'name' => 'p5-rec',
            'slug' => 'p5rec-'.uniqid(),
            'type' => 'individual_teacher',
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
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.individual_teacher.roles'), 'individual_teacher');

        $owner = TenantUser::create(['name' => 'Owner', 'email' => 'owner@p5rec.test', 'password' => 'Secret1234', 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->value('id'));
        $staff = Staff::create(['user_id' => $owner->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->adminToken = TenantToken::createTokenFor($owner)['plainTextToken'];

        $place = Branch::create(['name' => 'سنتر النخبة', 'ownership' => 'external_center', 'status' => 'active']);
        $this->hall = Classroom::create(['branch_id' => $place->id, 'name' => 'قاعة أ', 'capacity' => 25, 'status' => 'active']);
        $this->classA = SchoolClass::create(['name' => 'مجموعة السبت', 'teacher_staff_id' => $staff->id, 'branch_id' => $place->id, 'status' => 'active']);
        $this->classB = SchoolClass::create(['name' => 'مجموعة ثانية', 'teacher_staff_id' => $staff->id, 'branch_id' => $place->id, 'status' => 'active']);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function owner(): self
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => 'Bearer '.$this->adminToken]);
    }

    public function test_recurring_schedule_generates_sessions_idempotently(): void
    {
        // 2026-12-12 is a Saturday (day_of_week = 6)
        $create = $this->owner()->postJson("/api/v1/classes/{$this->classA->id}/schedules", [
            'classroom_id' => $this->hall->id,
            'day_of_week' => 6,
            'start_time' => '17:00',
            'end_time' => '18:30',
            'effective_from' => '2026-12-12',
            'effective_until' => '2027-01-02',
            'title' => 'حصة السبت الأسبوعية',
            'generate_weeks' => 4,
        ])->assertStatus(201);

        $scheduleId = $create->json('data.schedule.id');
        // Saturdays in [2026-12-12 .. 2027-01-02]: Dec 12, Dec 19, Dec 26, Jan 2 = 4 sessions
        $this->assertSame(4, $create->json('data.generated_count'));
        $this->assertSame(4, ClassSession::where('schedule_id', $scheduleId)->count());

        // Re-running generate for the same window creates 0 duplicates and reports 4 skipped_existing
        $regen = $this->owner()->postJson("/api/v1/schedules/{$scheduleId}/generate", [
            'from' => '2026-12-12',
            'until' => '2027-01-02',
        ])->assertOk();

        $this->assertSame(0, $regen->json('data.created_count'));
        $this->assertSame(4, $regen->json('data.skipped_existing'));
        $this->assertSame(4, ClassSession::where('schedule_id', $scheduleId)->count());

        // Weekly endpoint returns the generated session for the week of 2026-12-12
        $weekly = $this->owner()->getJson('/api/v1/schedule/weekly?week_start=2026-12-12')->assertOk();
        $this->assertCount(1, $weekly->json('data.sessions'));
    }

    public function test_conflicting_recurring_schedule_is_refused(): void
    {
        $this->owner()->postJson("/api/v1/classes/{$this->classA->id}/schedules", [
            'classroom_id' => $this->hall->id,
            'day_of_week' => 1,
            'start_time' => '18:00',
            'end_time' => '19:30',
            'effective_from' => '2026-12-14',
        ])->assertStatus(201);

        $this->owner()->postJson("/api/v1/classes/{$this->classB->id}/schedules", [
            'classroom_id' => $this->hall->id,
            'day_of_week' => 1,
            'start_time' => '19:00',
            'end_time' => '20:30',
            'effective_from' => '2026-12-14',
        ])->assertStatus(409)
            ->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');
    }
}
