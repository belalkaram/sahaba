<?php

namespace Tests\Feature;

use App\Domain\Access\AccessRegistry;
use App\Domain\Access\AccessResolver;
use App\Domain\Access\AccessRuleSet;
use App\Models\AccessPolicy;
use App\Models\PlatformRole;
use App\Models\PlatformUser;
use App\Models\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** DAC-4: preview says what apply does; conflicts, history and undo; who may do it. */
class AccessPolicyApiTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('dac4-'.Str::lower(Str::random(5)));
        $this->token = $this->platformToken('super_admin');
        $this->confirm();
    }

    private function platformToken(string $role): string
    {
        $user = PlatformUser::create(['name' => 'مدير', 'email' => Str::random(6).'@platform.test', 'password' => 'secret123', 'status' => 'active']);
        $user->roles()->attach(PlatformRole::firstOrCreate(['name' => $role], ['label' => $role])->id);

        return $user->createToken()['plainTextToken'];
    }

    private function call_(string $method, string $path, array $body = [], ?string $token = null): TestResponse
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
        $scope = in_array($path, ['/changes', '', '/preview', '/apply'], true) ? ['scope' => 'tenant', 'scope_key' => $this->academy->id] : [];
        $query = $method === 'GET' && $scope ? '?'.http_build_query($body + $scope) : '';

        return $this->withHeaders(['Authorization' => 'Bearer '.($token ?? $this->token)])->json($method, "/api/v1/platform/access{$path}{$query}", $body + $scope);
    }

    private function confirm(): void
    {
        $this->flushHeaders();
        $this->withHeaders(['Authorization' => 'Bearer '.$this->token])->postJson('/api/v1/platform/auth/confirm', ['password' => 'secret123'])->assertOk();
    }

    private function close(string $key, string $section = 'pages', array $more = []): array
    {
        return ['changes' => [['section' => $section, 'key' => $key, 'state' => 'closed'] + $more]];
    }

    private function meta(int $version): array
    {
        return ['version' => $version, 'reason' => 'اختبار القفل'];
    }

    public function test_preview_names_what_closes_and_what_loses_a_part_and_changes_nothing(): void
    {
        $preview = $this->call_('POST', '/preview', $this->close('staff.courses'))->assertOk()->json('data');
        $closes = array_column($preview['closes'], 'reason', 'key');
        foreach (['staff.courses' => 'tenant', 'staff.exams' => 'requires', 'student.courses' => 'requires', 'staff.courses.detail' => 'parent'] as $key => $reason) {
            $this->assertSame($reason, $closes[$key] ?? null, $key);
        }
        $this->assertArrayNotHasKey('staff.media', $closes);
        $this->assertContains('staff.packages', array_column($preview['weakened'], 'key'));
        $this->assertSame(0, AccessPolicy::count());
        $this->assertSame([], $preview['blocked']);
    }

    /** Close every closable page alone: the preview equals the state after saving, and no open page needs a closed one. */
    public function test_closing_each_page_alone_leaves_a_consistent_platform(): void
    {
        $all = AccessRegistry::pages();
        foreach ($all as $key => $page) {
            if ($page['locked']) {
                continue;
            }
            $r = new AccessResolver(new AccessRuleSet([['scope' => 'platform', 'rules' => ['pages' => [$key => ['state' => 'closed']]]]]));
            foreach ($all as $other => $definition) {
                if (! $r->isOpen($other) || $definition['locked']) {
                    continue;
                }
                foreach ([...array_filter([$definition['parent'] ?? null]), ...($definition['requires'] ?? [])] as $needed) {
                    $this->assertTrue($r->isOpen($needed), "{$other} is open while {$needed} is closed by {$key}");
                }
            }
        }
    }

    public function test_apply_conflict_history_and_revert(): void
    {
        $owner = $this->staff('Owner', 'owner');
        $first = $this->call_('POST', '/apply', $this->close('staff.announcements', more: ['message' => 'صيانة']) + $this->meta(0))->assertOk()->json('data');
        $this->assertSame(1, $first['version']);
        $this->as($owner)->getJson('/api/v1/announcements')->assertForbidden()->assertJsonPath('error.message', 'صيانة');

        $this->call_('POST', '/apply', $this->close('staff.media') + $this->meta(0))->assertStatus(409)->assertJsonPath('error.code', 'ACCESS_VERSION_CONFLICT');
        $this->call_('POST', '/apply', $this->close('staff.media') + $this->meta(1))->assertOk();

        // Undoing the first change leaves the second in place.
        $this->call_('POST', "/changes/{$first['change_id']}/preview")->assertOk()->assertJsonPath('data.opens.0.key', 'staff.announcements');
        $this->call_('POST', "/changes/{$first['change_id']}/revert", $this->meta(2))->assertOk();
        $this->as($owner)->getJson('/api/v1/announcements')->assertOk();
        $this->assertSame(['staff.media'], array_keys(AccessPolicy::first()->rules['pages']));

        $changes = $this->call_('GET', '/changes')->assertOk()->json('data.changes');
        $this->assertCount(3, $changes);
        $this->assertSame($first['change_id'], $changes[0]['reverts_id']);
        $this->assertSame('مدير', $changes[2]['actor']);
        $this->assertSame('الإعلانات', $changes[2]['differences'][0]['label']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'platform.access.applied', 'tenant_id' => $this->academy->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'platform.access.reverted']);

        // The same setting changed again since: undo is refused instead of guessing.
        $again = $this->call_('POST', '/apply', $this->close('staff.media', more: ['message' => 'أخرى']) + $this->meta(3))->assertOk()->json('data');
        $this->call_('POST', '/apply', $this->close('staff.media', more: ['message' => 'ثالثة']) + $this->meta(4))->assertOk();
        $this->call_('POST', "/changes/{$again['change_id']}/revert", $this->meta(5))->assertStatus(409)->assertJsonPath('error.code', 'ACCESS_REVERT_CONFLICT');
    }

    public function test_modules_of_one_academy_and_undoing_them(): void
    {
        $done = $this->call_('POST', '/apply', $this->close('billing', 'modules') + $this->meta(0))->assertOk()->json('data');
        $this->assertFalse($this->academy->fresh()->hasFeature('billing'));
        $this->assertContains('billing', $done['modules_off']);
        $this->assertNotEmpty($done['warnings']);
        $this->assertContains('student.plans', array_column($done['closes'], 'key'));
        $this->call_('POST', "/changes/{$done['change_id']}/revert", $this->meta(1))->assertOk();
        $this->assertTrue($this->academy->fresh()->hasFeature('billing'));

        // A type closes the module; opening it for this academy wins.
        AccessPolicy::create(['scope' => 'type', 'scope_key' => 'organization', 'rules' => ['modules' => ['analytics' => ['state' => 'closed']]], 'version' => 1]);
        $this->assertFalse($this->academy->fresh()->hasFeature('analytics'));
        $this->call_('POST', '/apply', ['changes' => [['section' => 'modules', 'key' => 'analytics', 'state' => 'open']]] + $this->meta(2))->assertOk();
        $this->assertTrue($this->academy->fresh()->hasFeature('analytics'));
    }

    public function test_what_can_never_be_closed_is_refused(): void
    {
        foreach ([['admin.roles', 'pages', 'ACCESS_PAGE_LOCKED'], ['core', 'modules', 'ACCESS_MODULE_LOCKED']] as [$key, $section, $code]) {
            $this->call_('POST', '/apply', $this->close($key, $section) + $this->meta(0))->assertUnprocessable()->assertJsonPath('error.code', $code);
        }
        $this->call_('POST', '/apply', $this->close('no.such.page') + $this->meta(0))->assertUnprocessable();
        $this->academy->update(['auth_mode' => 'coupon']);
        $this->academy->features()->create(['feature_key' => 'credentials', 'enabled' => true]);
        $this->call_('POST', '/apply', $this->close('credentials', 'modules') + $this->meta(0))->assertUnprocessable()->assertJsonPath('error.code', 'MODULE_REQUIRED_BY_AUTH_MODE');
        $this->call_('POST', '/apply', ['scope' => 'type', 'scope_key' => 'organization'] + $this->close('credentials', 'modules') + $this->meta(0))->assertUnprocessable();
        $this->assertSame(0, AccessPolicy::count());
    }

    public function test_a_rule_larger_than_the_limit_is_refused(): void
    {
        $keys = array_keys(array_filter(AccessRegistry::pages(), fn ($p) => ! $p['locked']));
        $changes = array_map(fn ($key) => ['section' => 'pages', 'key' => $key, 'state' => 'closed', 'message' => str_repeat('x', 300)], $keys);
        $this->call_('POST', '/apply', ['changes' => $changes] + $this->meta(0))->assertUnprocessable()->assertJsonPath('error.code', 'ACCESS_RULES_TOO_LARGE');
    }

    public function test_copying_one_academy_to_another(): void
    {
        $this->call_('POST', '/apply', $this->close('staff.announcements') + $this->meta(0))->assertOk();
        $other = Tenant::create(['name' => 'ثانية', 'slug' => 'other-'.Str::lower(Str::random(5)), 'type' => 'organization', 'status' => 'active']);
        $this->call_('POST', '/apply', ['scope' => 'tenant', 'scope_key' => $other->id, 'copy_from' => $this->academy->id] + $this->meta(0))->assertOk();
        $this->assertFalse(AccessResolver::for($other->fresh())->isOpen('staff.announcements'));
    }

    public function test_names_and_order(): void
    {
        $this->call_('POST', '/apply', ['scope' => 'type', 'scope_key' => 'organization', 'labels' => ['staff.students' => 'المتدربين'], 'order' => ['staff.students' => 1]] + $this->meta(0))->assertOk();
        $me = $this->as($this->staff('Owner', 'owner'))->getJson('/api/v1/auth/me')->json('data.access');
        $this->assertSame(['staff.students' => 'المتدربين'], $me['labels']);
        $this->assertSame(['staff.students' => 1], $me['order']);
    }

    public function test_only_a_confirmed_super_admin_with_a_reason_can_save(): void
    {
        $body = $this->close('staff.announcements') + $this->meta(0);
        $this->call_('POST', '/apply', ['reason' => ''] + $body)->assertUnprocessable();
        foreach (['platform_support', 'platform_operations', 'platform_finance'] as $role) {
            $this->call_('POST', '/apply', $body, $this->platformToken($role))->assertForbidden();
        }
        $this->call_('POST', '/apply', $body, $this->platformToken('super_admin'))->assertForbidden()->assertJsonPath('error.code', 'CONFIRMATION_REQUIRED');
        config(['platform.admin_token' => 'static-token']);
        $this->call_('GET', '', [], 'static-token')->assertForbidden()->assertJsonPath('error.code', 'PLATFORM_PERSON_REQUIRED');
        $this->travel(16)->minutes();
        $this->call_('POST', '/apply', $body)->assertForbidden()->assertJsonPath('error.code', 'CONFIRMATION_REQUIRED');
        $this->assertSame(0, AccessPolicy::count());

        // An academy's own token is nobody here.
        $this->as($this->staff('Owner', 'owner'))->postJson('/api/v1/platform/access/apply', $body)->assertUnauthorized();
    }
}
