<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\OrganizationApplication;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * Sign-up email proof (mailed code, then a token on the sign-up request) and the account emails.
 * Mail goes to the `array` transport with a sync queue, so the real templates are rendered here.
 */
class EmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['platform.email_verification' => true]);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    /** @return list<Email> */
    private function mails(): array
    {
        return app('mailer')->getSymfonyTransport()->messages()
            ->map(fn ($sent) => $sent->getOriginalMessage())->values()->all();
    }

    private function lastMail(): Email
    {
        $mails = $this->mails();
        $this->assertNotEmpty($mails, 'no email was sent');

        return end($mails);
    }

    private function requestCode(string $email): string
    {
        $this->postJson('/api/v1/public/email-verification/send', ['email' => $email])->assertOk();
        preg_match('/^(\d{6})\r?$/m', (string) $this->lastMail()->getTextBody(), $m);
        $this->assertNotEmpty($m, 'the code is in the email');

        return $m[1];
    }

    private function tokenFor(string $email): string
    {
        return $this->postJson('/api/v1/public/email-verification/confirm', ['email' => $email, 'code' => $this->requestCode($email)])
            ->assertOk()->json('data.email_token');
    }

    private function makeTenant(string $type): Tenant
    {
        $tenant = Tenant::create([
            'name' => 'أكاديمية النور', 'slug' => 'mail-'.uniqid(), 'type' => $type,
            'status' => 'active', 'accepts_registrations' => true, 'seat_quota' => 50,
        ]);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$tenant->slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        $db->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync(config("tenant_profiles.types.{$type}.roles"), $type);

        return $tenant;
    }

    private function adminToken(string $email = 'admin@mail.test'): string
    {
        $admin = TenantUser::create(['name' => 'Admin', 'email' => $email, 'password' => Hash::make('secret123'), 'type' => 'staff', 'status' => 'active']);
        $admin->roles()->attach(Role::where('name', 'center_admin')->firstOrFail()->id);

        return TenantToken::createTokenFor($admin)['plainTextToken'];
    }

    public function test_code_email_is_branded_and_a_correct_code_returns_a_token(): void
    {
        $code = $this->requestCode('New.Person@example.com');
        $mail = $this->lastMail();

        $this->assertSame('new.person@example.com', $mail->getTo()[0]->getAddress());
        $this->assertStringContainsString('cid:', (string) $mail->getHtmlBody(), 'the logo is embedded');
        $this->assertStringContainsString($code, (string) $mail->getHtmlBody());
        $this->assertStringNotContainsString($code, (string) $mail->getSubject());

        $this->postJson('/api/v1/public/email-verification/confirm', ['email' => 'new.person@example.com', 'code' => $code === '000000' ? '111111' : '000000'])
            ->assertStatus(422)->assertJsonPath('error.code', 'INVALID_CODE');
        $this->assertNotEmpty($this->postJson('/api/v1/public/email-verification/confirm', ['email' => 'new.person@example.com', 'code' => $code])
            ->assertOk()->json('data.email_token'));
        // One code, one token.
        $this->postJson('/api/v1/public/email-verification/confirm', ['email' => 'new.person@example.com', 'code' => $code])->assertStatus(422);
    }

    public function test_code_is_dropped_after_five_wrong_tries_and_resend_has_a_cooldown(): void
    {
        $code = $this->requestCode('a@example.com');
        $this->postJson('/api/v1/public/email-verification/send', ['email' => 'a@example.com'])
            ->assertStatus(429)->assertJsonPath('error.code', 'CODE_RECENTLY_SENT');

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/public/email-verification/confirm', ['email' => 'a@example.com', 'code' => $code === '000000' ? '111111' : '000000'])->assertStatus(422);
        }
        $this->postJson('/api/v1/public/email-verification/confirm', ['email' => 'a@example.com', 'code' => $code])->assertStatus(422);
    }

    public function test_learner_signup_needs_the_proof_then_sends_a_welcome_and_login_sends_nothing(): void
    {
        $tenant = $this->makeTenant('content_creator');
        $payload = [
            'name' => 'Laila Hassan', 'email' => 'laila@example.com', 'country' => 'EG',
            'password' => 'Secret1234', 'password_confirmation' => 'Secret1234', 'device_id' => 'd1',
        ];
        $signup = fn (array $extra = []) => $this->withHeaders(['X-Tenant-Slug' => $tenant->slug])
            ->postJson('/api/v1/public/learners/signup', $payload + $extra);

        $signup()->assertStatus(422)->assertJsonStructure(['error' => ['details' => ['email_token']]]);
        $signup(['email_token' => $this->tokenFor('someone.else@example.com')])->assertStatus(422);

        $signup(['email_token' => $this->tokenFor('laila@example.com')])->assertStatus(201);
        $welcome = $this->lastMail();
        $this->assertStringContainsString('أهلاً بيك', (string) $welcome->getSubject());
        $this->assertStringContainsString('/login?tenant='.$tenant->slug, (string) $welcome->getTextBody());
        $this->assertStringNotContainsString('Secret1234', (string) $welcome->getHtmlBody());

        $count = count($this->mails());
        $this->withHeaders(['X-Tenant-Slug' => $tenant->slug])
            ->postJson('/api/v1/auth/login', ['identifier' => 'laila@example.com', 'password' => 'Secret1234', 'device_id' => 'd1'])->assertOk();
        $this->assertCount($count, $this->mails());
    }

    public function test_organization_application_needs_the_proof_and_mails_a_tracking_link(): void
    {
        $payload = [
            'school_name' => 'مركز التفوق', 'slug' => 'mail-center', 'type' => 'organization',
            'admin_name' => 'أحمد علي', 'admin_email' => 'owner@center.test', 'password' => 'Secret1234',
        ];

        $this->postJson('/api/v1/public/register-school', $payload)->assertStatus(422);
        $this->assertSame(0, OrganizationApplication::count());

        $this->postJson('/api/v1/public/register-school', $payload + ['email_token' => $this->tokenFor('owner@center.test')])->assertStatus(202);

        $mail = $this->lastMail();
        $this->assertSame('owner@center.test', $mail->getTo()[0]->getAddress());
        $this->assertStringContainsString('/register-school/status?slug=mail-center&code=', (string) $mail->getTextBody());
    }

    public function test_student_request_is_mailed_on_receipt_and_on_approval(): void
    {
        $tenant = $this->makeTenant('organization');
        $token = $this->adminToken();
        $payload = [
            'full_name' => 'عبدالله محمد العتيبي', 'national_id' => '1000000008', 'region' => 'riyadh',
            'governorate' => 'الدرعية', 'address' => 'حي النخيل، شارع الأمير', 'education_stage' => 'secondary', 'grade' => 2,
            'student_phone' => '0512345678', 'guardian_name' => 'محمد سعد العتيبي', 'guardian_phone' => '0555555555',
            'password' => 'Secret123', 'password_confirmation' => 'Secret123', 'tenants' => [$tenant->slug],
        ];

        // With the proof on, the address is mandatory.
        $this->postJson('/api/v1/public/registration', $payload)->assertStatus(422)->assertJsonStructure(['error' => ['details' => ['email']]]);

        $payload['email'] = 'student@example.com';
        $this->postJson('/api/v1/public/registration', $payload + ['email_token' => $this->tokenFor('student@example.com')])->assertStatus(201);
        $received = $this->lastMail();
        $this->assertStringContainsString('وصلنا طلب تسجيلك', (string) $received->getSubject());
        $this->assertStringContainsString('REG-', (string) $received->getTextBody());

        $admin = ['X-Tenant-Slug' => $tenant->slug, 'Authorization' => 'Bearer '.$token];
        $id = $this->withHeaders($admin)->getJson('/api/v1/registration-requests')->assertOk()->json('data.0.id');
        $this->withHeaders($admin)->postJson("/api/v1/registration-requests/{$id}/approve")->assertOk();

        $approved = $this->lastMail();
        $this->assertSame('student@example.com', $approved->getTo()[0]->getAddress());
        $this->assertStringContainsString('تمت الموافقة', (string) $approved->getSubject());
    }

    public function test_an_account_created_by_an_administrator_gets_a_welcome_without_the_password(): void
    {
        $tenant = $this->makeTenant('organization');
        $token = $this->adminToken();

        $this->withHeaders(['X-Tenant-Slug' => $tenant->slug, 'Authorization' => 'Bearer '.$token])
            ->postJson('/api/v1/staff', ['name' => 'أستاذ كريم', 'email' => 'teacher@example.com', 'password' => 'Hidden-pass-1', 'staff_type' => 'teacher'])
            ->assertStatus(201);

        $mail = $this->lastMail();
        $this->assertSame('teacher@example.com', $mail->getTo()[0]->getAddress());
        $this->assertStringNotContainsString('Hidden-pass-1', (string) $mail->getHtmlBody().$mail->getTextBody());
    }

    public function test_production_with_a_mailer_that_delivers_nothing_refuses_instead_of_pretending(): void
    {
        $this->app['env'] = 'production';
        config(['mail.default' => 'log']);

        $this->postJson('/api/v1/public/email-verification/send', ['email' => 'someone@example.com'])
            ->assertStatus(503)->assertJsonPath('error.code', 'EMAIL_SEND_FAILED');
    }

    public function test_mail_test_command_sends_through_the_configured_mailer(): void
    {
        $this->artisan('lms:mail:test', ['email' => 'probe@example.com'])->assertSuccessful();

        $this->assertSame('probe@example.com', $this->lastMail()->getTo()[0]->getAddress());
    }

    public function test_config_check_fails_on_a_log_mailer_while_sign_up_needs_a_code(): void
    {
        config(['mail.default' => 'log', 'platform.email_verification' => true]);
        $this->artisan('lms:config:check')->expectsOutputToContain('Mail: log')->assertFailed();
    }
}
