<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Identity\Otp\HttpOtpSender;
use App\Domain\Identity\Otp\OtpSender;
use App\Domain\Identity\Otp\OtpSendResult;
use App\Models\ClassSession;
use App\Models\ParentProfile;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantDatabaseManager;
use App\Tenancy\TenantRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * ADR-003 / G-11: one verified phone, linked to users in several organizations only by invitation + OTP.
 * The security cases the ADR requires: a token from tenant A is rejected in B, a link without acceptance gives no
 * access, revoking is immediate and local, OTP guesses are limited, and an organization sees only its own links.
 */
class GlobalIdentityWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '0501234567';

    /** @var array<string, Tenant> */
    private array $tenants = [];

    private object $sender;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        // Captures the code instead of sending it, so the test plays the person reading WhatsApp.
        $this->sender = new class implements OtpSender
        {
            public ?string $lastCode = null;

            public function send(string $phone, string $code, array $context = []): OtpSendResult
            {
                $this->lastCode = $code;

                return OtpSendResult::sent();
            }
        };
        $this->app->instance(OtpSender::class, $this->sender);

        $this->makeTenant('alpha');
        $this->makeTenant('beta');
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_feature_is_closed_by_default(): void
    {
        config(['identity.enabled' => false]);

        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertNotFound();
        $this->getJson('/api/v1/identity/workspaces')->assertNotFound();
        $this->withHeaders($this->admin('alpha'))->getJson('/api/v1/identity/links')->assertNotFound();
        $this->getJson('/api/v1/public/config')->assertOk()->assertJsonPath('data.identity_enabled', false);
    }

    public function test_full_flow_token_isolation_revoke_and_visibility(): void
    {
        config(['identity.enabled' => true]);
        $teacherA = $this->teacher('alpha', self::PHONE);
        $teacherB = $this->teacher('beta', self::PHONE);

        $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $teacherA->id])->assertCreated();
        $this->withHeaders($this->admin('beta'))->postJson('/api/v1/identity/links', ['user_id' => $teacherB->id])->assertCreated();
        $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $teacherA->id])->assertStatus(409);

        $session = $this->signIn();

        // A link that was not accepted gives no access.
        $invitations = $this->withHeaders($session)->getJson('/api/v1/identity/invitations')->assertOk()->json('data.invitations');
        $this->assertCount(2, $invitations);
        $this->withHeaders($session)->getJson('/api/v1/identity/workspaces')->assertOk()->assertJsonCount(0, 'data.workspaces');
        $this->withHeaders($session)->postJson('/api/v1/identity/workspaces/'.$invitations[0]['id'].'/token')->assertNotFound();

        foreach ($invitations as $invitation) {
            $this->withHeaders($session)->postJson('/api/v1/identity/invitations/'.$invitation['id'].'/accept')->assertOk();
        }
        $workspaces = $this->withHeaders($session)->getJson('/api/v1/identity/workspaces')->assertOk()->json('data.workspaces');
        $this->assertCount(2, $workspaces);

        $byTenant = collect($workspaces)->keyBy(fn ($w) => $w['tenant']['slug']);
        $tokenA = $this->withHeaders($session)->postJson('/api/v1/identity/workspaces/'.$byTenant['alpha']['id'].'/token')->assertOk()->json('data.token');
        $tokenB = $this->withHeaders($session)->postJson('/api/v1/identity/workspaces/'.$byTenant['beta']['id'].'/token')->assertOk()->json('data.token');

        $this->withHeaders(['X-Tenant-Slug' => 'alpha', 'Authorization' => "Bearer {$tokenA}"])->getJson('/api/v1/auth/me')->assertOk();
        // A token for tenant A means nothing in tenant B.
        $this->withHeaders(['X-Tenant-Slug' => 'beta', 'Authorization' => "Bearer {$tokenA}"])->getJson('/api/v1/auth/me')->assertUnauthorized();
        // The identity session itself opens no tenant route.
        $this->withHeaders(['X-Tenant-Slug' => 'alpha'] + $session)->getJson('/api/v1/auth/me')->assertUnauthorized();

        // Visibility: alpha sees its own link and nothing about beta.
        $alphaLinks = $this->withHeaders($this->admin('alpha'))->getJson('/api/v1/identity/links')->assertOk();
        $alphaLinks->assertJsonCount(1, 'data.links');
        $this->assertStringNotContainsString('beta', $alphaLinks->getContent());

        // Revoking in alpha is immediate and leaves beta alone.
        $linkId = $alphaLinks->json('data.links.0.id');
        $this->withHeaders($this->admin('alpha'))->deleteJson("/api/v1/identity/links/{$linkId}")->assertOk();
        $this->withHeaders(['X-Tenant-Slug' => 'alpha', 'Authorization' => "Bearer {$tokenA}"])->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->withHeaders(['X-Tenant-Slug' => 'beta', 'Authorization' => "Bearer {$tokenB}"])->getJson('/api/v1/auth/me')->assertOk();
        $this->withHeaders($session)->postJson('/api/v1/identity/workspaces/'.$byTenant['alpha']['id'].'/token')->assertNotFound();
        $this->withHeaders($session)->getJson('/api/v1/identity/workspaces')->assertJsonCount(1, 'data.workspaces');
    }

    public function test_otp_is_single_use_and_guesses_are_limited(): void
    {
        config(['identity.enabled' => true]);

        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(202);
        $code = $this->sender->lastCode;
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        $this->assertDatabaseMissing('identity_otps', ['code_hash' => $code]); // only a keyed hash is stored

        $wrong = $code === '000000' ? '111111' : '000000';
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $wrong])->assertStatus(422);
        }
        // After the allowed guesses even the right code is refused.
        $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $code])->assertStatus(422);

        $this->travel(2)->minutes();
        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(202);
        $fresh = $this->sender->lastCode;
        $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $fresh])->assertOk();
        $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $fresh])->assertStatus(422); // single use
    }

    public function test_code_expires_and_resend_is_throttled(): void
    {
        config(['identity.enabled' => true]);

        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(202);
        $first = $this->sender->lastCode;
        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(202);
        $this->assertSame($first, $this->sender->lastCode); // cooldown: no second code was issued

        $this->travel(6)->minutes();
        $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $first])->assertStatus(422);
    }

    public function test_unconfigured_gateway_issues_no_usable_code(): void
    {
        config(['identity.enabled' => true]);
        $this->app->bind(OtpSender::class, fn () => new HttpOtpSender('', ''));

        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(503);
        $this->assertDatabaseMissing('identity_otps', ['consumed_at' => null]);
    }

    public function test_invitation_needs_permission_a_phone_and_an_unambiguous_number(): void
    {
        config(['identity.enabled' => true]);
        $teacher = $this->teacher('alpha', self::PHONE);

        // A teacher cannot invite people.
        $this->withHeaders($this->userHeaders('alpha', $teacher))->postJson('/api/v1/identity/links', ['user_id' => $teacher->id])->assertForbidden();

        $noPhone = $this->teacher('alpha', null, 'nophone@alpha.test');
        $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $noPhone->id])
            ->assertStatus(422)->assertJsonPath('error.code', 'PHONE_REQUIRED');

        $this->teacher('alpha', self::PHONE, 'twin@alpha.test'); // AUD-11: same number, second account
        $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $teacher->id])
            ->assertStatus(422)->assertJsonPath('error.code', 'PHONE_AMBIGUOUS');
    }

    public function test_changed_phone_breaks_the_link(): void
    {
        config(['identity.enabled' => true]);
        $teacher = $this->teacher('alpha', self::PHONE);
        $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $teacher->id])->assertCreated();
        $session = $this->signIn();
        $invitation = $this->withHeaders($session)->getJson('/api/v1/identity/invitations')->json('data.invitations.0.id');
        $this->withHeaders($session)->postJson("/api/v1/identity/invitations/{$invitation}/accept")->assertOk();

        $this->inTenant('alpha', fn () => $teacher->update(['phone' => '0559999999']));

        $this->withHeaders($session)->postJson("/api/v1/identity/workspaces/{$invitation}/token")
            ->assertForbidden()->assertJsonPath('error.code', 'LINK_PHONE_MISMATCH');
    }

    public function test_unified_schedule_merges_staff_sessions_across_organizations(): void
    {
        config(['identity.enabled' => true]);
        foreach (['alpha', 'beta'] as $slug) {
            $teacher = $this->teacher($slug, self::PHONE);
            $this->inTenant($slug, function () use ($teacher, $slug) {
                $staff = Staff::where('user_id', $teacher->id)->firstOrFail();
                $class = SchoolClass::create(['teacher_staff_id' => $staff->id, 'name' => "فصل {$slug}", 'code' => strtoupper($slug), 'status' => 'active']);
                ClassSession::create(['class_id' => $class->id, 'title' => "حصة {$slug}", 'starts_at' => now()->addDays($slug === 'alpha' ? 2 : 1), 'ends_at' => now()->addDays(2)->addHour(), 'status' => 'scheduled']);
            });
            $this->withHeaders($this->admin($slug))->postJson('/api/v1/identity/links', ['user_id' => $teacher->id])->assertCreated();
        }
        $session = $this->signIn();
        foreach ($this->withHeaders($session)->getJson('/api/v1/identity/invitations')->json('data.invitations') as $i) {
            $this->withHeaders($session)->postJson("/api/v1/identity/invitations/{$i['id']}/accept")->assertOk();
        }

        $rows = $this->withHeaders($session)->getJson('/api/v1/identity/schedule')->assertOk()->json('data.sessions');
        $this->assertSame(['حصة beta', 'حصة alpha'], array_column($rows, 'title')); // beta is earlier
        $this->assertSame(['beta', 'alpha'], array_column(array_column($rows, 'tenant'), 'slug'));
    }

    public function test_students_and_parents_are_in_scope(): void
    {
        config(['identity.enabled' => true]);
        $teacher = $this->teacher('alpha', '0507777777');

        [$student, $parent] = $this->inTenant('alpha', function () use ($teacher) {
            $mk = fn (string $role, string $email, string $phone) => tap(TenantUser::create([
                'name' => $role, 'email' => $email, 'phone' => $phone, 'password' => Hash::make('x12345678'), 'type' => $role, 'status' => 'active',
            ]), fn ($u) => $u->roles()->attach(Role::where('name', $role)->firstOrFail()->id));

            $student = $mk('student', 's@alpha.test', self::PHONE);
            $studentRow = Student::create(['user_id' => $student->id, 'student_code' => 'S-9', 'status' => 'active']);
            $parent = $mk('parent', 'p@alpha.test', '0508888888');
            ParentProfile::create(['user_id' => $parent->id, 'status' => 'active']);

            $staff = Staff::where('user_id', $teacher->id)->firstOrFail();
            $class = SchoolClass::create(['teacher_staff_id' => $staff->id, 'name' => 'فصل الطالب', 'code' => 'STU', 'status' => 'active']);
            $class->students()->attach($studentRow->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'mode' => 'both', 'enrolled_at' => now()]);
            ClassSession::create(['class_id' => $class->id, 'title' => 'حصة الطالب', 'starts_at' => now()->addDay(), 'ends_at' => now()->addDay()->addHour(), 'status' => 'scheduled']);

            return [$student, $parent];
        });

        $personas = [];
        foreach ([$student, $parent] as $user) {
            $res = $this->withHeaders($this->admin('alpha'))->postJson('/api/v1/identity/links', ['user_id' => $user->id])->assertCreated();
            $personas[] = $res->json('data.link.persona');
        }
        $this->assertSame(['student', 'parent'], $personas);

        // The student signs in with their own phone, accepts, and sees their sessions; the parent's phone is a different identity.
        $session = $this->signIn();
        $invite = $this->withHeaders($session)->getJson('/api/v1/identity/invitations')->assertOk()->assertJsonCount(1, 'data.invitations')->json('data.invitations.0');
        $this->assertSame('student', $invite['persona']);
        $this->withHeaders($session)->postJson("/api/v1/identity/invitations/{$invite['id']}/accept")->assertOk();

        $this->withHeaders($session)->postJson("/api/v1/identity/workspaces/{$invite['id']}/token")->assertOk()->assertJsonPath('data.experience', 'student');
        $this->withHeaders($session)->getJson('/api/v1/identity/schedule')->assertOk()->assertJsonPath('data.sessions.0.title', 'حصة الطالب');
    }

    // ---------------------------------------------------------------- helpers

    /** @return array<string, string> Authorization header of a signed-in identity session */
    private function signIn(): array
    {
        $this->postJson('/api/v1/identity/otp/request', ['phone' => self::PHONE])->assertStatus(202);
        $token = $this->postJson('/api/v1/identity/otp/verify', ['phone' => self::PHONE, 'code' => $this->sender->lastCode])
            ->assertOk()->json('data.token');

        return ['Authorization' => "Bearer {$token}"];
    }

    private function makeTenant(string $slug): void
    {
        $tenant = Tenant::create(['name' => "Org {$slug}", 'slug' => $slug, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => "ident_{$slug}_".uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => "{$slug}.localhost", 'active' => true]);
        $manager = app(TenantDatabaseManager::class);
        $manager->migrateTenant($tenant);
        $this->tenants[$slug] = $tenant;
        $this->inTenant($slug, fn () => app(RoleSynchronizer::class)->sync(null, 'organization'));
    }

    private function inTenant(string $slug, callable $callback): mixed
    {
        return app(TenantRunner::class)->run($this->tenants[$slug], $callback);
    }

    /** @return array<string, string> */
    private function admin(string $slug): array
    {
        $user = $this->inTenant($slug, function () use ($slug) {
            $user = TenantUser::firstOrCreate(['email' => "admin@{$slug}.test"], ['name' => 'admin', 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active']);
            if (! $user->roles()->exists()) {
                $user->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);
                Staff::create(['user_id' => $user->id, 'staff_type' => 'admin', 'status' => 'active']);
            }

            return $user;
        });

        return $this->userHeaders($slug, $user);
    }

    /** @return array<string, string> */
    private function userHeaders(string $slug, TenantUser $user): array
    {
        $token = $this->inTenant($slug, fn () => TenantToken::createTokenFor($user)['plainTextToken']);

        return ['X-Tenant-Slug' => $slug, 'Authorization' => "Bearer {$token}"];
    }

    private function teacher(string $slug, ?string $phone, ?string $email = null): TenantUser
    {
        return $this->inTenant($slug, function () use ($slug, $phone, $email) {
            $user = TenantUser::create(['name' => "teacher {$slug}", 'email' => $email ?? "teacher@{$slug}.test", 'phone' => $phone, 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active']);
            $user->roles()->attach(Role::where('name', 'teacher')->firstOrFail()->id);
            Staff::create(['user_id' => $user->id, 'staff_type' => 'teacher', 'status' => 'active']);

            return $user;
        });
    }
}
