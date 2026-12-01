<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\Course;
use App\Models\QuestionBank;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantFeature;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use RuntimeException;
use Tests\TestCase;

class ApiSecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    private string $tenantConn = '';

    protected function tearDown(): void
    {
        if ($this->tenantConn !== '') {
            app(TenantDatabaseManager::class)->purgeConnection();
            $dir = database_path('tenants');
            if (is_dir($dir)) {
                foreach (glob($dir.DIRECTORY_SEPARATOR.'sec_hard_*.sqlite') ?: [] as $file) {
                    @unlink($file);
                }
            }
        }

        parent::tearDown();
    }

    public function test_root_returns_exact_ok_json_and_security_headers(): void
    {
        $response = $this->get('https://api.sahabaplatform.com/');

        $response->assertStatus(200)
            ->assertExactJson(['status' => 'ok'])
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
            ->assertHeader('X-Permitted-Cross-Domain-Policies', 'none')
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    public function test_debug_and_docs_and_storage_paths_return_json_404(): void
    {
        foreach (['/docs', '/telescope', '/_debugbar/open', '/_ignition/health-check', '/up', '/storage/private/secret.txt'] as $path) {
            $response = $this->withHeaders(['Accept' => 'text/html'])->get($path);
            $response->assertStatus(404)
                ->assertHeader('Content-Type', 'application/json')
                ->assertJsonPath('error.code', 'RESOURCE_NOT_FOUND');
        }
    }

    public function test_unhandled_500_exception_hides_internal_details_even_for_html_requests_and_logs_error(): void
    {
        Config::set('app.debug', false);

        Route::get('/api/v1/test-boom', function () {
            throw new RuntimeException('SQLSTATE[HY000]: secret database password or /var/www/path');
        });

        Log::spy();

        $response = $this->withHeaders(['Accept' => 'text/html'])->get('/api/v1/test-boom');

        $response->assertStatus(500)
            ->assertJsonPath('error.code', 'INTERNAL_SERVER_ERROR')
            ->assertJsonPath('error.message', 'An unexpected server error occurred.')
            ->assertJsonPath('error.details', []);

        $body = $response->getContent();
        $this->assertStringNotContainsString('SQLSTATE', $body);
        $this->assertStringNotContainsString('/var/www/path', $body);
        $this->assertStringNotContainsString('RuntimeException', $body);

        Log::shouldHaveReceived('error')->atLeast()->once();
    }

    public function test_cors_allows_configured_site_origins_and_rejects_untrusted_origins(): void
    {
        Config::set('cors.allowed_origins', [
            'https://sahabaplatform.com',
            'https://www.sahabaplatform.com',
        ]);
        Config::set('cors.allowed_origins_patterns', [
            '#^https://([a-z0-9-]+\.)?sahabaplatform\.com$#',
        ]);

        $allowed = $this->withHeaders([
            'Origin' => 'https://sahabaplatform.com',
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/v1/health');

        $allowed->assertStatus(204)
            ->assertHeader('Access-Control-Allow-Origin', 'https://sahabaplatform.com');

        $subdomainAllowed = $this->withHeaders([
            'Origin' => 'https://academy1.sahabaplatform.com',
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/v1/health');

        $subdomainAllowed->assertStatus(204)
            ->assertHeader('Access-Control-Allow-Origin', 'https://academy1.sahabaplatform.com');

        $blocked = $this->withHeaders([
            'Origin' => 'https://evil-attacker.example',
            'Access-Control-Request-Method' => 'GET',
        ])->options('/api/v1/health');

        $this->assertNull($blocked->headers->get('Access-Control-Allow-Origin'));
    }

    public function test_platform_login_and_public_routes_are_rate_limited(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $res = $this->postJson('/api/v1/platform/auth/login', [
                'email' => 'admin@sahabaplatform.com',
                'password' => 'wrong-password-'.$i,
            ]);
            $this->assertNotEquals(429, $res->getStatusCode());
        }

        $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'admin@sahabaplatform.com',
            'password' => 'wrong-password-11',
        ])->assertStatus(429)
            ->assertJsonPath('error.code', 'RATE_LIMIT_EXCEEDED');

        // Public config endpoint is also rate-limited (60/min for anonymous IP).
        for ($i = 0; $i < 60; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => '10.10.10.20'])
                ->getJson('/api/v1/public/config')
                ->assertOk();
        }
        $this->withServerVariables(['REMOTE_ADDR' => '10.10.10.20'])
            ->getJson('/api/v1/public/config')
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'RATE_LIMIT_EXCEEDED');
    }

    public function test_student_cannot_access_question_banks_or_branch_classroom_admin_endpoints(): void
    {
        $this->tenantConn = 'sec_hard_'.uniqid();
        $tenant = Tenant::create([
            'name' => 'Hardening Academy',
            'slug' => 'hardening-academy',
            'type' => 'school',
            'status' => 'active',
        ]);
        TenantDatabase::create([
            'tenant_id' => $tenant->id,
            'connection_identifier' => $this->tenantConn,
            'status' => 'ready',
        ]);
        TenantDomain::create([
            'tenant_id' => $tenant->id,
            'domain' => 'hardening-academy.localhost',
            'active' => true,
        ]);
        foreach (['online', 'offline', 'assessment'] as $feature) {
            TenantFeature::create([
                'tenant_id' => $tenant->id,
                'feature_key' => $feature,
                'enabled' => true,
            ]);
        }

        $dbManager = app(TenantDatabaseManager::class);
        $dbManager->migrateTenant($tenant);
        $dbManager->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        $studentUser = TenantUser::create([
            'name' => 'Student User',
            'email' => 'student@hardening.test',
            'password' => Hash::make('password123'),
            'type' => 'student',
            'status' => 'active',
        ]);
        $studentUser->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        $studentToken = TenantToken::createTokenFor($studentUser)['plainTextToken'];

        $course = Course::create(['title' => 'Math', 'code' => 'MTH-1', 'status' => 'published']);
        $bank = QuestionBank::create(['course_id' => $course->id, 'title' => 'Secret Exam Bank']);
        $branch = Branch::create(['name' => 'Main Branch', 'code' => 'MB-1']);
        $classroom = Classroom::create(['branch_id' => $branch->id, 'name' => 'Room 101', 'capacity' => 25]);

        $headers = [
            'X-Tenant-Slug' => $tenant->slug,
            'Authorization' => 'Bearer '.$studentToken,
        ];

        $this->withHeaders($headers)->getJson("/api/v1/courses/{$course->id}/question-banks")->assertStatus(403);
        $this->withHeaders($headers)->getJson("/api/v1/courses/{$course->id}/question-banks/{$bank->id}")->assertStatus(403);
        $this->withHeaders($headers)->getJson("/api/v1/branches/{$branch->id}/classrooms")->assertStatus(403);
        $this->withHeaders($headers)->getJson("/api/v1/classrooms/{$classroom->id}")->assertStatus(403);
    }

    public function test_webhook_fails_closed_when_secret_is_not_configured(): void
    {
        $this->tenantConn = 'sec_hard_'.uniqid();
        $tenant = Tenant::create([
            'name' => 'Webhook Academy',
            'slug' => 'webhook-academy',
            'type' => 'school',
            'status' => 'active',
        ]);
        TenantDatabase::create([
            'tenant_id' => $tenant->id,
            'connection_identifier' => $this->tenantConn,
            'status' => 'ready',
        ]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);

        Config::set('services.integrations.webhook_secret', '');

        $payload = json_encode(['event' => 'meeting.ended']);
        $forgedSignature = hash_hmac('sha256', (string) $payload, 'secret-key-123');

        $this->withHeaders([
            'X-Tenant-Slug' => $tenant->slug,
            'X-Signature' => $forgedSignature,
        ])->postJson('/api/v1/integrations/webhooks/zoom', ['event' => 'meeting.ended'])
            ->assertStatus(401)
            ->assertJsonPath('error.code', 'WEBHOOK_NOT_CONFIGURED');
    }
}
