<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Dashboard\Sections\UpcomingSessionsSection;
use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Meeting;
use App\Models\Package;
use App\Models\PackageEntitlement;
use App\Models\PaymentRequest;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\StudentRegistrationRequest;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * PERF-07: GET /dashboard/summary. Uses the real catalog roles; every section follows the permission and the scope
 * of its list endpoint and is omitted (not zeroed) when the caller may not see it.
 */
class DashboardSummaryTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'dash-academy';

    private const ALL_SECTIONS = ['students', 'courses', 'payments', 'packages', 'sessions', 'upcoming_sessions', 'grading', 'upcoming_meetings', 'registrations'];

    private Tenant $tenant;

    /** @var array<string, array{user: TenantUser, token: string, staff?: Staff}> */
    private array $actors = [];

    private SchoolClass $classA;

    private SchoolClass $classB;

    private Course $courseA;

    private Course $courseB;

    private int $queries = 0;

    private bool $listening = false;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $this->tenant = $this->makeTenant(self::SLUG);
        app(RoleSynchronizer::class)->sync();

        foreach (['center_admin', 'teacher', 'assistant', 'finance', 'branch_manager'] as $role) {
            $this->actors[$role] = $this->staff($role.'@dash.test', $role);
        }
        $this->actors['teacher_b'] = $this->staff('teacher-b@dash.test', 'teacher');
        $this->actors['student'] = $this->user('student@dash.test', 'student', 'student');
        Student::create(['user_id' => $this->actors['student']['user']->id, 'student_code' => 'S-ME', 'status' => 'active']);

        $teacherA = $this->actors['teacher']['staff'];
        $teacherB = $this->actors['teacher_b']['staff'];

        $this->courseA = Course::create(['code' => 'A-1', 'title' => 'Course A', 'teacher_staff_id' => $teacherA->id, 'status' => 'published', 'is_free' => false]);
        Course::create(['code' => 'A-2', 'title' => 'Course A draft', 'teacher_staff_id' => $teacherA->id, 'status' => 'draft', 'is_free' => false]);
        $this->courseB = Course::create(['code' => 'B-1', 'title' => 'Course B', 'teacher_staff_id' => $teacherB->id, 'status' => 'published', 'is_free' => false]);

        $this->classA = SchoolClass::create(['name' => 'Class A', 'teacher_staff_id' => $teacherA->id, 'status' => 'active']);
        $this->classB = SchoolClass::create(['name' => 'Class B', 'teacher_staff_id' => $teacherB->id, 'status' => 'active']);

        $this->studentIn($this->classA, 'active');
        $this->studentIn($this->classA, 'suspended');
        $this->studentIn($this->classB, 'active');

        // Class A: one running now, one tomorrow, one last week (not upcoming). Class B: one tomorrow.
        $this->classSession($this->classA, 'in_progress', now()->subDay(), 'Running');
        $this->classSession($this->classA, 'scheduled', now()->addDay(), 'Tomorrow A');
        $this->classSession($this->classA, 'scheduled', now()->subWeek(), 'Old');
        $this->classSession($this->classB, 'scheduled', now()->addDay(), 'Tomorrow B');

        $student = Student::first();
        $packageA = $this->package('PKG-A', $this->courseA);
        $packageB = $this->package('PKG-B', $this->courseB);
        $this->payment($student, $packageA, 'pending', 100);
        $this->payment($student, $packageA, 'approved', 50);
        $this->payment($student, $packageB, 'pending', 200);

        $this->pendingSubmission($this->courseA, $student);
        $this->pendingSubmission($this->courseB, $student);
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_center_admin_gets_every_section_with_tenant_wide_numbers(): void
    {
        $sections = $this->summary('center_admin')->assertOk()->json('data.sections');

        $this->assertSame(self::ALL_SECTIONS, array_keys($sections));
        $this->assertSame(['total' => 4, 'active' => 3], $sections['students']); // 3 seeded + the student user
        $this->assertSame(['total' => 3, 'published' => 2], $sections['courses']);
        $this->assertEquals(['pending_count' => 2, 'pending_amount' => 300, 'approved_count' => 1, 'approved_amount' => 50], $sections['payments']);
        $this->assertSame(2, $sections['packages']['active_count']);
        $this->assertSame(['id', 'name', 'price', 'currency', 'billing_cycle', 'duration_months', 'duration_days', 'status'], array_keys($sections['packages']['items'][0]));
        $this->assertSame(['total' => 4], $sections['sessions']);
        $this->assertSame(['Running', 'Tomorrow A', 'Tomorrow B'], array_column($sections['upcoming_sessions']['items'], 'title'));
        $this->assertSame(['id', 'title', 'class_name', 'classroom_name', 'starts_at', 'status'], array_keys($sections['upcoming_sessions']['items'][0]));
        $this->assertSame(2, $sections['grading']['pending_count']);
    }

    public function test_teacher_counts_only_their_own_scope_never_another_teachers_data(): void
    {
        $sections = $this->summary('teacher')->assertOk()->json('data.sections');

        // A teacher holds no packages.view: that section is absent, not zero.
        $this->assertSame(['students', 'courses', 'payments', 'sessions', 'upcoming_sessions', 'grading', 'upcoming_meetings'], array_keys($sections));
        $this->assertSame(['total' => 2, 'active' => 1], $sections['students']);
        $this->assertSame(['total' => 2, 'published' => 1], $sections['courses']);
        $this->assertEquals(['pending_count' => 1, 'pending_amount' => 100, 'approved_count' => 1, 'approved_amount' => 50], $sections['payments']);
        $this->assertSame(['total' => 3], $sections['sessions']);
        $this->assertSame(['Running', 'Tomorrow A'], array_column($sections['upcoming_sessions']['items'], 'title'));
        $this->assertSame(['Class A'], array_values(array_unique(array_column($sections['upcoming_sessions']['items'], 'class_name'))));
        $this->assertSame(1, $sections['grading']['pending_count']);

        // Teacher B sees exactly the other half.
        $other = $this->summary('teacher_b')->assertOk()->json('data.sections');
        $this->assertSame(['total' => 1, 'active' => 1], $other['students']);
        $this->assertSame(1, $other['payments']['pending_count']);
        $this->assertEquals(200, $other['payments']['pending_amount']);
        $this->assertSame(['Tomorrow B'], array_column($other['upcoming_sessions']['items'], 'title'));
    }

    public function test_assistant_without_assignments_or_delegation_counts_nothing_but_sees_its_sections(): void
    {
        $sections = $this->summary('assistant')->assertOk()->json('data.sections');

        $this->assertSame(['total' => 0, 'active' => 0], $sections['students']);
        $this->assertSame(0, $sections['payments']['pending_count']);
        $this->assertSame([], $sections['upcoming_sessions']['items']);
        $this->assertArrayNotHasKey('grading', $sections); // OD-52: an assistant does not grade
    }

    public function test_a_role_only_gets_the_sections_its_permissions_cover(): void
    {
        // Finance: students.view, packages.view, payments.view — no courses, sessions or grading.
        $finance = $this->summary('finance')->assertOk()->json('data.sections');
        $this->assertSame(['students', 'payments', 'packages'], array_keys($finance));
        $this->assertSame(2, $finance['payments']['pending_count']);

        // A student's students/courses/sessions/payments grants are learner scopes (self): no staff numbers. The only
        // section left is the active packages list, which the catalog lets students see (same as GET /packages).
        $this->assertSame(['packages'], array_keys($this->summary('student')->assertOk()->json('data.sections')));
    }

    public function test_sections_filter_returns_only_the_requested_sections_and_rejects_unknown_keys(): void
    {
        $this->summary('center_admin', 'students,payments')->assertOk()
            ->assertJsonPath('data.sections.students.total', 4)
            ->assertJsonMissingPath('data.sections.courses')
            ->assertJsonMissingPath('data.sections.sessions');

        // A requested section the caller may not see is still omitted.
        $none = $this->summary('teacher', 'packages')->assertOk();
        $this->assertSame([], $none->json('data.sections'));
        $this->assertStringContainsString('"sections":{}', $none->getContent(), 'always a JSON object, never []');

        $this->summary('center_admin', 'students,salaries')->assertStatus(422);
    }

    public function test_a_disabled_module_drops_its_sections(): void
    {
        $this->tenant->features()->updateOrCreate(['feature_key' => 'billing'], ['enabled' => false]);

        $sections = $this->summary('center_admin')->assertOk()->json('data.sections');
        $this->assertArrayNotHasKey('payments', $sections);
        $this->assertArrayNotHasKey('packages', $sections);
        $this->assertArrayHasKey('students', $sections);
    }

    public function test_upcoming_meetings_are_the_callers_own_and_not_over_and_carry_no_link(): void
    {
        $meeting = fn (string $title, Course $course, $start, string $status = 'scheduled') => Meeting::create(['title' => $title, 'provider' => 'google_meet', 'course_id' => $course->id, 'start_time' => $start, 'duration_minutes' => 60, 'status' => $status, 'join_url' => 'https://meet.test/'.Str::random(6), 'external_meeting_id' => 'mt-'.Str::random(8)]);
        $meeting('Later A', $this->courseA, now()->addHours(3));
        $meeting('Running A', $this->courseA, now()->subMinutes(30));
        $meeting('Over A', $this->courseA, now()->subHours(3));
        $meeting('Cancelled A', $this->courseA, now()->addHour(), 'cancelled');
        $meeting('Later B', $this->courseB, now()->addHours(4));

        $items = $this->summary('teacher', 'upcoming_meetings')->assertOk()->json('data.sections.upcoming_meetings.items');
        $this->assertSame(['Running A', 'Later A'], array_column($items, 'title'));
        $this->assertSame(['id', 'title', 'course_title', 'starts_at', 'duration_minutes', 'status'], array_keys($items[0]));
        $this->assertSame(['Running A', 'Later A', 'Later B'], array_column($this->summary('center_admin', 'upcoming_meetings')->json('data.sections.upcoming_meetings.items'), 'title'));
    }

    public function test_registrations_count_only_for_who_may_decide_on_them(): void
    {
        foreach (['pending', 'pending', 'approved'] as $i => $status) {
            StudentRegistrationRequest::create(['reference_code' => "R-$i", 'full_name' => "Student $i", 'national_id' => "1000$i", 'national_id_hash' => hash('sha256', "1000$i"), 'region' => 'r', 'governorate' => 'g', 'address' => 'a',
                'education_stage' => 'secondary', 'grade' => 1, 'student_phone' => "05000000$i", 'guardian_name' => 'g', 'guardian_phone' => '0511111111', 'email' => "r$i@dash.test", 'password_hash' => 'x', 'status' => $status]);
        }

        $this->summary('center_admin', 'registrations')->assertOk()->assertJsonPath('data.sections.registrations.pending_count', 2);
        // The assistant holds the permission, but no teacher allowed them yet: absent, not zero.
        $this->assertSame([], $this->summary('assistant', 'registrations')->assertOk()->json('data.sections'));
        $this->assertSame([], $this->summary('teacher', 'registrations')->assertOk()->json('data.sections'));
    }

    public function test_unauthenticated_request_is_rejected(): void
    {
        $this->withHeaders(['X-Tenant-Slug' => self::SLUG])->getJson('/api/v1/dashboard/summary')->assertUnauthorized();
        $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer not-a-token'])
            ->getJson('/api/v1/dashboard/summary')->assertUnauthorized();
    }

    public function test_another_tenants_data_is_never_counted_and_its_token_does_not_cross(): void
    {
        $other = $this->makeTenant('dash-other');
        app(RoleSynchronizer::class)->sync();
        $foreignAdmin = $this->staff('admin@other.test', 'center_admin');
        foreach (range(1, 3) as $i) {
            $u = TenantUser::create(['name' => "o$i", 'email' => "o$i@other.test", 'password' => Hash::make('secret123'), 'type' => 'student', 'status' => 'active']);
            Student::create(['user_id' => $u->id, 'student_code' => "O-$i", 'status' => 'active']);
        }
        Course::create(['code' => 'O-1', 'title' => 'Other', 'status' => 'published', 'is_free' => false]);

        // Back to the first organization.
        app(TenantDatabaseManager::class)->configureConnection($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);

        $sections = $this->summary('center_admin')->assertOk()->json('data.sections');
        $this->assertSame(4, $sections['students']['total']);
        $this->assertSame(3, $sections['courses']['total']);

        // The other organization's admin token is not valid here.
        $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.$foreignAdmin['token']])
            ->getJson('/api/v1/dashboard/summary')->assertUnauthorized();
        $this->assertNotSame($other->id, $this->tenant->id);
    }

    public function test_query_count_does_not_grow_with_the_number_of_rows(): void
    {
        foreach (['center_admin', 'teacher'] as $actor) {
            $this->summary($actor)->assertOk(); // warm-up: token last_used_at, role cache
        }
        $before = ['center_admin' => $this->countQueries('center_admin'), 'teacher' => $this->countQueries('teacher')];

        $student = Student::first();
        $package = Package::where('code', 'PKG-A')->firstOrFail();
        foreach (range(1, 15) as $i) {
            $this->studentIn($this->classA, 'active');
            $this->classSession($this->classA, 'scheduled', now()->addDays($i), "Extra $i");
            $this->payment($student, $package, 'pending', 10);
            Course::create(['code' => "A-X$i", 'title' => "Extra $i", 'teacher_staff_id' => $this->actors['teacher']['staff']->id, 'status' => 'published', 'is_free' => false]);
            $this->pendingSubmission($this->courseA, $student);
        }

        $this->assertSame($before['center_admin'], $this->countQueries('center_admin'));
        $this->assertSame($before['teacher'], $this->countQueries('teacher'));
        $this->assertSame(UpcomingSessionsSection::LIST_LIMIT, count($this->summary('teacher')->json('data.sections.upcoming_sessions.items')));
    }

    private function countQueries(string $actor): int
    {
        if (! $this->listening) {
            DB::listen(function () {
                $this->queries++;
            });
            $this->listening = true;
        }

        $this->queries = 0;
        $this->summary($actor)->assertOk();

        return $this->queries;
    }

    private function summary(string $actor, ?string $sections = null)
    {
        $url = '/api/v1/dashboard/summary'.($sections !== null ? '?sections='.$sections : '');

        return $this->withHeaders(['X-Tenant-Slug' => self::SLUG, 'Authorization' => 'Bearer '.$this->actors[$actor]['token']])->getJson($url);
    }

    private function makeTenant(string $slug): Tenant
    {
        $tenant = Tenant::create(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => str_replace('-', '_', $slug).'_'.uniqid(), 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => $slug.'.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);

        return $tenant;
    }

    private function studentIn(SchoolClass $class, string $status): Student
    {
        $code = 'STU-'.Str::upper(Str::random(8));
        $u = TenantUser::create(['name' => $code, 'email' => strtolower($code).'@dash.test', 'password' => Hash::make('secret123'), 'type' => 'student', 'status' => 'active']);
        $student = Student::create(['user_id' => $u->id, 'student_code' => $code, 'status' => $status]);
        $class->students()->attach($student->id, ['id' => (string) Str::uuid(), 'status' => 'active']);

        return $student;
    }

    private function classSession(SchoolClass $class, string $status, $startsAt, string $title): ClassSession
    {
        return ClassSession::create(['class_id' => $class->id, 'title' => $title, 'starts_at' => $startsAt, 'ends_at' => (clone $startsAt)->addHour(), 'status' => $status]);
    }

    private function package(string $code, Course $course): Package
    {
        $package = Package::create(['code' => $code, 'name' => $code, 'price' => 100, 'currency' => 'SAR', 'status' => 'active']);
        PackageEntitlement::create(['package_id' => $package->id, 'entitlement_key' => 'course:'.$course->id]);

        return $package;
    }

    private function payment(Student $student, Package $package, string $status, int $amount): void
    {
        PaymentRequest::create([
            'student_id' => $student->id,
            'package_id' => $package->id,
            'amount' => $amount,
            'currency' => 'SAR',
            'payment_method' => 'bank_transfer',
            'status' => $status,
            'submitted_at' => now(),
        ]);
    }

    private function pendingSubmission(Course $course, Student $student): void
    {
        $assignment = Assignment::create(['course_id' => $course->id, 'title' => 'Homework', 'status' => 'published', 'points_possible' => 10]);
        AssignmentSubmission::create(['assignment_id' => $assignment->id, 'student_id' => $student->id, 'attempt_number' => 1, 'submitted_at' => now(), 'status' => 'submitted']);
    }

    private function user(string $email, string $type, string $role): array
    {
        $user = TenantUser::create(['name' => $email, 'email' => $email, 'password' => Hash::make('secret123'), 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return ['user' => $user, 'token' => TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function staff(string $email, string $role): array
    {
        $u = $this->user($email, 'staff', $role);
        $u['staff'] = Staff::create(['user_id' => $u['user']->id, 'staff_type' => $role === 'center_admin' ? 'admin' : $role, 'status' => 'active']);

        return $u;
    }
}
