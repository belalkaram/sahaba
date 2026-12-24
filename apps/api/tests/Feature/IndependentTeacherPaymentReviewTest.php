<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Course;
use App\Models\Package;
use App\Models\PackageEntitlement;
use App\Models\PaymentRequest;
use App\Models\PlatformRole;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * F2 — G-2 (docs/system-map/05-fix-plan.md): in an `individual_teacher` tenant the owner is the
 * teacher (OD-36), and the teacher reviews package payments (OD-34 / PAY-REV-2).
 */
class IndependentTeacherPaymentReviewTest extends TestCase
{
    use RefreshDatabase;

    private string $slug;

    private ?string $ownerToken = null;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

    }

    private function registerIndependentTeacher(): void
    {
        $this->slug = 'indep-'.Str::lower(Str::random(6));
        $this->postJson('/api/v1/public/register-school', [
            'school_name' => 'Independent Teacher',
            'slug' => $this->slug,
            'type' => 'individual_teacher',
            'admin_name' => 'Teacher Omar',
            'admin_email' => "omar@{$this->slug}.test",
            'password' => 'OmarPass123',
        ])->assertCreated();
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_registration_gives_the_independent_owner_payment_review(): void
    {
        $this->registerIndependentTeacher();
        $tenant = Tenant::where('slug', $this->slug)->firstOrFail();
        app(TenantDatabaseManager::class)->configureConnection($tenant);

        $scopes = Role::where('name', 'owner')->firstOrFail()->permissions()->pluck('role_permission.scope', 'name');
        $this->assertSame('tenant', $scopes['payments.approve'] ?? null);
        $this->assertSame('tenant', $scopes['payments.reject'] ?? null);
    }

    public function test_independent_owner_approves_and_rejects_over_the_api(): void
    {
        // A pre-built individual-teacher tenant, synced exactly like provisioning does.
        app(TenantDatabaseManager::class)->purgeConnection();
        $tenant = Tenant::create(['name' => 'Solo', 'slug' => 'solo-teacher', 'type' => 'individual_teacher', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'solo_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => 'solo-teacher.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.individual_teacher.roles'), 'individual_teacher');

        $owner = TenantUser::create(['name' => 'Solo', 'email' => 'solo@solo.test', 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active']);
        $owner->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);
        $staff = Staff::create(['user_id' => $owner->id, 'staff_type' => 'teacher', 'status' => 'active']);
        [$approve, $reject] = [$this->paymentFor($staff->id, 'P-1'), $this->paymentFor($staff->id, 'P-2')];

        $as = $this->withHeaders(['X-Tenant' => 'solo-teacher', 'Authorization' => 'Bearer '.TenantToken::createTokenFor($owner)['plainTextToken']]);
        $as->postJson("/api/v1/payment-requests/{$approve->id}/approve")->assertOk();
        $as->postJson("/api/v1/payment-requests/{$reject->id}/reject", ['reason' => 'الإيصال غير واضح'])->assertOk();

        $this->assertSame('approved', $approve->fresh()->status);
        $this->assertSame('rejected', $reject->fresh()->status);

        // The same role in an organization stays read-only (OD-34).
        app(RoleSynchronizer::class)->sync(null, 'organization');
        $this->assertNull(Role::where('name', 'owner')->firstOrFail()->permissions()->where('name', 'payments.approve')->first());
    }

    public function test_resyncing_roles_keeps_the_override(): void
    {
        $this->registerIndependentTeacher();
        Artisan::call('lms:sync-roles', ['--tenant' => $this->slug]);

        $this->assertSame('tenant', $this->asOwner()->getJson('/api/v1/auth/me')->json('data.permissions')['payments.approve'] ?? null);
    }

    public function test_after_becoming_an_organization_the_owner_reviews_only_as_the_teacher_of_their_courses(): void
    {
        $this->registerIndependentTeacher();
        $own = $this->pendingPayment('PKG-OWN');
        $foreign = $this->pendingPayment('PKG-OTHER', ownedByOwner: false);

        $tenant = Tenant::where('slug', $this->slug)->firstOrFail();
        $this->withHeaders(['Authorization' => 'Bearer '.$this->platformToken()])
            ->postJson("/api/v1/tenants/{$tenant->id}/convert-to-organization", ['organization_kind' => 'center'])
            ->assertOk();

        $permissions = $this->asOwner()->getJson('/api/v1/auth/me')->assertOk()->json('data.permissions');
        $this->assertSame('own', $permissions['payments.approve'] ?? null, 'owner override dropped, teacher role kept');

        $this->asOwner()->postJson("/api/v1/payment-requests/{$own->id}/approve")->assertOk();
        $this->asOwner()->postJson("/api/v1/payment-requests/{$foreign->id}/approve")->assertForbidden();
    }

    private function pendingPayment(string $code, bool $ownedByOwner = true): PaymentRequest
    {
        $tenant = Tenant::where('slug', $this->slug)->firstOrFail();
        app(TenantDatabaseManager::class)->purgeConnection();
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);

        $owner = TenantUser::where('email', "omar@{$this->slug}.test")->with('staff')->firstOrFail();
        $teacherStaffId = $owner->staff->id;
        if (! $ownedByOwner) {
            $otherUser = TenantUser::create(['name' => 'Other', 'email' => Str::lower($code).'@t.test', 'password' => Hash::make('x12345678'), 'type' => 'staff', 'status' => 'active']);
            $teacherStaffId = Staff::create(['user_id' => $otherUser->id, 'staff_type' => 'teacher', 'status' => 'active'])->id;
        }

        return $this->paymentFor($teacherStaffId, $code);
    }

    private function paymentFor(string $teacherStaffId, string $code): PaymentRequest
    {
        $course = Course::create(['code' => $code, 'title' => $code, 'teacher_staff_id' => $teacherStaffId, 'status' => 'published', 'is_free' => false]);
        $package = Package::create(['code' => $code, 'name' => $code, 'price' => 100, 'currency' => 'SAR', 'status' => 'active']);
        PackageEntitlement::create(['package_id' => $package->id, 'entitlement_key' => 'course:'.$course->id]);

        $studentUser = TenantUser::create(['name' => 'S '.$code, 'email' => Str::lower($code).'@s.test', 'password' => Hash::make('x12345678'), 'type' => 'student', 'status' => 'active']);
        $student = Student::create(['user_id' => $studentUser->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);

        return PaymentRequest::create([
            'student_id' => $student->id, 'package_id' => $package->id, 'amount' => 100, 'currency' => 'SAR',
            'payment_method' => 'bank_transfer', 'status' => 'pending', 'submitted_at' => now(),
        ]);
    }

    private function login(): string
    {
        return $this->withHeaders(['X-Tenant' => $this->slug])->postJson('/api/v1/auth/login', [
            'identifier' => "omar@{$this->slug}.test",
            'password' => 'OmarPass123',
        ])->assertOk()->json('data.token');
    }

    private function asOwner()
    {
        $this->ownerToken ??= $this->login();

        return $this->withHeaders(['X-Tenant' => $this->slug, 'Authorization' => 'Bearer '.$this->ownerToken]);
    }

    private function platformToken(): string
    {
        $role = PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'Super', 'description' => 'All', 'permissions' => ['*']]);
        $admin = PlatformUser::create(['name' => 'SA', 'email' => 'sa@system.local', 'password' => Hash::make('secret_pass_1'), 'role_id' => $role->id, 'status' => 'active']);
        $admin->roles()->attach(PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'Super Administrator'])->id);

        return PlatformToken::createTokenFor($admin, 'test')['plainTextToken'];
    }
}
