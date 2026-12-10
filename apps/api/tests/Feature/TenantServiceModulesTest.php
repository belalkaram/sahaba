<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Grade;
use App\Models\ParentProfile;
use App\Models\Role;
use App\Models\Student;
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

/**
 * F1 — G-1, G-7, G-9 (docs/system-map/05-fix-plan.md).
 *
 * A service (online / offline) is a bundle of *real* modules, every academy keeps the core modules,
 * grades are readable without the online-assessment module, and the `parents` module closes the
 * parent portal.
 */
class TenantServiceModulesTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_every_service_module_is_a_real_module(): void
    {
        $real = array_keys(config('authorization.modules'));

        foreach (config('tenant_profiles.services') as $service => $def) {
            foreach ($def['modules'] as $module) {
                $this->assertContains($module, $real, "tenant_profiles.services.{$service} names unknown module [{$module}]");
            }
        }

        $this->assertContains('assessment', config('tenant_profiles.services.online.modules'));
        $this->assertContains('parents', config('tenant_profiles.services.core.modules'));
        $this->assertContains('credentials', config('tenant_profiles.services.core.modules'));
    }

    public function test_online_academy_registered_from_the_landing_can_use_exams(): void
    {
        $slug = 'svc-'.Str::lower(Str::random(6));
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Online Only Teacher',
            'slug' => $slug,
            'type' => 'individual_teacher',
            'services' => ['online'],
            'admin_name' => 'Teacher Sara',
            'admin_email' => "sara@{$slug}.test",
            'password' => 'TeacherPass123',
        ])->assertCreated();

        $tenant = Tenant::where('slug', $slug)->firstOrFail();
        $this->assertTrue($tenant->hasFeature('assessment'), 'online service must enable assessment');
        $this->assertTrue($tenant->hasFeature('credentials'));
        $this->assertTrue($tenant->hasFeature('parents'));
        $this->assertFalse($tenant->hasFeature('offline'));
        $this->assertSame(['online'], $tenant->fresh()->services());

        $token = $this->withHeaders(['X-Tenant' => $slug])->postJson('/api/v1/auth/login', [
            'identifier' => "sara@{$slug}.test",
            'password' => 'TeacherPass123',
        ])->assertOk()->json('data.token');

        $me = $this->withHeaders(['X-Tenant' => $slug, 'Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/auth/me')->assertOk();
        $this->assertContains('assessment', $me->json('data.tenant.modules'));

        $this->withHeaders(['X-Tenant' => $slug, 'Authorization' => "Bearer {$token}"])
            ->getJson('/api/v1/assessments/exams-overview')
            ->assertOk();
    }

    public function test_services_follow_the_real_modules_not_legacy_rows(): void
    {
        $tenant = $this->makeTenant('legacy-svc');
        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'online', 'enabled' => false]);
        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'courses', 'enabled' => true]);
        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'offline', 'enabled' => true]);

        $this->assertSame(['offline'], $tenant->fresh()->services());
    }

    public function test_repair_migration_fixes_only_tenants_created_through_the_broken_path(): void
    {
        $broken = Tenant::create(['name' => 'Broken', 'slug' => 'broken-svc', 'type' => 'organization', 'status' => 'active']);
        foreach (['assessments' => true, 'courses' => true, 'assessment' => false, 'parents' => false, 'credentials' => false] as $key => $on) {
            TenantFeature::create(['tenant_id' => $broken->id, 'feature_key' => $key, 'enabled' => $on]);
        }
        // Switched off on purpose from the console: no legacy rows, must stay as is.
        $manual = Tenant::create(['name' => 'Manual', 'slug' => 'manual-svc', 'type' => 'organization', 'status' => 'active']);
        TenantFeature::create(['tenant_id' => $manual->id, 'feature_key' => 'assessment', 'enabled' => false]);

        $migration = require database_path('migrations/2026_12_02_000001_repair_tenant_service_modules.php');
        $migration->up();

        $features = fn (Tenant $t) => TenantFeature::where('tenant_id', $t->id)->pluck('enabled', 'feature_key')->map(fn ($v) => (bool) $v)->all();

        $this->assertSame(true, $features($broken)['assessment']);
        $this->assertSame(true, $features($broken)['parents']);
        $this->assertSame(true, $features($broken)['credentials']);
        $this->assertArrayNotHasKey('courses', $features($broken));
        $this->assertArrayNotHasKey('assessments', $features($broken));
        $this->assertSame(['assessment' => false], $features($manual));
    }

    public function test_offline_only_academy_student_reads_paper_quiz_grades(): void
    {
        $tenant = $this->makeTenant('offline-grades');
        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'assessment', 'enabled' => false]);

        $user = $this->makeUser('student@offline-grades.test', 'student');
        $student = Student::create(['user_id' => $user->id, 'student_code' => 'STU-OFF-1', 'status' => 'active']);
        Grade::create([
            'student_id' => $student->id,
            'gradable_type' => 'offline_assessment',
            'gradable_id' => (string) Str::uuid(),
            'score' => 8, 'max_score' => 10, 'percentage' => 80,
            'is_published' => true, 'graded_at' => now(),
        ]);

        $this->withHeaders($this->auth('offline-grades', $user))
            ->getJson("/api/v1/students/{$student->id}/grades")
            ->assertOk()
            ->assertJsonCount(1, 'data.grades');
    }

    public function test_closed_parent_portal_refuses_login_and_existing_tokens(): void
    {
        $tenant = $this->makeTenant('parents-off');
        $parent = $this->makeUser('parent@parents-off.test', 'parent');
        ParentProfile::create(['user_id' => $parent->id, 'status' => 'active']);
        $headers = $this->auth('parents-off', $parent);

        $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertOk();

        TenantFeature::create(['tenant_id' => $tenant->id, 'feature_key' => 'parents', 'enabled' => false]);
        $tenant->unsetRelation('features');
        app(TenantContext::class)->setTenant($tenant->fresh());

        $this->withHeaders($headers)->getJson('/api/v1/auth/me')
            ->assertForbidden()->assertJsonPath('error.code', 'MODULE_DISABLED');

        $this->withHeaders(['X-Tenant' => 'parents-off'])->postJson('/api/v1/auth/login', [
            'identifier' => 'parent@parents-off.test',
            'password' => 'password123',
        ])->assertForbidden()->assertJsonPath('error.code', 'MODULE_DISABLED');

        // Staff are not affected.
        $staff = $this->makeUser('owner@parents-off.test', 'owner');
        $this->withHeaders($this->auth('parents-off', $staff))->getJson('/api/v1/auth/me')->assertOk();
    }

    private function makeTenant(string $slug): Tenant
    {
        $tenant = Tenant::create(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'svc_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => "{$slug}.localhost", 'active' => true]);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        $db->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        return $tenant;
    }

    private function makeUser(string $email, string $role): TenantUser
    {
        $user = TenantUser::create([
            'name' => $email, 'email' => $email, 'password' => Hash::make('password123'),
            'type' => $role === 'owner' ? 'staff' : $role, 'status' => 'active',
        ]);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return $user;
    }

    /** @return array<string, string> */
    private function auth(string $slug, TenantUser $user): array
    {
        return ['X-Tenant' => $slug, 'Authorization' => 'Bearer '.TenantToken::createTokenFor($user)['plainTextToken']];
    }
}
