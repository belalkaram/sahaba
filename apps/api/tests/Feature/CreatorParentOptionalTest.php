<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Communication\NotificationCatalog;
use App\Domain\Identity\Services\StudentImportService;
use App\Models\Role;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/**
 * SEG-2 (ADR-012): a content creator's learners have no parent; school tenants still require one.
 */
class CreatorParentOptionalTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected TenantUser $adminUser;

    protected string $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        $dbManager = app(TenantDatabaseManager::class);
        $context = app(TenantContext::class);

        $this->tenant = Tenant::create([
            'name' => 'قناة التصميم',
            'slug' => 'seg2-creator-'.uniqid(),
            'type' => 'content_creator',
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

        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.content_creator.roles'), 'content_creator');

        $this->adminUser = TenantUser::create([
            'name' => 'الأدمن المسؤول',
            'email' => 'owner@seg2.test',
            'password' => 'SecurePass123!',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $ownerRole = Role::where('name', 'owner')->first();
        $this->adminUser->roles()->attach($ownerRole->id);

        $this->adminToken = TenantToken::createTokenFor($this->adminUser)['plainTextToken'];
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    private function headers(): array
    {
        return [
            'Authorization' => "Bearer {$this->adminToken}",
            'X-Tenant-Slug' => $this->tenant->slug,
        ];
    }

    public function test_creator_creates_a_learner_without_parent(): void
    {
        $res = $this->postJson('/api/v1/students', [
            'name' => 'منى عادل',
            'email' => 'mona@learner.test',
            'phone' => '+201001112233',
        ], $this->headers());

        $res->assertStatus(201);
        $student = Student::with('parents')->findOrFail($res->json('data.student.id'));
        $this->assertCount(0, $student->parents);
    }

    public function test_creator_stores_the_subscribers_country(): void
    {
        $res = $this->postJson('/api/v1/students', [
            'name' => 'سلمى يوسف',
            'email' => 'salma@learner.test',
            'country' => 'EG',
        ], $this->headers());

        $res->assertStatus(201);
        $this->assertSame('EG', Student::findOrFail($res->json('data.student.id'))->country);

        $this->postJson('/api/v1/students', [
            'name' => 'سلمى يوسف',
            'email' => 'salma2@learner.test',
            'country' => 'Egypt',
        ], $this->headers())->assertStatus(422);
    }

    public function test_creator_notification_preferences_hide_school_only_events(): void
    {
        $res = $this->getJson('/api/v1/me/notification-preferences', $this->headers());

        $res->assertOk();
        $events = collect($res->json('data.preferences'))->pluck('event')->all();
        $this->assertNotEmpty($events);
        $this->assertSame([], array_values(array_intersect($events, NotificationCatalog::SCHOOL_ONLY)));
    }

    public function test_creator_refuses_parent_fields(): void
    {
        $this->postJson('/api/v1/students', [
            'name' => 'منى عادل',
            'email' => 'mona2@learner.test',
            'parent_name' => 'عادل',
            'parent_phone' => '0500000000',
        ], $this->headers())->assertStatus(422)->assertJsonPath('error.code', 'VALIDATION_FAILED');

        $this->assertSame(0, Student::count());
    }

    public function test_creator_csv_import_without_parent_columns_succeeds_and_rows_with_parent_fail(): void
    {
        Queue::fake();

        $csv = 'name,phone,email,parent_name,parent_phone
'
            .'هالة سمير,+971501234567,,,
'
            .'يوسف نبيل,+966501234567,,نبيل,0509999999
';
        $tmp = tempnam(sys_get_temp_dir(), 'csv_seg2');
        file_put_contents($tmp, $csv);

        $service = app(StudentImportService::class);
        $import = $service->importCsv(new UploadedFile($tmp, 'learners.csv', 'text/csv', null, true), $this->adminUser);
        $processed = $service->process($import, "imports/{$this->tenant->id}/{$import->id}.csv");

        $this->assertSame(1, $processed->successful_rows);
        $this->assertSame(1, $processed->failed_rows);
        $this->assertStringContainsString('أولياء الأمور', $processed->results[1]['error']);
    }

    public function test_school_tenant_still_requires_a_parent(): void
    {
        $this->tenant->update(['type' => 'individual_teacher']);
        app(TenantContext::class)->setTenant($this->tenant->fresh());

        $this->postJson('/api/v1/students', [
            'name' => 'علي كمال',
            'phone' => '0501112222',
        ], $this->headers())->assertStatus(422);
    }
}
