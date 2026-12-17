<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Communication\NotificationCatalog;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Exam;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subscription;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/** Forgot password, the new-device alert, and the timed reminder emails. */
class AccountEmailsTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private TenantUser $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create(['name' => 'أكاديمية النور', 'slug' => 'acc-'.uniqid(), 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$this->tenant->slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $this->user = TenantUser::create(['name' => 'سارة', 'email' => 'sara@example.com', 'password' => Hash::make('Oldpass123'), 'type' => 'student', 'status' => 'active']);
        $this->user->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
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

    private function api(string $uri, array $data, string $agent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0')
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'User-Agent' => $agent])->postJson('/api/v1'.$uri, $data);
    }

    public function test_forgot_password_mails_a_code_that_changes_the_password_and_signs_everyone_out(): void
    {
        TenantToken::createTokenFor($this->user);

        // An unknown address gets the same answer and no email.
        $this->api('/auth/password/forgot', ['email' => 'nobody@example.com'])->assertOk();
        $this->assertCount(0, $this->mails());

        $this->api('/auth/password/forgot', ['email' => 'SARA@example.com'])->assertOk();
        $this->assertCount(1, $this->mails());
        preg_match('/^(\d{6})\r?$/m', (string) $this->mails()[0]->getTextBody(), $m);

        $new = ['email' => 'sara@example.com', 'password' => 'Newpass123', 'password_confirmation' => 'Newpass123'];
        $this->api('/auth/password/reset', $new + ['code' => $m[1] === '000000' ? '111111' : '000000'])->assertStatus(422);
        $this->api('/auth/password/reset', $new + ['code' => $m[1]])->assertOk();

        $this->assertTrue(Hash::check('Newpass123', $this->user->fresh()->password));
        $this->assertSame(0, TenantToken::where('user_id', $this->user->id)->count());
        $this->assertStringContainsString('اتغيرت كلمة المرور', (string) $this->mails()[1]->getSubject());
        // Used once.
        $this->api('/auth/password/reset', $new + ['code' => $m[1]])->assertStatus(422);
    }

    public function test_only_a_sign_in_from_a_new_device_is_mailed(): void
    {
        $login = fn (string $device) => $this->api('/auth/login', ['identifier' => 'sara@example.com', 'password' => 'Oldpass123', 'device_id' => $device])->assertOk();

        $login('laptop');
        $login('laptop');
        $this->assertCount(0, $this->mails());

        $login('phone');
        $this->assertCount(1, $this->mails());
        $this->assertStringContainsString('دخول من جهاز جديد', (string) $this->mails()[0]->getSubject());
        $this->assertStringContainsString('/forgot-password?tenant='.$this->tenant->slug, (string) $this->mails()[0]->getTextBody());

        $login('phone');
        $this->assertCount(1, $this->mails());
    }

    public function test_class_exam_and_instalment_reminders_are_mailed_once(): void
    {
        $student = Student::create(['user_id' => $this->user->id, 'student_code' => 'S-1', 'status' => 'active']);
        $course = Course::create(['title' => 'رياضيات', 'status' => 'published']);
        $student->enrollments()->create(['course_id' => $course->id, 'status' => 'active', 'enrolled_at' => now()]);
        $class = SchoolClass::create(['name' => 'فصل ١', 'status' => 'active']);
        $class->students()->attach($student->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()]);
        ClassSession::create(['class_id' => $class->id, 'title' => 'حصة الجبر', 'starts_at' => now()->addHours(5), 'ends_at' => now()->addHours(6), 'status' => 'scheduled']);
        Exam::create(['course_id' => $course->id, 'title' => 'اختبار الجبر', 'status' => 'published', 'is_published' => true, 'opens_at' => now()->addHours(3), 'duration_minutes' => 30]);
        $package = Package::create(['name' => 'باقة الفصل', 'price' => 300, 'currency' => 'SAR', 'status' => 'active']);
        $subscription = Subscription::create(['student_id' => $student->id, 'package_id' => $package->id, 'status' => 'active', 'starts_at' => now()->subMonth(), 'ends_at' => now()->addMonths(2)]);
        Instalment::create(['student_id' => $student->id, 'package_id' => $package->id, 'subscription_id' => $subscription->id, 'sequence' => 2, 'total' => 3, 'amount' => 100, 'currency' => 'SAR', 'due_at' => now()->addDays(2), 'grace_days' => 3, 'status' => 'pending']);

        $this->artisan('lms:notify-scheduled')->assertSuccessful();

        $subjects = implode(' | ', array_map(fn (Email $m) => (string) $m->getSubject(), $this->mails()));
        foreach ([NotificationCatalog::SESSION_REMINDER, NotificationCatalog::EXAM_REMINDER, NotificationCatalog::INSTALMENT_DUE_SOON] as $event) {
            $this->assertStringContainsString(NotificationCatalog::all()[$event]['title'], $subjects);
        }

        $count = count($this->mails());
        $this->artisan('lms:notify-scheduled')->assertSuccessful();
        $this->assertCount($count, $this->mails());
    }
}
