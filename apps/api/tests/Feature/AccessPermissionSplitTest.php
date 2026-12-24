<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Jobs\SyncTenantRoles;
use App\Models\PlatformRole;
use App\Models\PlatformRoleTemplate;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\Staff;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** DAC-6: the split changes nobody's access; role templates and personal exceptions; nobody hands out more than they hold. */
class AccessPermissionSplitTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    /**
     * Routes whose access was changed after the split, by an owner decision of 2026-12-24 (offline operations): scanning
     * alone is enough to scan and to see the list, and the academic assistant creates paper tests.
     * Covered by OfflineAttendanceTest and PaperWorkTest.
     */
    private const CHANGED_ON_PURPOSE = ['api.attendance.scan', 'api.attendance.report', 'api.offline_assessments.store'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('dac6-'.Str::lower(Str::random(5)));
    }

    /** @return array<string, array<string, string>> role => permission => scope, as stored */
    private function stored(): array
    {
        return Role::with('permissions')->get()->mapWithKeys(fn (Role $r) => [$r->name => $r->permissions->mapWithKeys(fn ($p) => [$p->name => $p->pivot->scope])->all()])->all();
    }

    /** Puts the academy's roles back as they were before the split, with two custom roles beside them. */
    private function goBack(array $before): void
    {
        $db = DB::connection('tenant');
        $db->table('role_permission')->delete();
        $db->table('permissions')->delete();
        $ids = [];
        foreach ($before['modules'] as $name => $module) {
            $ids[$name] = (string) Str::uuid7();
            $db->table('permissions')->insert(['id' => $ids[$name], 'name' => $name, 'module' => $module]);
        }
        foreach ($before['roles'] as $role => $permissions) {
            $roleId = Role::firstOrCreate(['name' => $role], ['label' => $role, 'is_system' => false])->id;
            $db->table('role_permission')->insert(array_map(fn ($name, $scope) => ['role_id' => $roleId, 'permission_id' => $ids[$name], 'scope' => $scope], array_keys($permissions), $permissions));
        }
    }

    public function test_every_role_reaches_exactly_the_same_routes_with_the_same_scope(): void
    {
        $before = json_decode(file_get_contents(base_path('tests/Fixtures/permissions-before-split.json')), true);
        $before['roles'] += [
            'custom_head' => ['exams.create' => 'branch', 'sessions.create' => 'own', 'classes.update' => 'branch', 'roles.manage' => 'tenant', 'attendance.record' => 'assigned', 'exams.publish' => 'tenant'],
            'custom_idle' => ['exams.update' => 'tenant', 'users.create' => 'tenant', 'assignments.publish' => 'own'],
        ];
        $this->goBack($before);
        (require database_path('migrations/tenant/2026_12_24_000002_split_permissions.php'))->up();
        $migrated = $this->stored();
        app(RoleSynchronizer::class)->sync();
        $synced = $this->stored();

        $checked = 0;
        foreach (Route::getRoutes() as $route) {
            $old = $before['routes'][$route->getName()] ?? ($route->named('api.announcements.*') ? 'notifications.send' : null);
            $now = collect($route->gatherMiddleware())->first(fn ($m) => is_string($m) && str_starts_with($m, 'tenant.can:'));
            if (in_array($route->getName(), self::CHANGED_ON_PURPOSE, true)) {
                continue;
            }
            if ($old === null || $now === null) {
                $this->assertNull($old ?? null, "{$route->getName()} lost its permission");

                continue;
            }
            $now = Str::after($now, 'tenant.can:');
            foreach ($before['roles'] as $role => $permissions) {
                $this->assertSame($permissions[$old] ?? null, $migrated[$role][$now] ?? null, "after the migration: {$role} on {$route->getName()} ({$old} → {$now})");
                $this->assertSame($permissions[$old] ?? null, $synced[$role][$now] ?? null, "after the sync: {$role} on {$route->getName()} ({$old} → {$now})");
                $checked++;
            }
        }
        $this->assertGreaterThan(1500, $checked);
        $this->assertSame([], array_values(array_diff(array_keys($synced['owner']), array_keys(config('authorization.permissions')))));
    }

    public function test_the_split_can_be_undone_without_giving_anyone_more(): void
    {
        $before = json_decode(file_get_contents(base_path('tests/Fixtures/permissions-before-split.json')), true);
        $this->goBack($before);
        $migration = require database_path('migrations/tenant/2026_12_24_000002_split_permissions.php');
        $migration->up();
        $migration->down();
        foreach ($this->stored() as $role => $permissions) {
            $this->assertSame([], array_diff_assoc($permissions, $before['roles'][$role] + ['exams.publish' => $permissions['exams.publish'] ?? '', 'parents.view' => $permissions['parents.view'] ?? '']), $role);
            $this->assertSame($before['roles'][$role]['roles.manage'] ?? null, $permissions['roles.manage'] ?? null);
        }
    }

    public function test_every_permission_in_the_catalog_is_asked_for_somewhere(): void
    {
        $code = file_get_contents(base_path('routes/api.php'));
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(app_path(), \FilesystemIterator::SKIP_DOTS)) as $file) {
            $code .= file_get_contents($file);
        }
        $unused = array_filter(array_keys(config('authorization.permissions')), fn ($name) => ! preg_match("/[':|,]".preg_quote($name, '/')."[',|]/", $code));
        $this->assertSame([], array_values($unused));
    }

    // ---- personal exceptions

    private function setAccess(Staff $by, Staff $whom, array $permissions = [], array $hidden = [], ?string $expires = null)
    {
        return $this->as($by)->putJson("/api/v1/users/{$whom->user_id}/access", ['permissions' => $permissions, 'hidden_pages' => $hidden, 'expires_at' => $expires]);
    }

    public function test_an_exception_adds_takes_hides_and_ends(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $teacher = $this->staff('Teacher', 'teacher');
        $this->as($teacher)->getJson('/api/v1/announcements')->assertOk();
        $this->as($teacher)->getJson('/api/v1/roles')->assertForbidden();

        $this->setAccess($owner, $teacher, ['announcements.view' => ['effect' => 'deny'], 'roles.view' => ['effect' => 'allow', 'scope' => 'tenant']], ['staff.media'], now()->addDay()->toIso8601String())
            ->assertOk()->assertJsonPath('data.permissions', fn ($p) => ! isset($p['announcements.view']) && $p['roles.view'] === 'tenant');
        $this->as($teacher)->getJson('/api/v1/announcements')->assertForbidden();
        $this->as($teacher)->getJson('/api/v1/roles')->assertOk();
        $this->assertContains('staff.media', $this->as($teacher)->getJson('/api/v1/auth/me')->json('data.access.hidden'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'user_access.updated', 'entity_id' => $teacher->user_id]);

        $this->travel(2)->days();
        $this->as($teacher)->getJson('/api/v1/announcements')->assertOk();
        $this->as($teacher)->getJson('/api/v1/roles')->assertForbidden();
    }

    public function test_nobody_gives_more_than_they_hold_or_touches_their_own_access(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $teacher = $this->staff('Teacher', 'assistant');
        $admin = $this->staff('Admin', 'center_admin');
        $this->setAccess($admin, $teacher, ['roles.view' => ['effect' => 'allow', 'scope' => 'tenant']])->assertForbidden(); // no roles.assign

        $this->setAccess($owner, $admin, ['roles.assign' => ['effect' => 'allow', 'scope' => 'tenant']])->assertOk();
        $this->setAccess($admin, $teacher, ['roles.view' => ['effect' => 'allow', 'scope' => 'tenant']])->assertOk();
        $this->setAccess($admin, $teacher, ['settings.identity' => ['effect' => 'allow', 'scope' => 'tenant']])->assertForbidden();
        $this->setAccess($admin, $admin)->assertForbidden();
        $this->setAccess($admin, $owner, ['roles.view' => ['effect' => 'deny']])->assertForbidden();

        // What someone was given alone protects them too: an admin without it cannot take over the account.
        $this->setAccess($owner, $teacher, ['settings.identity' => ['effect' => 'allow', 'scope' => 'tenant']])->assertOk();
        $this->as($admin)->postJson("/api/v1/users/{$teacher->user_id}/reset-password")->assertForbidden();
        $this->setAccess($admin, $teacher)->assertForbidden();
    }

    public function test_bad_exceptions_are_refused(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $teacher = $this->staff('Teacher', 'teacher');
        $this->setAccess($owner, $teacher, ['no.such' => ['effect' => 'deny']])->assertUnprocessable();
        $this->setAccess($owner, $teacher, ['roles.view' => ['effect' => 'allow', 'scope' => 'own']])->assertUnprocessable();
        $this->setAccess($owner, $teacher, ['students.view' => ['effect' => 'allow', 'scope' => 'self']])->assertUnprocessable();
        $this->setAccess($owner, $teacher, [], ['admin.dashboard'])->assertUnprocessable();
        $this->setAccess($owner, $teacher, [], [], now()->subDay()->toIso8601String())->assertUnprocessable();
        $this->as($owner)->putJson("/api/v1/users/{$this->student('S')->user_id}/access", ['permissions' => [], 'hidden_pages' => []])->assertUnprocessable();
        $this->setAccess($owner, $owner)->assertForbidden();
    }

    public function test_the_ceiling_wins_over_a_personal_allow_and_a_role(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $teacher = $this->staff('Teacher', 'teacher');
        $this->setAccess($owner, $teacher, ['roles.view' => ['effect' => 'allow', 'scope' => 'tenant']])->assertOk();
        DB::table('access_policies')->insert(['scope' => 'tenant', 'scope_key' => $this->academy->id, 'rules' => json_encode(['permissions' => ['roles.view' => ['state' => 'closed']]]), 'version' => 1, 'created_at' => now(), 'updated_at' => now()]);
        $this->as($teacher)->getJson('/api/v1/roles')->assertForbidden();
        $this->as($owner)->getJson('/api/v1/roles')->assertForbidden();
    }

    public function test_a_role_hides_pages_and_its_holder_cannot_edit_it(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $id = $this->as($owner)->postJson('/api/v1/roles', ['name' => 'desk', 'label' => 'استقبال', 'permissions' => ['roles.view' => 'tenant', 'roles.update' => 'tenant', 'announcements.view' => 'tenant'], 'hidden_pages' => ['staff.announcements']])
            ->assertCreated()->assertJsonPath('data.hidden_pages', ['staff.announcements'])->json('data.id');
        $desk = $this->staff('Desk', 'desk');
        $this->as($desk)->getJson('/api/v1/announcements')->assertForbidden();
        $this->as($desk)->putJson("/api/v1/roles/{$id}", ['hidden_pages' => []])->assertForbidden();
        $this->as($owner)->putJson("/api/v1/roles/{$id}", ['hidden_pages' => []])->assertOk();
        $this->as($desk)->getJson('/api/v1/announcements')->assertOk();
    }

    // ---- role templates

    private function platform(string $method, string $path, array $body = [], bool $confirmed = true)
    {
        $user = PlatformUser::create(['name' => 'مدير', 'email' => Str::random(6).'@platform.test', 'password' => 'secret123', 'status' => 'active']);
        $user->roles()->attach(PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'super_admin'])->id);
        $token = $user->createToken();
        DB::table('platform_tokens')->update(['confirmed_at' => $confirmed ? now() : null]);
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['Authorization' => 'Bearer '.$token['plainTextToken']])->json($method, '/api/v1/platform/access/roles'.$path, $body);
    }

    public function test_a_template_changes_the_role_in_every_academy_of_the_type_and_can_be_reset(): void
    {
        $roles = collect($this->platform('GET', '?tenant_type=organization')->assertOk()->json('data.roles'))->keyBy('name');
        $wanted = array_diff_key($roles['teacher']['permissions'], ['courses.delete' => 1]);
        $wanted['roles.view'] = 'tenant';
        $body = ['tenant_type' => 'organization', 'version' => 0, 'reason' => 'سياسة جديدة', 'permissions' => $wanted, 'hidden_pages' => ['staff.media'], 'label' => 'معلم'];

        $this->platform('PUT', '/teacher', $body, confirmed: false)->assertForbidden();
        Queue::fake();
        $this->platform('PUT', '/teacher', $body)->assertOk()->assertJsonPath('data.role.version', 1);
        Queue::assertPushed(SyncTenantRoles::class, 1);
        $this->assertEquals(['courses.delete' => null, 'roles.view' => 'tenant'], PlatformRoleTemplate::first()->permissions);
        $this->platform('PUT', '/teacher', $body)->assertStatus(409);

        app(RoleSynchronizer::class)->sync(tenantType: 'organization');
        $teacher = Role::where('name', 'teacher')->first();
        $this->assertSame(['staff.media'], $teacher->hidden_pages);
        $this->assertSame('معلم', $teacher->label);
        $this->assertArrayNotHasKey('courses.delete', $this->stored()['teacher']);
        $this->assertArrayHasKey('courses.delete', RoleSynchronizer::rolesFor('individual_teacher')['owner']['permissions']);
        $this->assertArrayHasKey('courses.delete', RoleSynchronizer::rolesFor('content_creator')['teacher']['permissions'] ?? ['courses.delete' => 1]);

        $this->platform('PUT', '/teacher', ['tenant_type' => 'organization', 'version' => 1, 'reason' => 'رجوع للأصل', 'reset' => true])->assertOk()->assertJsonPath('data.role.customized', false);
        app(RoleSynchronizer::class)->sync(tenantType: 'organization');
        $this->assertArrayHasKey('courses.delete', $this->stored()['teacher']);
        $this->assertNull($teacher->fresh()->hidden_pages);
    }

    public function test_a_template_cannot_touch_the_owner_or_widen_a_learner(): void
    {
        $roles = collect($this->platform('GET', '?tenant_type=organization')->json('data.roles'))->keyBy('name');
        $body = fn (array $permissions) => ['tenant_type' => 'organization', 'version' => 0, 'reason' => 'محاولة', 'permissions' => $permissions];
        $this->platform('PUT', '/owner', $body([]))->assertUnprocessable()->assertJsonPath('error.code', 'OWNER_ROLE_FIXED');
        $this->platform('PUT', '/student', $body($roles['student']['permissions'] + ['roles.view' => 'tenant']))->assertUnprocessable();
        $this->platform('PUT', '/student', $body(['students.view' => 'tenant']))->assertUnprocessable();
        $this->platform('PUT', '/student', $body(array_diff_key($roles['student']['permissions'], ['grades.view' => 1])))->assertOk();
        $this->platform('PUT', '/teacher', $body(['roles.view' => 'own']))->assertUnprocessable();
        $this->platform('PUT', '/nobody', $body([]))->assertNotFound();
    }
}
