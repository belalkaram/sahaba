<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Entitlement;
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
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * PERF-03: the student course outline and lesson list must cost a constant number of tenant queries,
 * whatever the number of lessons, while every lesson keeps exactly the same access decision.
 */
class LessonAccessQueryCountTest extends TestCase
{
    use RefreshDatabase;

    protected Tenant $tenant;

    protected Staff $teacher;

    protected Student $student;

    protected string $studentToken;

    protected string $teacherToken;

    protected function setUp(): void
    {
        parent::setUp();

        $slug = 'perf03-'.Str::lower(Str::random(6));
        $this->tenant = Tenant::create(['name' => 'Perf Academy', 'slug' => $slug, 'status' => 'active', 'modules' => ['online', 'billing']]);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $this->tenant->id, 'domain' => $slug.'.test.com', 'is_primary' => true]);

        $dbManager = app(TenantDatabaseManager::class);
        $dbManager->migrateTenant($this->tenant);
        $dbManager->configureConnection($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $teacherUser = TenantUser::create(['name' => 'Teacher', 'email' => 'teacher@perf.test', 'password' => bcrypt('secret123'), 'type' => 'staff', 'status' => 'active']);
        $teacherUser->roles()->attach(Role::where('name', 'teacher')->firstOrFail()->id);
        $this->teacher = Staff::create(['user_id' => $teacherUser->id, 'staff_type' => 'teacher']);
        $this->teacherToken = TenantToken::createTokenFor($teacherUser, 'api')['plainTextToken'];

        $studentUser = TenantUser::create(['name' => 'Student', 'email' => 'student@perf.test', 'password' => bcrypt('secret123'), 'type' => 'student', 'status' => 'active']);
        $studentUser->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        $this->student = Student::create(['user_id' => $studentUser->id, 'student_code' => 'STU-PERF']);
        $this->studentToken = TenantToken::createTokenFor($studentUser, 'api')['plainTextToken'];
    }

    /** A paid course with $lessons lessons: half in a module, half module-less, the first one a free preview. */
    private function course(int $lessons, bool $entitled): Course
    {
        $course = Course::create(['teacher_staff_id' => $this->teacher->id, 'title' => 'Course '.$lessons, 'status' => 'published', 'is_free' => false]);
        $module = $course->modules()->create(['title' => 'Module', 'sort_order' => 1]);

        for ($i = 1; $i <= $lessons; $i++) {
            $lesson = $course->lessons()->create([
                'module_id' => $i % 2 === 1 ? $module->id : null,
                'title' => 'Lesson '.$i,
                'type' => 'video',
                'status' => 'published',
                'is_free_preview' => $i === 1,
                'sort_order' => $i,
            ]);
            $lesson->materials()->create(['title' => 'Notes '.$i, 'kind' => 'link', 'url' => 'https://example.com/'.$i, 'sort_order' => 1]);
        }

        if ($entitled) {
            Enrollment::create(['student_id' => $this->student->id, 'course_id' => $course->id, 'status' => 'active', 'mode' => 'online', 'enrolled_at' => now()]);
            Entitlement::create(['student_id' => $this->student->id, 'entitlement_key' => 'course:'.$course->id, 'is_active' => true, 'reason' => 'test']);
        }

        return $course;
    }

    /** @return array{0: int, 1: TestResponse} tenant-connection queries run by the request */
    private function countTenantQueries(string $uri, string $token): array
    {
        $count = 0;
        $counting = true;
        DB::listen(function (QueryExecuted $query) use (&$count, &$counting) {
            if ($counting && $query->connectionName === 'tenant') {
                $count++;
            }
        });

        $response = $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => 'Bearer '.$token])->getJson($uri);
        $counting = false;
        $response->assertOk();

        return [$count, $response];
    }

    /** The first request of a test process runs one-time queries; keep them out of the 2-vs-20 comparison. */
    private function warmUp(Course $course, string $token): void
    {
        $this->countTenantQueries("/api/v1/courses/{$course->id}/lessons", $token);
    }

    public function test_student_outline_query_count_does_not_grow_with_lessons(): void
    {
        $small = $this->course(2, true);
        $large = $this->course(20, true);

        $this->warmUp($small, $this->studentToken);
        [$smallQueries] = $this->countTenantQueries("/api/v1/courses/{$small->id}/outline", $this->studentToken);
        [$largeQueries, $response] = $this->countTenantQueries("/api/v1/courses/{$large->id}/outline", $this->studentToken);

        $this->assertSame($smallQueries, $largeQueries, "outline: {$smallQueries} queries for 2 lessons, {$largeQueries} for 20");

        $lessons = collect($response->json('data.course.modules.0.lessons'))->merge($response->json('data.course.unassigned_lessons'));
        $this->assertCount(20, $lessons);
        $this->assertTrue($lessons->every(fn ($l) => $l['access']['allowed'] === true));
        $this->assertTrue($lessons->every(fn ($l) => count($l['materials']) === 1));
        $this->assertArrayNotHasKey('course', $lessons->first(), 'the course must not leak into each serialized lesson');
    }

    public function test_student_lesson_index_query_count_does_not_grow_with_lessons(): void
    {
        $small = $this->course(2, true);
        $large = $this->course(20, true);

        $this->warmUp($small, $this->studentToken);
        [$smallQueries] = $this->countTenantQueries("/api/v1/courses/{$small->id}/lessons", $this->studentToken);
        [$largeQueries, $response] = $this->countTenantQueries("/api/v1/courses/{$large->id}/lessons", $this->studentToken);

        $this->assertSame($smallQueries, $largeQueries, "lesson index: {$smallQueries} queries for 2 lessons, {$largeQueries} for 20");

        $lessons = collect($response->json('data.lessons'));
        $this->assertCount(20, $lessons);
        $this->assertTrue($lessons->every(fn ($l) => $l['access']['allowed'] === true));
        $this->assertArrayNotHasKey('course', $lessons->first(), 'the course must not leak into each serialized lesson');
    }

    public function test_access_decisions_are_unchanged_for_locked_course(): void
    {
        $course = $this->course(20, false);

        [, $outline] = $this->countTenantQueries("/api/v1/courses/{$course->id}/outline", $this->studentToken);
        $lessons = collect($outline->json('data.course.modules.0.lessons'))->merge($outline->json('data.course.unassigned_lessons'))->keyBy('title');

        $this->assertTrue($lessons['Lesson 1']['access']['allowed'], 'free preview stays open');
        $this->assertTrue($lessons->except('Lesson 1')->every(fn ($l) => $l['access']['allowed'] === false && $l['access']['reason'] === 'not_enrolled'));

        [, $index] = $this->countTenantQueries("/api/v1/courses/{$course->id}/lessons", $this->studentToken);
        $indexed = collect($index->json('data.lessons'))->keyBy('title');
        $this->assertTrue($indexed['Lesson 1']['access']['allowed']);
        $this->assertTrue($indexed->except('Lesson 1')->every(fn ($l) => $l['access']['allowed'] === false && $l['access']['reason'] === 'not_enrolled'));
    }

    public function test_teacher_lesson_index_query_count_does_not_grow_with_lessons(): void
    {
        $small = $this->course(2, false);
        $large = $this->course(20, false);

        $this->warmUp($small, $this->teacherToken);
        [$smallQueries] = $this->countTenantQueries("/api/v1/courses/{$small->id}/lessons", $this->teacherToken);
        [$largeQueries, $response] = $this->countTenantQueries("/api/v1/courses/{$large->id}/lessons", $this->teacherToken);

        $this->assertSame($smallQueries, $largeQueries, "teacher lesson index: {$smallQueries} queries for 2 lessons, {$largeQueries} for 20");
        $this->assertTrue(collect($response->json('data.lessons'))->every(fn ($l) => $l['access']['allowed'] === true), 'own course stays open to its teacher');
    }

    public function test_a_course_that_is_not_the_lessons_own_is_ignored(): void
    {
        $locked = $this->course(2, false);
        $open = $this->course(2, true);
        $paidLesson = $locked->lessons()->where('is_free_preview', false)->firstOrFail();

        $decision = (new ContentAccessPolicy)->canAccessLesson($this->student->user, $paidLesson, $open);

        $this->assertFalse($decision->isAllowed(), 'an unrelated open course must not unlock a locked lesson');
        $this->assertSame('not_enrolled', $decision->toArray()['reason']);
    }
}
