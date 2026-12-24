<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Jobs\SendNotificationEmail;
use App\Models\AccessPolicy;
use App\Models\Role;
use App\Models\Student;
use App\Models\StudentRegistrationRequest;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Support\Saudi\SaudiRules;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Student self-registration: Saudi input rules, opt-in directory, per-tenant requests, review, approval, login.
 */
class StudentRegistrationTest extends TestCase
{
    use RefreshDatabase;

    private const NATIONAL_ID = '1000000008';

    private function tenant(string $name, bool $accepts, string $type = 'organization'): array
    {
        $slug = 'reg-'.Str::lower(Str::random(6));
        $tenant = Tenant::create(['name' => $name, 'slug' => $slug, 'status' => 'active', 'type' => $type, 'accepts_registrations' => $accepts]);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        $db->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        $make = function (string $email, string $roleName) {
            $user = TenantUser::create(['name' => $email, 'email' => $email, 'password' => Hash::make('secret123'), 'type' => $roleName === 'student' ? 'student' : 'staff', 'status' => 'active']);
            $user->roles()->attach(Role::where('name', $roleName)->firstOrFail()->id);

            return TenantToken::createTokenFor($user)['plainTextToken'];
        };

        return [
            'tenant' => $tenant,
            'slug' => $slug,
            'adminToken' => $make("admin@{$slug}.test", 'center_admin'),
            'teacherToken' => $make("teacher@{$slug}.test", 'teacher'),
            'studentToken' => $make("student@{$slug}.test", 'student'),
        ];
    }

    private function payload(array $slugs, array $override = []): array
    {
        return array_merge([
            'full_name' => 'عبدالله محمد العتيبي',
            'national_id' => self::NATIONAL_ID,
            'region' => 'riyadh',
            'governorate' => 'الدرعية',
            'address' => 'حي النخيل، شارع الأمير سلطان',
            'education_stage' => 'secondary',
            'grade' => 2,
            'student_phone' => '0512345678',
            'guardian_name' => 'محمد سعد العتيبي',
            'guardian_phone' => '0555555555',
            'guardian_occupation' => 'موظف حكومي',
            'email' => '',
            'password' => 'Secret123',
            'password_confirmation' => 'Secret123',
            'tenants' => $slugs,
        ], $override);
    }

    private function as(array $env, string $key)
    {
        return $this->withHeaders(['X-Tenant-Slug' => $env['slug'], 'Authorization' => 'Bearer '.$env[$key]]);
    }

    /**
     * Guards against tests creating schemas/tables in a real database: the suite runs only on a local,
     * disposable PostgreSQL database whose name contains "_test" (ADR-011; TestCase refuses anything else).
     */
    public function test_the_test_suite_only_uses_a_local_disposable_postgres_database(): void
    {
        $this->assertSame('pgsql', config('database.default'));
        $this->assertSame('pgsql', config('database.connections.tenant.driver'));
        $this->assertStringContainsString('_test', (string) config('database.connections.pgsql.database'));
        $this->assertContains(config('database.connections.pgsql.host'), ['127.0.0.1', 'localhost', '::1']);
        $this->assertEmpty(config('database.connections.pgsql.url'));
        $this->assertEmpty(config('database.connections.tenant.url'));
    }

    public function test_saudi_rules(): void
    {
        $this->assertTrue(SaudiRules::isValidNationalId('1000000008'));
        $this->assertTrue(SaudiRules::isValidNationalId('2000000006'));
        $this->assertTrue(SaudiRules::isValidNationalId('١٠٠٠٠٠٠٠٠٨'.''), 'Arabic-Indic digits are normalised');
        $this->assertFalse(SaudiRules::isValidNationalId('1000000009'), 'bad checksum');
        $this->assertFalse(SaudiRules::isValidNationalId('3000000004'), 'must start with 1 or 2');
        $this->assertFalse(SaudiRules::isValidNationalId('100000008'), '10 digits');

        foreach (['0512345678', '512345678', '+966512345678', '966512345678', '00966512345678', '٠٥١٢٣٤٥٦٧٨', '051 234 5678'] as $form) {
            $this->assertSame('0512345678', SaudiRules::normalizeMobile($form), $form);
        }
        $this->assertNull(SaudiRules::normalizeMobile('0412345678'));
        $this->assertNull(SaudiRules::normalizeMobile('05123'));

        $this->assertSame('الصف الثاني الثانوي', SaudiRules::gradeLabel('secondary', 2));
        $this->assertTrue(SaudiRules::isValidGrade('primary', 6));
        $this->assertFalse(SaudiRules::isValidGrade('secondary', 4));
        $this->assertSame('••••••0008', SaudiRules::maskNationalId('1000000008'));
    }

    public function test_directory_lists_only_active_opted_in_tenants(): void
    {
        $open = $this->tenant('مركز النور', true);
        $this->tenant('مركز مغلق', false);

        $names = collect($this->getJson('/api/v1/public/registration/academies')->assertOk()->json('data.academies'))->pluck('slug');

        $this->assertContains($open['slug'], $names->all());
        $this->assertCount(1, $names);
        $this->getJson('/api/v1/public/registration/options')->assertOk()->assertJsonCount(13, 'data.regions')->assertJsonCount(3, 'data.stages');
    }

    /** A direct POST must not get past a page closed by the super admin, whatever the closure is for. */
    public function test_a_closed_registration_page_refuses_direct_requests(): void
    {
        $a = $this->tenant('مركز النور', true);
        $b = $this->tenant('أستاذ خالد', true, 'individual_teacher');
        $rule = fn (string $page = 'public.register') => ['pages' => [$page => ['state' => 'closed']]];
        $statuses = fn (string $phone, string $id) => collect($this->postJson('/api/v1/public/registration', $this->payload([$a['slug'], $b['slug']], ['student_phone' => $phone, 'national_id' => $id]))
            ->assertCreated()->json('data.results'))->pluck('status', 'slug')->all();
        $listed = fn () => collect($this->getJson('/api/v1/public/registration/academies')->assertOk()->json('data.academies'))->pluck('slug')->sort()->values()->all();
        $count = fn (array $env) => count($this->as($env, 'adminToken')->getJson('/api/v1/registration-requests')->assertOk()->json('data'));

        // One academy.
        $policy = AccessPolicy::create(['scope' => 'tenant', 'scope_key' => $a['tenant']->id, 'rules' => $rule(), 'version' => 1]);
        $this->assertSame([$b['slug']], $listed());
        $this->assertSame([$a['slug'] => 'unavailable', $b['slug'] => 'submitted'], $statuses('0512345678', '1000000008'));
        $this->getJson('/api/v1/public/registration/status?tenant='.$a['slug'].'&reference=REG-X&phone=0512345678')->assertForbidden()->assertJsonPath('error.code', 'PAGE_CLOSED');
        $this->getJson('/api/v1/public/academy/profile', ['X-Tenant-Slug' => $a['slug']])->assertOk()->assertJsonPath('data.accepts_registrations', false);
        $this->getJson('/api/v1/public/academy/profile', ['X-Tenant-Slug' => $b['slug']])->assertOk()->assertJsonPath('data.accepts_registrations', true);
        $policy->delete();

        // One account type.
        $policy = AccessPolicy::create(['scope' => 'type', 'scope_key' => 'individual_teacher', 'rules' => $rule(), 'version' => 1]);
        $this->assertSame([$a['slug']], $listed());
        $this->assertSame([$a['slug'] => 'submitted', $b['slug'] => 'unavailable'], $statuses('0512345679', '2000000006'));
        $policy->delete();

        // The inbox is closed: nobody could answer the request.
        $policy = AccessPolicy::create(['scope' => 'tenant', 'scope_key' => $a['tenant']->id, 'rules' => $rule('staff.registrations'), 'version' => 1]);
        $this->assertSame([$b['slug']], $listed());
        $policy->delete();

        // The whole platform.
        $policy = AccessPolicy::create(['scope' => 'platform', 'scope_key' => '*', 'rules' => $rule(), 'version' => 1]);
        app(TenantContext::class)->clear(); // left by the tenant requests above; a real request starts without one
        $this->postJson('/api/v1/public/registration', $this->payload([$a['slug']], ['student_phone' => '0512345670']))->assertForbidden()->assertJsonPath('error.code', 'PAGE_CLOSED');
        $policy->delete();

        $this->assertSame([1, 1], [$count($a), $count($b)]);
        $this->assertEqualsCanonicalizing([$a['slug'], $b['slug']], $listed());
    }

    /** The rules of every listed academy come in one query. */
    public function test_the_directory_reads_the_rules_once(): void
    {
        foreach (range(1, 3) as $i) {
            Tenant::create(['name' => "مركز {$i}", 'slug' => "reg-q-{$i}", 'status' => 'active', 'type' => 'organization', 'accepts_registrations' => true]);
        }
        AccessPolicy::create(['scope' => 'type', 'scope_key' => 'organization', 'rules' => ['pages' => ['staff.announcements' => ['state' => 'closed']]], 'version' => 1]);

        $rules = $features = 0;
        DB::listen(function ($query) use (&$rules, &$features) {
            $rules += (int) str_contains($query->sql, 'access_policies');
            $features += (int) str_contains($query->sql, 'tenant_features');
        });
        $this->getJson('/api/v1/public/registration/academies')->assertOk()->assertJsonCount(3, 'data.academies');
        $this->assertSame([1, 1], [$rules, $features]);
    }

    public function test_submit_creates_one_request_per_chosen_tenant_and_protects_the_national_id(): void
    {
        $a = $this->tenant('مركز النور', true);
        $b = $this->tenant('أستاذ خالد', true, 'individual_teacher');
        $closed = $this->tenant('مركز مغلق', false);

        $resp = $this->postJson('/api/v1/public/registration', $this->payload([$a['slug'], $b['slug'], $closed['slug'], 'no-such-tenant']))->assertCreated();
        $statuses = collect($resp->json('data.results'))->pluck('status', 'slug');

        $this->assertSame('submitted', $statuses[$a['slug']]);
        $this->assertSame('submitted', $statuses[$b['slug']]);
        $this->assertSame('unavailable', $statuses[$closed['slug']]);
        $this->assertSame('unavailable', $statuses['no-such-tenant']);

        $this->as($a, 'adminToken')->getJson('/api/v1/registration-requests')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.full_name', 'عبدالله محمد العتيبي')
            ->assertJsonPath('data.0.national_id_masked', '••••••0008')
            ->assertJsonPath('data.0.grade_label', 'الصف الثاني الثانوي')
            ->assertJsonPath('data.0.student_phone', '0512345678');

        // Closed tenant never received anything; tenant B's request is isolated from A's inbox.
        $this->as($closed, 'adminToken')->getJson('/api/v1/registration-requests')->assertOk()->assertJsonCount(0, 'data');

        // The ID is encrypted at rest and the password is hashed.
        app(TenantDatabaseManager::class)->configureConnection($a['tenant']);
        $raw = DB::connection('tenant')->table('student_registration_requests')->first();
        $this->assertStringNotContainsString(self::NATIONAL_ID, json_encode($raw));
        $this->assertTrue(Hash::check('Secret123', $raw->password_hash));
    }

    public function test_validation_rejects_bad_saudi_input(): void
    {
        $t = $this->tenant('مركز', true);
        $slugs = [$t['slug']];

        $cases = [
            ['national_id' => '1000000009'],
            ['student_phone' => '0412345678'],
            ['guardian_phone' => '0512345678'], // same as the student's
            ['region' => 'atlantis'],
            ['education_stage' => 'secondary', 'grade' => 4],
            ['password' => 'onlyletters', 'password_confirmation' => 'onlyletters'],
            ['password_confirmation' => 'Different123'],
            ['tenants' => []],
            ['full_name' => 'عبد'],
        ];
        foreach ($cases as $override) {
            $this->postJson('/api/v1/public/registration', $this->payload($slugs, $override))->assertStatus(422);
        }

        // Arabic-Indic digits and +966 are accepted and stored normalised.
        $this->postJson('/api/v1/public/registration', $this->payload($slugs, ['national_id' => '١٠٠٠٠٠٠٠٠٨', 'student_phone' => '+966512345678']))->assertCreated();
        $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->assertJsonPath('data.0.student_phone', '0512345678');
    }

    public function test_honeypot_creates_nothing(): void
    {
        $t = $this->tenant('مركز', true);
        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']], ['website' => 'http://spam']))->assertCreated();
        $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->assertJsonCount(0, 'data');
    }

    public function test_only_tenant_scope_reviewers_can_see_and_decide(): void
    {
        $t = $this->tenant('مركز', true);
        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']]))->assertCreated();

        $this->as($t, 'studentToken')->getJson('/api/v1/registration-requests')->assertForbidden();
        // withHeaders() is cumulative on the test case: drop the student's token before the anonymous call.
        $this->flushHeaders();
        $this->getJson('/api/v1/registration-requests', ['X-Tenant-Slug' => $t['slug']])->assertUnauthorized();
    }

    public function test_approval_creates_a_student_who_can_log_in_with_the_mobile_and_links_the_guardian(): void
    {
        $t = $this->tenant('مركز', true);
        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']], ['email' => 'abdullah@example.com']))->assertCreated();
        $id = $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->json('data.0.id');

        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/approve", ['note' => 'مرحبًا'])
            ->assertOk()->assertJsonPath('data.request.status', 'approved');

        // Any spelling of the mobile logs in with the password chosen at registration.
        foreach (['0512345678', '+966512345678', '٠٥١٢٣٤٥٦٧٨'] as $identifier) {
            $this->withHeaders(['X-Tenant-Slug' => $t['slug']])
                ->postJson('/api/v1/auth/login', ['identifier' => $identifier, 'password' => 'Secret123'])
                ->assertOk();
        }
        $this->withHeaders(['X-Tenant-Slug' => $t['slug']])
            ->postJson('/api/v1/auth/login', ['identifier' => '0512345678', 'password' => 'wrong-pass1'])->assertUnauthorized();

        app(TenantDatabaseManager::class)->configureConnection($t['tenant']);
        $student = Student::where('grade_level', 'الصف الثاني الثانوي')->firstOrFail();
        $this->assertSame(self::NATIONAL_ID, $student->national_id);
        $this->assertArrayNotHasKey('national_id', $student->toArray());
        $this->assertSame('riyadh', $student->region);
        $this->assertSame('محمد سعد العتيبي', $student->parents()->firstOrFail()->user->name);
        $this->assertSame('0555555555', $student->parents()->firstOrFail()->user->phone);

        // Deciding twice is refused.
        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/approve")->assertStatus(409);
        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/reject")->assertStatus(409);
    }

    public function test_rejection_is_final_and_clears_the_password_hash(): void
    {
        $t = $this->tenant('مركز', true);
        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']]))->assertCreated();
        $id = $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->json('data.0.id');

        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/reject", ['note' => 'غير مستوفٍ'])
            ->assertOk()->assertJsonPath('data.request.status', 'rejected');

        $this->assertSame('', StudentRegistrationRequest::findOrFail($id)->password_hash);
        $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests/pending-count')->assertJsonPath('data.pending', 0);
        $this->withHeaders(['X-Tenant-Slug' => $t['slug']])
            ->postJson('/api/v1/auth/login', ['identifier' => '0512345678', 'password' => 'Secret123'])->assertUnauthorized();
    }

    public function test_applicant_status_needs_the_reference_and_the_matching_mobile(): void
    {
        $t = $this->tenant('مركز', true);
        $ref = $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']]))->json('data.results.0.reference_code');

        $q = ['tenant' => $t['slug'], 'reference' => $ref];
        $this->getJson('/api/v1/public/registration/status?'.http_build_query($q + ['phone' => '+966512345678']))
            ->assertOk()->assertJsonPath('data.status', 'pending');
        $this->getJson('/api/v1/public/registration/status?'.http_build_query($q + ['phone' => '0599999999']))->assertNotFound();
        $this->getJson('/api/v1/public/registration/status?'.http_build_query(['tenant' => $t['slug'], 'reference' => 'REG-NOPE', 'phone' => '0512345678']))->assertNotFound();
    }

    /** The applicant is mailed when the request is received, and again when it is approved. */
    public function test_applicant_is_emailed_when_the_request_is_received_and_when_it_is_approved(): void
    {
        Bus::fake([SendNotificationEmail::class]);
        $t = $this->tenant('مركز', true);

        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']], ['email' => 'applicant@example.com']))->assertCreated();
        Bus::assertDispatched(SendNotificationEmail::class, fn (SendNotificationEmail $job) => $job->email === 'applicant@example.com' && $job->title === 'وصلنا طلب تسجيلك');

        $id = $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->json('data.0.id');
        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/approve")->assertOk();
        Bus::assertDispatched(SendNotificationEmail::class, fn (SendNotificationEmail $job) => $job->email === 'applicant@example.com' && $job->title === 'تمت الموافقة على طلبك');
    }

    /** A rejection is mailed too, and carries no reviewer note. */
    public function test_applicant_is_emailed_when_the_request_is_rejected_without_the_internal_note(): void
    {
        Bus::fake([SendNotificationEmail::class]);
        $t = $this->tenant('مركز', true);

        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']], ['email' => 'applicant@example.com']))->assertCreated();
        $id = $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->json('data.0.id');
        $this->as($t, 'adminToken')->postJson("/api/v1/registration-requests/{$id}/reject", ['note' => 'ملاحظة داخلية'])->assertOk();

        Bus::assertDispatched(SendNotificationEmail::class, fn (SendNotificationEmail $job) => $job->email === 'applicant@example.com' && $job->title === 'بخصوص طلب التسجيل');
        Bus::assertNotDispatched(SendNotificationEmail::class, fn (SendNotificationEmail $job) => str_contains($job->body.$job->title, 'ملاحظة داخلية'));
    }

    /** No address given: nothing can be mailed to the applicant, and the request is still stored. */
    public function test_no_applicant_email_is_sent_without_an_address(): void
    {
        Bus::fake([SendNotificationEmail::class]);
        $t = $this->tenant('مركز', true);

        $this->postJson('/api/v1/public/registration', $this->payload([$t['slug']]))->assertCreated();

        Bus::assertNotDispatched(SendNotificationEmail::class, fn (SendNotificationEmail $job) => $job->title === 'وصلنا طلب تسجيلك');
        $this->as($t, 'adminToken')->getJson('/api/v1/registration-requests')->assertJsonCount(1, 'data');
    }
}
