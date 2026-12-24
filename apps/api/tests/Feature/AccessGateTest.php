<?php

namespace Tests\Feature;

use App\Domain\Access\AccessRegistry;
use App\Domain\Access\AccessResolver;
use App\Domain\Access\AccessRuleSet;
use App\Domain\Assessment\Services\OpenAttemptExemption;
use App\Models\AccessPolicy;
use App\Models\Course;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Role;
use App\Models\TenantToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** DAC-3: closed pages are refused by the server, in the documented order, without extra queries. */
class AccessGateTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('dac3-'.Str::lower(Str::random(5)));
    }

    /** @param array<string, mixed> $rules */
    private function policy(string $scope, array $rules, ?string $key = null): void
    {
        $key ??= ['platform' => '*', 'type' => $this->academy->type, 'tenant' => $this->academy->id][$scope];
        AccessPolicy::updateOrCreate(['scope' => $scope, 'scope_key' => $key], ['rules' => $rules, 'version' => 1]);
        $this->academy->setAccessRules(null);
    }

    private function close(string ...$pages): array
    {
        return ['pages' => array_fill_keys($pages, ['state' => 'closed'])];
    }

    public function test_a_closed_page_is_refused_and_reopens_without_losing_anything(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $this->as($owner)->getJson('/api/v1/announcements')->assertOk();

        $this->policy('tenant', ['pages' => ['staff.announcements' => ['state' => 'closed', 'message' => 'تحت الصيانة']]]);
        $this->as($owner)->getJson('/api/v1/announcements')->assertForbidden()
            ->assertJsonPath('error.code', 'PAGE_CLOSED')->assertJsonPath('error.message', 'تحت الصيانة')->assertJsonPath('error.details.page', 'staff.announcements');
        $this->as($owner)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.access.closed', ['staff.announcements' => ['reason' => 'tenant', 'message' => 'تحت الصيانة']]);

        $this->policy('tenant', []);
        $this->as($owner)->getJson('/api/v1/announcements')->assertOk();
    }

    /** Direct calls to every route whose pages are all closed: none gets past the gate. */
    public function test_every_route_of_a_closed_page_is_refused(): void
    {
        $this->withoutMiddleware(ThrottleRequests::class); // every route in one minute, by one person
        $lockable = array_keys(array_filter(AccessRegistry::pages(), fn ($p) => ! $p['locked'] && array_intersect($p['portals'], ['admin', 'staff']) !== []));
        $this->policy('platform', $this->close(...$lockable));
        $resolver = new AccessResolver(AccessRuleSet::forTenant($this->academy), $this->academy->fresh());
        $headers = ['X-Tenant-Slug' => $this->academy->slug, 'Authorization' => 'Bearer '.TenantToken::createTokenFor($this->staff('Owner', 'owner')->user)['plainTextToken']];

        $checked = 0;
        foreach (Route::getRoutes() as $route) {
            $entry = AccessRegistry::route($route->getName());
            if (! in_array('tenant.auth', $route->gatherMiddleware(), true) || isset($entry['exempt'])) {
                continue;
            }
            $mine = array_filter($entry['pages'], fn ($k) => array_intersect(['admin', 'staff'], AccessRegistry::page($k)['portals']) !== []) ?: $entry['pages'];
            $states = array_map(fn ($k) => $resolver->state($k), $mine);
            if (array_filter($states, fn ($s) => $s['open']) !== [] || array_filter($states, fn ($s) => $s['reason'] !== 'module') === []) {
                continue;
            }
            $uri = preg_replace('/\{[^}]+\}/', (string) Str::uuid(), str_replace('{kind}', 'exams', $route->uri()));
            $code = $this->json($route->methods()[0], '/'.$uri, [], $headers)->json('error.code');
            $this->assertSame('PAGE_CLOSED', $code, $route->getName());
            $checked++;
        }
        $this->assertGreaterThan(150, $checked);
    }

    public function test_which_rule_wins(): void
    {
        $state = function (): array {
            return AccessResolver::for($this->academy->fresh())->state('staff.announcements');
        };
        $open = ['pages' => ['staff.announcements' => ['state' => 'open']]];

        $this->policy('type', $this->close('staff.announcements'));
        $this->assertSame('type', $state()['reason']);
        $this->policy('tenant', $open);
        $this->assertTrue($state()['open'], 'the tenant is more specific than its type');
        $this->policy('platform', $this->close('staff.announcements'));
        $this->assertSame('platform', $state()['reason'], 'nothing reopens what the platform closed');
        $this->policy('platform', ['pages' => ['staff.announcements' => ['state' => 'open']]]);
        $this->policy('tenant', $this->close('staff.announcements'));
        $this->assertSame('tenant', $state()['reason']);
    }

    public function test_dependents_close_with_the_page_they_need_and_open_with_it(): void
    {
        $this->policy('tenant', $this->close('staff.courses'));
        $r = AccessResolver::for($this->academy->fresh());
        foreach (['staff.courses.detail' => 'parent', 'staff.exams' => 'requires', 'student.courses' => 'requires', 'student.exams' => 'requires', 'staff.grading' => 'requires'] as $key => $reason) {
            $this->assertFalse($r->isOpen($key), $key);
            $this->assertSame($reason, $r->state($key)['reason'], $key);
        }
        $this->assertTrue($r->isOpen('staff.meetings'), 'classes are enough for meetings');
        $this->assertTrue($r->isOpen('staff.students'));
    }

    public function test_the_schedule_is_read_against_the_clock(): void
    {
        $this->policy('tenant', ['pages' => ['staff.announcements' => ['state' => 'closed', 'from' => now()->addHour()->toIso8601String(), 'until' => now()->addHours(2)->toIso8601String()]]]);
        $open = fn () => AccessResolver::for($this->academy->fresh())->isOpen('staff.announcements');
        $this->assertTrue($open());
        $this->travel(61)->minutes();
        $this->assertFalse($open());
        $this->travel(60)->minutes();
        $this->assertTrue($open());
    }

    public function test_a_damaged_rule_closes_and_locked_pages_stay_open(): void
    {
        AccessPolicy::create(['scope' => 'tenant', 'scope_key' => $this->academy->id, 'rules' => [], 'version' => 1]);
        DB::table('access_policies')->update(['rules' => '"garbage"']);
        $owner = $this->staff('Owner', 'owner');
        $this->as($owner)->getJson('/api/v1/announcements')->assertForbidden();
        $this->as($owner)->getJson('/api/v1/auth/me')->assertOk();

        $this->policy('tenant', ['pages' => ['staff.announcements' => 'whatever', 'admin.roles' => ['state' => 'closed']]]);
        $r = AccessResolver::for($this->academy->fresh());
        $this->assertFalse($r->isOpen('staff.announcements'));
        $this->assertTrue($r->isOpen('admin.roles'));

        $this->artisan('lms:access:reset', ['--tenant' => $this->academy->slug])->assertSuccessful();
        $this->as($owner)->getJson('/api/v1/announcements')->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'platform.access.reset', 'tenant_id' => $this->academy->id]);
    }

    public function test_a_module_rule_answers_module_disabled_and_leaves_the_menu(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $this->policy('type', ['modules' => ['analytics' => ['state' => 'closed'], 'core' => ['state' => 'closed']]]);
        $this->as($owner)->getJson('/api/v1/analytics/at-risk')->assertForbidden()->assertJsonPath('error.code', 'MODULE_DISABLED');
        $modules = $this->as($owner)->getJson('/api/v1/auth/me')->assertOk()->json('data.tenant.modules');
        $this->assertNotContains('analytics', $modules);
        $this->assertContains('core', $modules, 'core can never be closed');
    }

    public function test_one_academy_never_affects_another(): void
    {
        $this->policy('tenant', $this->close('staff.announcements'), (string) Str::uuid());
        $this->policy('type', $this->close('staff.announcements'), 'content_creator');
        $this->as($this->staff('Owner', 'owner'))->getJson('/api/v1/announcements')->assertOk();
    }

    public function test_the_ceiling_wins_over_every_role(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $this->policy('tenant', ['permissions' => ['audit.view' => ['state' => 'closed']]]);
        $this->as($owner)->getJson('/api/v1/audit-logs')->assertForbidden();
        $this->assertArrayNotHasKey('audit.view', $this->as($owner)->getJson('/api/v1/auth/me')->json('data.permissions'));
    }

    public function test_hidden_pages_and_personal_exceptions(): void
    {
        $admin = $this->staff('Admin', 'center_admin');
        $user = $admin->user;
        $page = fn () => $this->as($admin->fresh())->getJson('/api/v1/announcements')->status();
        $call = fn () => $this->as($admin->fresh())->getJson('/api/v1/audit-logs')->status();
        $this->assertSame([200, 200], [$page(), $call()]);

        $user->roles()->first()->update(['hidden_pages' => ['staff.announcements']]);
        $this->assertSame(403, $page(), 'the only role hides the page');
        $user->roles()->attach(Role::where('name', 'finance')->firstOrFail()->id);
        $this->assertSame(200, $page(), 'another role shows it');

        $set = fn (?array $override) => $user->forceFill(['access_override' => $override])->save();
        $set(['permissions' => ['audit.view' => ['effect' => 'deny']]]);
        $this->assertSame(403, $call(), 'a personal denial wins over any role');
        $set(['permissions' => ['audit.view' => ['effect' => 'deny']], 'expires_at' => now()->subMinute()->toIso8601String()]);
        $this->assertSame(200, $call(), 'an expired exception does nothing');
        $set(['hidden_pages' => ['staff.announcements']]);
        $this->assertSame(403, $page());

        $teacher = $this->staff('Teacher', 'teacher');
        $this->as($teacher)->getJson('/api/v1/audit-logs')->assertForbidden();
        $teacher->user->forceFill(['access_override' => ['permissions' => ['audit.view' => ['effect' => 'allow', 'scope' => 'tenant']]]])->save();
        $this->as($teacher->fresh())->getJson('/api/v1/audit-logs')->assertOk();
    }

    public function test_the_version_changes_with_the_access_and_only_then(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $version = fn () => $this->as($owner)->getJson('/api/v1/auth/me')->headers->get('X-Access-Version');
        $first = $version();
        $this->assertNotEmpty($first);
        $this->assertSame($first, $version());
        $this->assertSame($first, $this->as($owner)->getJson('/api/v1/auth/me')->json('data.access.version'));
        $this->policy('tenant', $this->close('staff.announcements'));
        $this->assertNotSame($first, $version());
    }

    public function test_an_open_exam_attempt_continues_when_its_page_closes(): void
    {
        $student = $this->student('S');
        $course = Course::create(['code' => 'K1', 'teacher_staff_id' => $this->staff('T', 'teacher')->id, 'title' => 'C', 'status' => 'published']);
        $exam = Exam::create(['course_id' => $course->id, 'title' => 'E', 'status' => 'published', 'duration_minutes' => 30]);
        $attempt = ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $student->id, 'attempt_number' => 1, 'started_at' => now(), 'expires_at' => now()->addMinutes(30), 'status' => 'in_progress']);
        $this->policy('tenant', $this->close('student.exams'));

        $base = "/api/v1/courses/{$course->id}/exams/{$exam->id}";
        $this->assertNotSame('PAGE_CLOSED', $this->as($student)->getJson("{$base}/attempts/{$attempt->id}")->json('error.code'));
        $this->assertSame('PAGE_CLOSED', $this->as($this->student('Other'))->getJson("{$base}/attempts/{$attempt->id}")->json('error.code'));
        $this->assertSame('assessment', OpenAttemptExemption::MODULE);
    }

    /** The plan's hard limit: rules, exceptions and the gate add no query, by header, id or domain. */
    public function test_no_extra_query_per_request(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $token = TenantToken::createTokenFor($owner->user)['plainTextToken'];
        $count = function (array $headers) use ($token): int {
            $this->flushHeaders();
            $this->app['auth']->forgetGuards();
            $this->getJson('/api/v1/roles', $headers + ['Authorization' => 'Bearer '.$token])->assertOk(); // last_used_at written once
            DB::connection()->enableQueryLog();
            DB::connection('tenant')->enableQueryLog();
            DB::connection()->flushQueryLog();
            DB::connection('tenant')->flushQueryLog();
            $this->getJson('/api/v1/notifications/unread-count', $headers + ['Authorization' => 'Bearer '.$token])->assertOk();

            return count(DB::connection()->getQueryLog()) + count(DB::connection('tenant')->getQueryLog());
        };
        config(['access.gate_mode' => 'off']);
        $before = $count(['X-Tenant-Slug' => $this->academy->slug]);
        config(['access.gate_mode' => 'enforce']);
        $this->policy('tenant', $this->close('staff.announcements'));
        $this->policy('platform', $this->close('staff.media'));
        $this->assertSame($before, $count(['X-Tenant-Slug' => $this->academy->slug]));
        $this->assertSame($before, $count(['X-Tenant-ID' => $this->academy->id]));
        $this->assertLessThanOrEqual(3, $before, 'tenant, user, and the count itself');
    }
}
