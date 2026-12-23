<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\Module;
use App\Models\Package;
use App\Models\PlatformDriveAccount;
use App\Models\PlatformInvoice;
use App\Models\PlatformRole;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * ADR-013: End-to-end verification (PostgreSQL CI) that every file upload and export route
 * stores exclusively in Google Drive and leaves zero files on local/tenant_private disks.
 */
class DriveOnlyUploadsTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private string $slug;

    private TenantUser $owner;

    private string $ownerToken;

    private TenantUser $studentUser;

    private Student $student;

    private string $studentToken;

    private string $platformToken;

    private Course $course;

    private Lesson $lesson;

    private Assignment $assignment;

    private Package $package;

    /** @var array<string, string> */
    private array $driveStore = [];

    private int $driveSeq = 0;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('tenant_private');
        Config::set('filesystems.uploads_driver', 'google_drive');
        Config::set('services.google.client_id', 'test-client.apps.googleusercontent.com');
        Config::set('services.google.client_secret', 'test-secret');
        Config::set('services.google.pool_margin_bytes', 0);

        $this->slug = 'drive-'.strtolower(Str::random(6));
        $this->tenant = Tenant::create(['name' => 'Drive Only Academy', 'slug' => $this->slug, 'status' => 'active', 'seat_quota' => 100]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$this->slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $this->owner = TenantUser::create(['name' => 'Owner', 'email' => 'owner@drive.test', 'password' => bcrypt('Secret123!'), 'type' => 'staff', 'status' => 'active']);
        $this->owner->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);
        $staff = Staff::create(['user_id' => $this->owner->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->ownerToken = TenantToken::createTokenFor($this->owner)['plainTextToken'];

        $this->studentUser = TenantUser::create(['name' => 'Student', 'email' => 'student@drive.test', 'password' => bcrypt('Secret123!'), 'type' => 'student', 'status' => 'active']);
        $this->studentUser->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        $this->student = Student::create(['user_id' => $this->studentUser->id, 'student_code' => 'DRV-1', 'status' => 'active']);
        $this->studentToken = TenantToken::createTokenFor($this->studentUser)['plainTextToken'];

        $role = PlatformRole::firstOrCreate(['name' => 'platform_super_admin'], ['label' => 'Super', 'description' => 'All']);
        $admin = PlatformUser::create(['name' => 'Super', 'email' => 'super@drive.test', 'password' => Hash::make('SuperSecret2026!'), 'status' => 'active']);
        $admin->roles()->attach($role->id);
        $this->platformToken = $this->postJson('/api/v1/platform/auth/login', ['email' => 'super@drive.test', 'password' => 'SuperSecret2026!'])
            ->assertOk()
            ->json('data.token');

        $this->course = Course::create(['teacher_staff_id' => $staff->id, 'title' => 'Drive Physics', 'status' => 'published', 'is_public' => true, 'is_free' => true]);
        $module = Module::create(['course_id' => $this->course->id, 'title' => 'Unit 1', 'sort_order' => 1]);
        $this->lesson = Lesson::create(['course_id' => $this->course->id, 'module_id' => $module->id, 'title' => 'Lesson 1', 'sort_order' => 1]);
        Enrollment::create(['student_id' => $this->student->id, 'course_id' => $this->course->id, 'status' => 'active', 'enrolled_at' => now()]);
        $this->assignment = Assignment::create([
            'course_id' => $this->course->id,
            'title' => 'Homework 1',
            'status' => 'published',
            'points_possible' => 10,
            'allowed_file_types' => 'pdf,png,jpg',
        ]);
        $this->package = Package::create(['name' => 'Full Pack', 'price' => 100, 'currency' => 'SAR', 'billing_cycle' => 'monthly', 'status' => 'active']);
        $this->ownerHeaders()->putJson('/api/v1/billing/settings', ['accepted_methods' => ['bank_transfer']])->assertOk();
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function ownerHeaders()
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->slug, 'Authorization' => 'Bearer '.$this->ownerToken, 'Accept' => 'application/json']);
    }

    private function studentHeaders()
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->slug, 'Authorization' => 'Bearer '.$this->studentToken, 'Accept' => 'application/json']);
    }

    private function platformHeaders()
    {
        return $this->withHeaders(['Authorization' => 'Bearer '.$this->platformToken, 'Accept' => 'application/json']);
    }

    private function fakeGoogleDrivePool(): PlatformDriveAccount
    {
        $account = PlatformDriveAccount::create([
            'account_email' => 'pool@sahabaplatform.com',
            'status' => PlatformDriveAccount::CONNECTED,
            'access_token' => 'pool-access-tok',
            'refresh_token' => 'pool-refresh-tok',
            'token_expires_at' => now()->addHour(),
            'priority' => 1,
            'accepting_uploads' => true,
            'quota_limit_bytes' => 10 * 1024 * 1024 * 1024,
            'quota_usage_bytes' => 0,
            'quota_checked_at' => now(),
        ]);

        Http::fake(function ($request) {
            $url = $request->url();
            $method = $request->method();

            if ($method === 'POST' && str_contains($url, 'uploadType=multipart')) {
                $id = 'DrvFile_'.(++$this->driveSeq);
                $parts = preg_split("/\r\n\r\n/", $request->body(), 4);
                $payload = $parts[2] ?? '';
                $payload = preg_replace("/\r\n--sahaba-[^\r\n]+--\r\n$/", '', (string) $payload);
                $this->driveStore[$id] = (string) $payload;

                return Http::response(['id' => $id], 200);
            }

            if ($method === 'POST' && str_contains($url, '/drive/v3/files')) {
                return Http::response(['id' => 'Folder_'.(++$this->driveSeq)], 200);
            }

            if ($method === 'GET' && preg_match('#/drive/v3/files/([^/?]+)#', $url, $m)) {
                $id = rawurldecode($m[1]);
                if (str_contains($url, 'alt=media')) {
                    if (! isset($this->driveStore[$id])) {
                        return Http::response('', 404);
                    }

                    return Http::response($this->driveStore[$id], 200, ['Content-Type' => 'application/octet-stream']);
                }

                return Http::response(['id' => $id, 'trashed' => false], 200);
            }

            if ($method === 'DELETE' && preg_match('#/drive/v3/files/([^/?]+)#', $url, $m)) {
                unset($this->driveStore[rawurldecode($m[1])]);

                return Http::response('', 204);
            }

            return Http::response(['error' => 'unexpected'], 500);
        });

        return $account;
    }

    public function test_uploads_fail_closed_with_409_when_no_drive_is_connected(): void
    {
        $file = UploadedFile::fake()->createWithContent('lesson.pdf', '%PDF-1.4 content');

        $this->ownerHeaders()->post("/api/v1/lessons/{$this->lesson->id}/materials", [
            'title' => 'Lesson PDF',
            'kind' => 'file',
            'file' => $file,
        ])->assertStatus(409)->assertJsonPath('error.code', 'GOOGLE_NOT_CONNECTED');

        $this->ownerHeaders()->post("/api/v1/courses/{$this->course->id}/cover", [
            'image' => UploadedFile::fake()->image('cover.png', 400, 300),
        ])->assertStatus(409)->assertJsonPath('error.code', 'GOOGLE_NOT_CONNECTED');

        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame([], Storage::disk('tenant_private')->allFiles());
    }

    public function test_all_upload_and_export_flows_store_exclusively_on_google_drive(): void
    {
        $account = $this->fakeGoogleDrivePool();
        $prefix = 'gdrive://pool/'.$account->id.'/'.$this->slug.'/';

        // 1. Lesson material upload / download / delete
        $matResp = $this->ownerHeaders()->post("/api/v1/lessons/{$this->lesson->id}/materials", [
            'title' => 'Summary',
            'kind' => 'file',
            'file' => UploadedFile::fake()->createWithContent('summary.pdf', '%PDF-1.4 mat'),
        ])->assertCreated();
        $matId = $matResp->json('data.material.id');
        $this->assertStringStartsWith($prefix.'materials/', (string) $matResp->json('data.material.storage_path'));
        $this->studentHeaders()->get("/api/v1/materials/{$matId}/download")->assertOk();
        $this->ownerHeaders()->deleteJson("/api/v1/materials/{$matId}")->assertOk();

        // 2. Assignment submission upload / download
        $subResp = $this->studentHeaders()->post("/api/v1/courses/{$this->course->id}/assignments/{$this->assignment->id}/submit", [
            'content' => 'My answer',
            'file' => UploadedFile::fake()->createWithContent('hw.pdf', '%PDF-1.4 hw'),
        ])->assertCreated();
        $subId = $subResp->json('data.submission.id');
        $this->assertStringStartsWith($prefix.'assignments/', (string) $subResp->json('data.submission.file_path'));
        $this->ownerHeaders()->get("/api/v1/courses/{$this->course->id}/assignments/{$this->assignment->id}/submissions/{$subId}/file")->assertOk();

        // 3. Course cover + tenant logo upload / view / delete
        $coverResp = $this->ownerHeaders()->post("/api/v1/courses/{$this->course->id}/cover", [
            'image' => UploadedFile::fake()->image('cover.png', 300, 200),
        ])->assertOk();
        $this->assertStringStartsWith($prefix.'images-courses/', (string) $coverResp->json('data.course.cover_path'));
        $this->withHeaders(['X-Tenant-Slug' => $this->slug])->get("/api/v1/public/academy/courses/{$this->course->id}/image")->assertOk();

        $this->ownerHeaders()->post('/api/v1/tenant/logo', [
            'image' => UploadedFile::fake()->image('logo.png', 200, 200),
        ])->assertOk();
        $this->assertStringStartsWith($prefix.'images-logo/', (string) $this->tenant->fresh()->brand_settings['logo_path']);
        $this->withHeaders(['X-Tenant-Slug' => $this->slug])->get('/api/v1/public/academy/logo')->assertOk();
        $this->ownerHeaders()->deleteJson('/api/v1/tenant/logo')->assertOk();

        // 4. Student payment proof upload + tenant & platform proof view
        $payResp = $this->studentHeaders()->post('/api/v1/payments/requests', [
            'package_id' => $this->package->id,
            'payment_method' => 'bank_transfer',
            'proof' => UploadedFile::fake()->image('receipt.png', 200, 200),
        ])->assertCreated();
        $payId = $payResp->json('data.payment_request.id');
        $this->assertStringStartsWith($prefix.'proofs/', (string) $payResp->json('data.payment_request.proof_path'));
        $this->ownerHeaders()->get("/api/v1/payments/requests/{$payId}/proof")->assertOk();
        $this->platformHeaders()->get("/api/v1/platform/payments/{$this->tenant->id}/{$payId}/proof")->assertOk();

        // 5. Capacity proof upload + platform proof view
        $capResp = $this->ownerHeaders()->post('/api/v1/tenant/capacity-requests', [
            'seats' => 50,
            'amount' => 500,
            'proof' => UploadedFile::fake()->image('cap.png', 200, 200),
        ])->assertCreated();
        $capId = $capResp->json('data.request.id');
        $this->platformHeaders()->get("/api/v1/platform/capacity/requests/{$capId}/proof")->assertOk();

        // 6. Platform invoice proof upload + platform proof view
        $invoice = PlatformInvoice::create([
            'tenant_id' => $this->tenant->id,
            'period_start' => now()->toDateString(),
            'period_end' => now()->addMonth()->toDateString(),
            'due_at' => now()->addDays(7),
            'amount' => 300,
            'currency' => 'SAR',
            'status' => 'pending',
        ]);
        $this->ownerHeaders()->post("/api/v1/tenant/plan/invoices/{$invoice->id}/proof", [
            'proof' => UploadedFile::fake()->image('inv.png', 200, 200),
        ])->assertOk();
        $this->assertStringStartsWith($prefix.'invoice-proofs/', (string) $invoice->fresh()->proof_path);
        $this->platformHeaders()->get("/api/v1/platform/invoices/{$invoice->id}/proof")->assertOk();

        // 7. Student CSV import (sync queue reads from Drive then deletes)
        $csv = "name,phone,email,grade_level,parent_name,parent_phone\n"
            ."Drive Student,+966511111111,drvstu@test.com,10,Parent One,+966522222222\n";
        $this->ownerHeaders()->post('/api/v1/students/import', [
            'file' => UploadedFile::fake()->createWithContent('students.csv', $csv),
        ])->assertCreated();

        // 8. CSV report generation & download
        $class = SchoolClass::create(['name' => 'Drive Class', 'status' => 'active']);
        $class->students()->attach($this->student->id, ['id' => (string) Str::uuid()]);
        $repResp = $this->ownerHeaders()->postJson('/api/v1/reports', [
            'title' => 'Drive Report',
            'type' => 'class_attendance',
            'format' => 'csv',
            'parameters' => ['class_id' => $class->id],
        ])->assertCreated();
        $repId = $repResp->json('data.report.id');
        $this->assertStringStartsWith($prefix.'reports/', (string) $repResp->json('data.report.file_path'));
        $this->ownerHeaders()->get("/api/v1/reports/{$repId}/file")->assertOk();

        // Zero local disk writes across the entire suite
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame([], Storage::disk('tenant_private')->allFiles());
    }
}
