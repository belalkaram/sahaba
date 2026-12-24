<?php

namespace Tests\Feature;

use App\Models\AccessCredential;
use App\Models\Branch;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\OfflineAssessment;
use App\Models\Permission;
use App\Models\PlatformRole;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffBranch;
use App\Models\StudentImport;
use App\Models\TenantFeature;
use App\Models\TenantToken;
use App\Models\TenantUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** DAC-2: who may hand out access, how far a branch or a learner reaches, and when a session ends. */
class AccessHardeningTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('dac2-'.Str::lower(Str::random(5)));
    }

    /** @return array<string, mixed> */
    private function newStaff(array $extra = []): array
    {
        return $extra + ['name' => 'New', 'email' => Str::random(6).'@academy.test', 'password' => 'secret123', 'staff_type' => 'teacher'];
    }

    private function bearer(string $token): static
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $this->academy->slug, 'Authorization' => 'Bearer '.$token]);
    }

    private function roleId(string $name): string
    {
        return Role::where('name', $name)->firstOrFail()->id;
    }

    /** @return array{0: Staff, 1: Role} a staff member whose only role can manage roles and see students */
    private function delegate(): array
    {
        $role = Role::create(['name' => 'delegate', 'label' => 'Delegate', 'is_system' => false]);
        foreach (['roles.create' => 'tenant', 'roles.update' => 'tenant', 'roles.delete' => 'tenant', 'roles.assign' => 'tenant', 'roles.view' => 'tenant', 'students.view' => 'tenant'] as $name => $scope) {
            $role->permissions()->attach(Permission::where('name', $name)->firstOrFail()->id, ['scope' => $scope]);
        }

        return [$this->staff('Delegate', 'delegate'), $role];
    }

    public function test_new_staff_never_get_more_than_their_creator_holds(): void
    {
        $admin = $this->staff('Admin', 'center_admin');
        $users = TenantUser::count();

        $this->as($admin)->postJson('/api/v1/staff', $this->newStaff(['roles' => ['owner']]))->assertForbidden();
        $this->as($admin)->postJson('/api/v1/staff', $this->newStaff(['role_ids' => [$this->roleId('owner')]]))->assertForbidden();
        $this->assertSame($users, TenantUser::count(), 'nothing is left behind by a refused request');

        foreach (['teacher', 'assistant', 'finance', 'branch_manager'] as $role) {
            $this->as($admin)->postJson('/api/v1/staff', $this->newStaff(['roles' => [$role]]))->assertCreated();
        }
        $this->as($this->staff('Owner', 'owner'))->postJson('/api/v1/staff', $this->newStaff(['roles' => ['owner']]))->assertCreated();
    }

    public function test_only_an_owner_manages_an_owner(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $this->staff('Second owner', 'owner');
        $admin = $this->staff('Admin', 'center_admin');
        [$delegate] = $this->delegate();

        $this->as($admin)->postJson("/api/v1/users/{$owner->user_id}/reset-password", ['password' => 'changed1'])->assertForbidden();
        $this->as($delegate)->putJson("/api/v1/users/{$owner->user_id}/roles", ['role_ids' => [$this->roleId('teacher')]])->assertForbidden();
        $this->as($delegate)->putJson("/api/v1/users/{$delegate->user_id}/roles", ['role_ids' => [$this->roleId('owner')]])->assertForbidden();
        $this->assertTrue($owner->user->fresh()->hasRole('owner'));
    }

    public function test_built_in_roles_are_read_only_and_custom_roles_stay_within_the_editor(): void
    {
        $owner = $this->staff('Owner', 'owner');
        [$delegate, $role] = $this->delegate();

        $this->as($owner)->putJson('/api/v1/roles/'.$this->roleId('teacher'), ['label' => 'X', 'permissions' => []])
            ->assertUnprocessable()->assertJsonPath('error.code', 'SYSTEM_ROLE_READ_ONLY');
        $this->as($delegate)->putJson("/api/v1/roles/{$role->id}", ['permissions' => ['settings.identity' => 'tenant']])->assertForbidden();

        $strong = $this->as($owner)->postJson('/api/v1/roles', ['name' => 'strong', 'label' => 'Strong', 'permissions' => ['settings.identity' => 'tenant']])->assertCreated()->json('data.id');
        $this->as($delegate)->putJson("/api/v1/roles/{$strong}", ['permissions' => []])->assertForbidden();
        $this->as($delegate)->deleteJson("/api/v1/roles/{$strong}")->assertForbidden();
    }

    public function test_sessions_end_with_the_password_the_card_or_the_account(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $teacher = $this->staff('Teacher', 'teacher');
        $token = TenantToken::createTokenFor($teacher->user)['plainTextToken'];
        $this->as($owner)->postJson("/api/v1/users/{$teacher->user_id}/reset-password")->assertOk();
        $this->bearer($token)->getJson('/api/v1/auth/me')->assertUnauthorized();

        TenantFeature::create(['tenant_id' => $this->academy->id, 'feature_key' => 'credentials', 'enabled' => true]);
        $student = $this->student('S');
        $card = AccessCredential::generate($student, $owner->user)['credential'];
        $token = TenantToken::createTokenFor($student->user)['plainTextToken'];
        $this->bearer($token)->getJson('/api/v1/auth/me')->assertOk();
        $this->as($owner)->postJson("/api/v1/credentials/{$card->id}/revoke", ['reason' => 'lost'])->assertOk();
        $this->bearer($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_learners_never_read_the_rest_of_their_class_or_course(): void
    {
        $teacher = $this->staff('Teacher', 'teacher');
        $student = $this->student('Me');
        $class = SchoolClass::create(['code' => 'C1', 'name' => 'Class', 'teacher_staff_id' => $teacher->id, 'status' => 'active']);
        $class->students()->attach($student->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()]);
        $course = Course::create(['code' => 'K1', 'teacher_staff_id' => $teacher->id, 'title' => 'C', 'status' => 'published']);
        Enrollment::create(['student_id' => $student->id, 'course_id' => $course->id, 'status' => 'active', 'enrolled_at' => now()]);
        $paper = OfflineAssessment::create(['class_id' => $class->id, 'title' => 'Quiz', 'max_score' => 10, 'date' => now()->toDateString()]);
        $session = ClassSession::create(['class_id' => $class->id, 'title' => 'S', 'starts_at' => now(), 'status' => 'in_progress', 'attendance_mode' => 'both', 'timing_mode' => 'open']);
        $import = StudentImport::create(['filename' => 'x.csv', 'status' => 'completed', 'results' => []]);

        $paths = ["offline-assessments/{$paper->id}", "classes/{$class->id}/offline-assessments", "sessions/{$session->id}/homework-checks",
            "analytics/courses/{$course->id}", "analytics/classes/{$class->id}", 'analytics/at-risk', "courses/{$course->id}/progress"];
        foreach ([...$paths, 'imports', "imports/{$import->id}"] as $path) {
            $this->as($student)->getJson("/api/v1/{$path}")->assertForbidden();
        }
        foreach ($paths as $path) {
            $this->as($teacher)->getJson("/api/v1/{$path}")->assertOk();
        }
        $this->as($this->staff('Other teacher', 'teacher'))->getJson("/api/v1/courses/{$course->id}/progress")->assertForbidden();
    }

    public function test_a_branch_manager_reaches_only_their_branch(): void
    {
        [$mine, $other] = [Branch::create(['name' => 'A', 'code' => 'A', 'status' => 'active']), Branch::create(['name' => 'B', 'code' => 'B', 'status' => 'active'])];
        $manager = $this->staff('Manager', 'branch_manager');
        $near = $this->staff('Near', 'teacher');
        $far = $this->staff('Far', 'teacher');
        foreach ([[$manager, $mine], [$near, $mine], [$far, $other]] as [$staff, $branch]) {
            StaffBranch::create(['staff_id' => $staff->id, 'branch_id' => $branch->id]);
        }

        $this->as($manager)->getJson("/api/v1/users/{$near->user_id}")->assertOk();
        $this->as($manager)->getJson("/api/v1/users/{$far->user_id}")->assertNotFound();
        $this->as($manager)->getJson("/api/v1/staff/{$far->id}")->assertNotFound();
        $names = collect($this->as($manager)->getJson('/api/v1/staff')->assertOk()->json('data.staff'))->pluck('id');
        $this->assertEqualsCanonicalizing([$manager->id, $near->id], $names->all());
        $this->assertSame([], $this->as($manager)->getJson('/api/v1/parents')->assertOk()->json('data.parents'));
    }

    public function test_platform_accounts_follow_their_role(): void
    {
        $call = function (string $role, string $method, string $path, array $body = []) {
            $user = PlatformUser::create(['name' => $role, 'email' => Str::random(6).'@platform.test', 'password' => 'secret123', 'status' => 'active']);
            $user->roles()->attach(PlatformRole::firstOrCreate(['name' => $role], ['label' => $role])->id);
            $this->flushHeaders();

            return $this->withHeaders(['Authorization' => 'Bearer '.$user->createToken()['plainTextToken']])->json($method, "/api/v1/{$path}", $body);
        };

        $call('platform_support', 'POST', "tenants/{$this->academy->id}/suspend")->assertForbidden()->assertJsonPath('error.code', 'PLATFORM_FORBIDDEN');
        $call('platform_support', 'GET', 'tenants')->assertOk();
        $call('platform_operations', 'POST', 'platform/access/apply', ['scope' => 'tenant', 'scope_key' => $this->academy->id])->assertForbidden();
        $call('unknown_role', 'GET', 'tenants')->assertForbidden();
        $call('super_admin', 'POST', "tenants/{$this->academy->id}/suspend")->assertOk();
    }

    public function test_every_platform_route_names_a_known_permission(): void
    {
        $open = ['api.platform.auth.me', 'api.platform.auth.logout', 'api.platform.auth.confirm'];
        foreach (Route::getRoutes() as $route) {
            $middleware = collect($route->gatherMiddleware());
            if (! $middleware->contains('platform.auth') || in_array($route->getName(), $open, true)) {
                continue;
            }
            $permission = Str::after((string) $middleware->first(fn ($m) => is_string($m) && str_starts_with($m, 'platform.can:')), 'platform.can:');
            $this->assertArrayHasKey($permission, config('platform_authorization.permissions'), (string) $route->getName());
        }
    }

    public function test_the_static_platform_token_does_not_work_in_production(): void
    {
        config(['platform.admin_token' => 'static-token']);
        $this->withHeaders(['Authorization' => 'Bearer static-token'])->getJson('/api/v1/tenants')->assertOk();
        $this->app['env'] = 'production';
        $this->withHeaders(['Authorization' => 'Bearer static-token'])->getJson('/api/v1/tenants')->assertUnauthorized();
    }
}
