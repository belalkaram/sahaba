<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\AuditLog;
use App\Models\ParentProfile;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantFeature;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** ADR-013: the parent portal opens with the parent's mobile and one linked child's mobile or code, nothing else. */
class ParentPortalLoginTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private ParentProfile $parent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tenant = $this->makeTenant('portal-a');

        $this->parent = ParentProfile::create(['user_id' => $this->makeUser('ولي الأمر', 'parent', '0501111111')->id, 'status' => 'active']);
        $this->parent->students()->attach($this->makeStudent('الأول', '0502222222', 'STU-AAA111')->id, ['relation_type' => 'father']);
        $this->parent->students()->attach($this->makeStudent('الثاني', null, 'STU-BBB222')->id, ['relation_type' => 'father']);
        $this->makeStudent('طالب آخر', '0503333333', 'STU-CCC333');
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        parent::tearDown();
    }

    public function test_parent_signs_in_and_sees_all_linked_children_only(): void
    {
        $response = $this->signIn('0501111111', '0502222222')
            ->assertOk()
            ->assertJsonPath('data.experience', 'parent')
            ->assertJsonPath('data.auth_method', 'parent_portal');

        $children = $this->withHeaders(['X-Tenant-Slug' => 'portal-a', 'Authorization' => 'Bearer '.$response->json('data.token')])
            ->getJson('/api/v1/me/children')->assertOk();
        $this->assertCount(2, $children->json('data'));
        $this->assertTrue(AuditLog::where('action', 'parent.portal_login')->where('entity_id', $this->parent->id)->exists());
    }

    public function test_numbers_may_be_written_in_any_common_form(): void
    {
        $this->signIn('+966 50 111 1111', '٠٥٠٢٢٢٢٢٢٢')->assertOk();
        $this->parent->user->update(['phone' => '+966501111111']);
        $this->signIn('0501111111', '00966502222222')->assertOk();
    }

    public function test_a_child_without_a_mobile_is_identified_by_student_code(): void
    {
        $this->signIn('0501111111', ' stu-bbb222 ')->assertOk();
    }

    public function test_every_mismatch_gets_the_same_refusal(): void
    {
        $messages = [];
        foreach ([
            ['0501111111', '0503333333'], // a real student, not this parent's
            ['0501111111', 'STU-CCC333'],
            ['0509999999', '0502222222'], // unknown parent
            ['0502222222', '0501111111'], // swapped
            ['abc', '%'],
        ] as [$parent, $child]) {
            $messages[] = $this->signIn($parent, $child)->assertUnauthorized()->assertJsonPath('error.code', 'INVALID_CREDENTIALS')->json('error.message');
        }
        $this->assertCount(1, array_unique($messages));

        $this->signIn('', '')->assertUnprocessable();
    }

    public function test_the_parents_own_number_twice_is_refused(): void
    {
        $student = $this->makeStudent('نفس الرقم', '+966501111111', 'STU-DDD444');
        $this->parent->students()->attach($student->id, ['relation_type' => 'father']);

        $this->signIn('0501111111', '0501111111')->assertUnauthorized();
    }

    public function test_an_account_that_is_more_than_a_parent_is_refused(): void
    {
        $user = $this->parent->user;
        $owner = Role::where('name', 'owner')->firstOrFail();

        $user->roles()->attach($owner->id);
        $this->signIn('0501111111', '0502222222')->assertUnauthorized();

        $user->roles()->detach($owner->id);
        Staff::create(['user_id' => $user->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->signIn('0501111111', '0502222222')->assertUnauthorized();
    }

    public function test_a_suspended_parent_is_refused(): void
    {
        $this->parent->user->update(['status' => 'suspended']);
        $this->signIn('0501111111', '0502222222')->assertUnauthorized();
    }

    public function test_another_academy_does_not_know_the_family(): void
    {
        $this->makeTenant('portal-b');
        $this->signIn('0501111111', '0502222222', 'portal-b')->assertUnauthorized();
    }

    public function test_a_closed_portal_refuses_and_its_link_is_hidden(): void
    {
        $this->getJson('/api/v1/public/academy/profile?tenant=portal-a')->assertOk()->assertJsonPath('data.parent_portal', true);

        TenantFeature::create(['tenant_id' => $this->tenant->id, 'feature_key' => 'parents', 'enabled' => false]);
        $this->signIn('0501111111', '0502222222')->assertForbidden()->assertJsonPath('error.code', 'MODULE_DISABLED');
        $this->getJson('/api/v1/public/academy/profile?tenant=portal-a')->assertOk()->assertJsonPath('data.parent_portal', false);
    }

    public function test_guessing_children_is_limited_whatever_the_number_format(): void
    {
        foreach (['0501111111', '+966501111111', '501111111', '966501111111', '٠٥٠١١١١١١١'] as $i => $form) {
            $this->signIn($form, 'STU-GUESS'.$i)->assertUnauthorized();
        }
        $this->signIn('0501111111', '0502222222')->assertTooManyRequests();
    }

    private function signIn(string $parent, string $child, string $slug = 'portal-a'): TestResponse
    {
        return $this->withHeaders(['X-Tenant-Slug' => $slug])
            ->postJson('/api/v1/auth/parent/login', ['parent_phone' => $parent, 'child_identifier' => $child]);
    }

    private function makeTenant(string $slug): Tenant
    {
        $tenant = Tenant::create(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'organization_kind' => 'academy', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync();

        return $tenant;
    }

    private function makeUser(string $name, string $type, ?string $phone): TenantUser
    {
        $user = TenantUser::create(['name' => $name, 'phone' => $phone, 'password' => 'SecurePass123!', 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $type)->firstOrFail()->id);

        return $user;
    }

    private function makeStudent(string $name, ?string $phone, string $code): Student
    {
        return Student::create(['user_id' => $this->makeUser($name, 'student', $phone)->id, 'student_code' => $code, 'status' => 'active']);
    }
}
