<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\PackageEntitlement;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Course;
use App\Models\Enrollment;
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
use Tests\TestCase;

/**
 * F3 / F4 (docs/system-map/05-fix-plan.md): which portal each organization role lands on, and finance
 * reaching the course list it needs to build packages.
 */
class ExperienceRoutingTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'routing-org';

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $tenant = Tenant::create(['name' => self::SLUG, 'slug' => self::SLUG, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'routing_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => self::SLUG.'.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync(null, 'organization');
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_each_role_lands_on_its_portal(): void
    {
        $expected = [
            'owner' => 'admin',
            'center_admin' => 'admin',
            'branch_manager' => 'staff', // G-4: branch-scoped admin permissions open the staff portal
            'teacher' => 'staff',
            'assistant' => 'staff',
            'finance' => 'staff',
        ];
        $headers = [];
        foreach ($expected as $role => $experience) {
            $headers[$role] = $this->staffHeaders($role);
        }

        foreach ($expected as $role => $experience) {
            $this->assertSame($experience, $this->withHeaders($headers[$role])->getJson('/api/v1/auth/me')->assertOk()->json('data.experience'), $role);
        }
    }

    public function test_finance_lists_course_options_for_packages_but_teachers_do_not(): void
    {
        $teacherHeaders = $this->staffHeaders('teacher');
        $financeHeaders = $this->staffHeaders('finance');
        $teacherStaff = Staff::where('staff_type', 'teacher')->firstOrFail();
        Course::create(['code' => 'PHY-1', 'title' => 'فيزياء', 'teacher_staff_id' => $teacherStaff->id, 'status' => 'published', 'is_free' => false]);

        // Before F3 finance got `[]` from GET /courses (no courses.view), so a package could not name a course.
        $this->withHeaders($financeHeaders)->getJson('/api/v1/courses')->assertOk()->assertJsonCount(0, 'data.courses');

        $this->withHeaders($financeHeaders)->getJson('/api/v1/packages/course-options')
            ->assertOk()->assertJsonPath('data.courses.0.title', 'فيزياء');

        $this->withHeaders($teacherHeaders)->getJson('/api/v1/packages/course-options')->assertForbidden();
    }

    public function test_student_payload_carries_study_mode_for_the_nav(): void
    {
        $user = TenantUser::create(['name' => 's', 'email' => 's@routing.test', 'password' => Hash::make('x12345678'), 'type' => 'student', 'status' => 'active']);
        $user->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        $student = Student::create(['user_id' => $user->id, 'student_code' => 'S-1', 'status' => 'active']);
        $teacher = Staff::create(['user_id' => TenantUser::create(['name' => 't', 'email' => 't@routing.test', 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active'])->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $headers = ['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.TenantToken::createTokenFor($user)['plainTextToken']];
        $mode = fn () => $this->withHeaders($headers)->getJson('/api/v1/auth/me')->assertOk()->json('data.profiles.student.study_mode');

        $this->assertSame('both', $mode()); // nothing active: hide nothing

        $c1 = Course::create(['code' => 'C1', 'title' => 'a', 'teacher_staff_id' => $teacher->id, 'status' => 'published', 'is_free' => false]);
        $c2 = Course::create(['code' => 'C2', 'title' => 'b', 'teacher_staff_id' => $teacher->id, 'status' => 'published', 'is_free' => false]);
        $e1 = Enrollment::create(['student_id' => $student->id, 'course_id' => $c1->id, 'status' => 'active', 'mode' => 'offline']);
        $this->assertSame('offline', $mode());

        Enrollment::create(['student_id' => $student->id, 'course_id' => $c2->id, 'status' => 'active', 'mode' => 'online']);
        $this->assertSame('both', $mode());

        $e1->update(['status' => 'completed']);
        $this->assertSame('online', $mode());
    }

    /** @return array<string, string> */
    private function staffHeaders(string $role): array
    {
        $user = TenantUser::create(['name' => $role, 'email' => "{$role}@routing.test", 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);
        Staff::create(['user_id' => $user->id, 'staff_type' => $role === 'owner' ? 'admin' : $role, 'status' => 'active']);

        return ['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.TenantToken::createTokenFor($user)['plainTextToken']];
    }
}
