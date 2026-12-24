<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Communication\Channels\MessagingManager;
use App\Domain\Communication\Channels\WaapiMessagingChannel;
use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Domain\Integrations\Waapi\WaapiClient;
use App\Jobs\SendWhatsAppMessage;
use App\Models\PlatformSetting;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantSetting;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Models\WhatsAppMessageLog;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class WaapiIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected TenantUser $admin;

    protected TenantUser $teacher;

    protected Student $student;

    protected string $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        $dbManager = app(TenantDatabaseManager::class);
        $context = app(TenantContext::class);

        $this->tenant = Tenant::create([
            'name' => 'أكاديمية WAAPI',
            'slug' => 'waapi-'.uniqid(),
            'type' => 'organization',
            'organization_kind' => 'school',
            'status' => 'active',
        ]);
        TenantDatabase::create([
            'tenant_id' => $this->tenant->id,
            'connection_identifier' => 'tenant_'.$this->tenant->slug,
            'status' => 'ready',
        ]);

        $dbManager->migrateTenant($this->tenant);
        $context->setTenant($this->tenant);
        $dbManager->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $this->admin = TenantUser::create([
            'name' => 'مدير الأكاديمية',
            'email' => 'admin.waapi@test.local',
            'phone' => '0501112233',
            'password' => 'Pass12345!',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $this->admin->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);
        $this->adminToken = TenantToken::createTokenFor($this->admin)['plainTextToken'];

        $this->teacher = TenantUser::create([
            'name' => 'الأستاذ أحمد',
            'email' => 'teacher.waapi@test.local',
            'phone' => '01012345678',
            'password' => 'Pass12345!',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $this->teacher->roles()->attach(Role::where('name', 'teacher')->firstOrFail()->id);
        Staff::create([
            'user_id' => $this->teacher->id,
            'staff_type' => 'teacher',
        ]);

        $studentUser = TenantUser::create([
            'name' => 'الطالب علي',
            'email' => 'student.waapi@test.local',
            'phone' => '01122334455',
            'password' => 'Pass12345!',
            'type' => 'student',
            'status' => 'active',
        ]);
        $studentUser->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        $this->student = Student::create([
            'user_id' => $studentUser->id,
            'student_code' => 'STU-WA-99',
            'status' => 'active',
        ]);
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function adminHeaders(): array
    {
        return [
            'Authorization' => 'Bearer '.$this->adminToken,
            'X-Tenant-Slug' => $this->tenant->slug,
        ];
    }

    public function test_normalize_phone_converts_saudi_egyptian_and_international_numbers(): void
    {
        $this->assertSame('966501234567', WaapiClient::normalizePhone('0501234567'));
        $this->assertSame('966501234567', WaapiClient::normalizePhone('+966 50 123 4567'));
        $this->assertSame('201012345678', WaapiClient::normalizePhone('01012345678'));
        $this->assertSame('201212345678', WaapiClient::normalizePhone('012-1234-5678'));
        $this->assertSame('201012345678', WaapiClient::normalizePhone('00201012345678'));
        $this->assertSame('447911123456', WaapiClient::normalizePhone('+44 7911 123456'));
    }

    public function test_update_settings_rejects_private_and_metadata_urls(): void
    {
        $this->putJson('/api/v1/integrations/waapi/settings', [
            'base_url' => 'http://127.0.0.1/api',
        ], $this->adminHeaders())->assertStatus(422);

        $this->putJson('/api/v1/integrations/waapi/settings', [
            'base_url' => 'http://169.254.169.254/latest',
        ], $this->adminHeaders())->assertStatus(422);
    }

    public function test_saving_auth_key_encrypts_masks_and_auto_enables_waapi(): void
    {
        $res = $this->putJson('/api/v1/integrations/waapi/settings', [
            'auth_key' => 'secret_waapi_key_9876',
        ], $this->adminHeaders());

        $res->assertOk()
            ->assertJsonPath('data.waapi.configured', true)
            ->assertJsonPath('data.waapi.enabled', true)
            ->assertJsonPath('data.waapi.has_auth_key', true);

        $masked = (string) $res->json('data.waapi.auth_key_masked');
        $this->assertStringNotContainsString('secret_waapi_key_9876', $masked);
        $this->assertStringEndsWith('9876', $masked);

        $rawStored = TenantSetting::getValue(TenantSetting::WAAPI_AUTH_KEY);
        $this->assertNotSame('secret_waapi_key_9876', $rawStored);
    }

    public function test_staff_notification_queues_and_sends_arabic_text_via_waapi_without_meta(): void
    {
        Queue::fake();
        TenantSetting::setValue(TenantSetting::WHATSAPP_ENABLED, false);

        $this->putJson('/api/v1/integrations/waapi/settings', [
            'auth_key' => 'auto_key_1234',
        ], $this->adminHeaders())->assertOk();

        app(NotificationService::class)->send(
            NotificationCatalog::PAYMENT_SUBMITTED,
            [$this->teacher],
            ['student' => 'طالب تجريبي', 'package' => 'باقة العلوم']
        );

        Queue::assertPushed(SendWhatsAppMessage::class, function (SendWhatsAppMessage $job) {
            return $job->phone === '01012345678'
                && $job->eventKey === NotificationCatalog::PAYMENT_SUBMITTED
                && str_contains((string) $job->renderedMessage, 'طلب دفع جديد')
                && str_contains((string) $job->renderedMessage, 'باقة العلوم');
        });

        Http::fake([
            'https://waapi.octopusteam.net/api/send-message' => Http::response(['data' => ['id' => 'msg-auto-1']], 200),
            'https://waapi.octopusteam.net/api/create-message' => Http::response(['data' => ['id' => 'msg-app-1']], 200),
        ]);

        $autoChannel = app(MessagingManager::class)->channel();
        $this->assertInstanceOf(WaapiMessagingChannel::class, $autoChannel);

        $autoResult = $autoChannel->sendTemplate(
            to: '01012345678',
            templateName: NotificationCatalog::PAYMENT_SUBMITTED,
            parameters: ['student' => 'طالب تجريبي', 'package' => 'باقة العلوم'],
            context: [
                'tenant_id' => $this->tenant->id,
                'user_id' => $this->teacher->id,
                'event_key' => NotificationCatalog::PAYMENT_SUBMITTED,
                'rendered_message' => "طلب دفع جديد\nأرسل طالب تجريبي طلب دفع لباقة «باقة العلوم».",
            ]
        );
        $this->assertTrue($autoResult->successful);

        Http::assertSent(function (Request $req) {
            return str_ends_with($req->url(), '/send-message')
                && $req->data()['to'] === '201012345678'
                && $req->data()['type'] === 'text'
                && str_contains($req->data()['message'], 'باقة العلوم');
        });

        $this->putJson('/api/v1/integrations/waapi/settings', [
            'app_key' => 'my_app_key_5678',
        ], $this->adminHeaders())->assertOk();

        $appChannel = app(MessagingManager::class)->channel();
        $appResult = $appChannel->sendTemplate(
            to: '0501234567',
            templateName: NotificationCatalog::PAYMENT_SUBMITTED,
            parameters: [],
            context: [
                'tenant_id' => $this->tenant->id,
                'user_id' => $this->teacher->id,
                'event_key' => NotificationCatalog::PAYMENT_SUBMITTED,
                'rendered_message' => 'رسالة نصية للمعلم',
            ]
        );
        $this->assertTrue($appResult->successful);

        Http::assertSent(function (Request $req) {
            return str_ends_with($req->url(), '/create-message')
                && $req->data()['to'] === '966501234567'
                && $req->data()['type'] === 'text'
                && $req->data()['message'] === 'رسالة نصية للمعلم'
                && $req->data()['appkey'] === 'my_app_key_5678';
        });

        $this->assertSame(2, WhatsAppMessageLog::count());
        $log = WhatsAppMessageLog::where('recipient_phone', '201012345678')->first();
        $this->assertNotNull($log);
        $this->assertStringContainsString('باقة العلوم', (string) ($log->parameters['message'] ?? ''));
    }

    public function test_platform_waapi_settings_send_and_tenant_fallback(): void
    {
        config(['platform.admin_token' => 'test-platform-token-xyz']);
        $platformHeaders = ['Authorization' => 'Bearer test-platform-token-xyz'];

        // SSRF blocked
        $this->putJson('/api/v1/platform/waapi/settings', [
            'base_url' => 'http://127.0.0.1/api',
        ], $platformHeaders)->assertStatus(422);

        // Save platform auth_key -> auto-enabled & encrypted
        $saveRes = $this->putJson('/api/v1/platform/waapi/settings', [
            'auth_key' => 'platform_shared_key_4321',
        ], $platformHeaders);
        $saveRes->assertOk()
            ->assertJsonPath('data.waapi.configured', true)
            ->assertJsonPath('data.waapi.enabled', true);

        $this->assertNotSame('platform_shared_key_4321', PlatformSetting::getValue(PlatformSetting::WAAPI_AUTH_KEY));

        // Tenant has NO own WAAPI key -> falls back to platform shared account
        TenantSetting::setValue(TenantSetting::WAAPI_AUTH_KEY, null);
        TenantSetting::setValue(TenantSetting::WAAPI_ENABLED, false);
        $statusRes = $this->getJson('/api/v1/integrations/waapi/settings', $this->adminHeaders())->assertOk();
        $statusRes->assertJsonPath('data.waapi.using_platform_account', true)
            ->assertJsonPath('data.waapi.effective_enabled', true);

        // Send platform message to organization & teacher
        Http::fake([
            'https://waapi.octopusteam.net/api/send-message' => Http::response(['data' => ['id' => 'plat-1']], 200),
        ]);

        $sendRes = $this->postJson('/api/v1/platform/waapi/messages/send', [
            'recipients' => [
                ['phone' => '0501112233', 'name' => 'أكاديمية WAAPI'],
                ['phone' => '01012345678', 'name' => 'الأستاذ أحمد'],
            ],
            'message' => 'رسالة من إدارة المنصة',
        ], $platformHeaders);

        $sendRes->assertOk()
            ->assertJsonPath('data.sent', 2)
            ->assertJsonPath('data.failed', 0);

        // Teacher sends regular message & access code using shared platform account
        $this->postJson("/api/v1/students/{$this->student->id}/whatsapp", [
            'message' => 'تذكير بحصة اليوم',
        ], $this->adminHeaders())->assertOk()->assertJsonPath('data.sent', true);

        $this->postJson("/api/v1/students/{$this->student->id}/whatsapp", [
            'credential_code' => 'CODE-SECRET-777',
            'plain_text_secret' => 'PIN-9999',
        ], $this->adminHeaders())->assertOk()->assertJsonPath('data.sent', true);

        // Security invariant: access code and secret MUST NOT be logged
        $credLog = WhatsAppMessageLog::where('event_key', 'teacher.waapi.credential')->first();
        $this->assertNotNull($credLog);
        $this->assertStringNotContainsString('CODE-SECRET-777', json_encode($credLog->parameters));
        $this->assertStringNotContainsString('PIN-9999', json_encode($credLog->parameters));
    }

    public function test_teacher_cannot_send_whatsapp_to_out_of_scope_student(): void
    {
        $teacherToken = TenantToken::createTokenFor($this->teacher)['plainTextToken'];
        $teacherHeaders = ['Authorization' => 'Bearer '.$teacherToken, 'X-Tenant-Slug' => $this->tenant->slug];

        $this->putJson('/api/v1/integrations/waapi/settings', [
            'auth_key' => 'scope_key_1234',
        ], $this->adminHeaders())->assertOk();

        // Teacher has no assigned courses/classes containing $this->student
        $this->postJson("/api/v1/students/{$this->student->id}/whatsapp", [
            'message' => 'محاولة خارج النطاق',
        ], $teacherHeaders)->assertStatus(403);
    }

    public function test_direct_send_message_normalizes_phone_and_logs_recipient_user_id(): void
    {
        Http::fake([
            'https://waapi.octopusteam.net/api/send-message' => Http::response(['data' => ['id' => 'direct-1']], 200),
        ]);

        $this->putJson('/api/v1/integrations/waapi/settings', [
            'auth_key' => 'direct_key_1234',
        ], $this->adminHeaders())->assertOk();

        $res = $this->postJson('/api/v1/integrations/waapi/messages/send', [
            'to' => '01012345678',
            'recipient_user_id' => $this->teacher->id,
            'type' => 'text',
            'message' => 'مرحباً أستاذ أحمد، تم تحديث الجدول.',
        ], $this->adminHeaders());

        $res->assertOk()->assertJsonPath('data.result.data.id', 'direct-1');

        Http::assertSent(function (Request $req) {
            return str_ends_with($req->url(), '/send-message')
                && $req->data()['to'] === '201012345678'
                && $req->data()['type'] === 'text';
        });

        $log = WhatsAppMessageLog::where('provider_message_id', 'direct-1')->first();
        $this->assertNotNull($log);
        $this->assertSame('201012345678', $log->recipient_phone);
        $this->assertSame($this->teacher->id, $log->recipient_user_id);
        $this->assertSame('sent', $log->status);
    }
}
