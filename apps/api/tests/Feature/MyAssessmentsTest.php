<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ParentProfile;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * PERF-10: GET /me/assignments and GET /me/exams return the authenticated student's items, only from courses
 * they are actively enrolled in, in their own tenant, with only their own work and only released scores.
 * Real system roles from the permission catalog (RoleSynchronizer), no ad-hoc permissions.
 */
class MyAssessmentsTest extends TestCase
{
    use RefreshDatabase;

    private string $slug;

    private Tenant $tenant;

    private Staff $teacher;

    private Student $student;

    private string $studentToken;

    protected function setUp(): void
    {
        parent::setUp();

        $this->slug = 'myassess-'.strtolower(Str::random(6));
        $this->tenant = $this->makeTenant($this->slug);

        $this->teacher = $this->staffMember('teacher', 'teacher');
        [$this->student, $this->studentToken] = $this->studentAccount('me');
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    private function makeTenant(string $slug): Tenant
    {
        $tenant = Tenant::create(['name' => 'School '.$slug, 'slug' => $slug, 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.str_replace('-', '_', $slug), 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        app(TenantContext::class)->setTenant($tenant);
        $db->configureConnection($tenant);
        app(RoleSynchronizer::class)->sync();

        return $tenant;
    }

    private function useTenant(Tenant $tenant): void
    {
        app(TenantContext::class)->setTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
    }

    private function user(string $tag, string $type, string $role): TenantUser
    {
        $user = TenantUser::create(['name' => "User $tag", 'email' => "$tag-".Str::random(4).'@myassess.test', 'password' => bcrypt('x'), 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return $user;
    }

    private function staffMember(string $tag, string $role): Staff
    {
        return Staff::create(['user_id' => $this->user($tag, 'staff', $role)->id, 'staff_type' => 'teacher', 'status' => 'active']);
    }

    /** @return array{0: Student, 1: string} */
    private function studentAccount(string $tag): array
    {
        $user = $this->user($tag, 'student', 'student');
        $student = Student::create(['user_id' => $user->id, 'student_code' => 'S-'.Str::random(5), 'status' => 'active']);

        return [$student, TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function course(string $title, ?string $enrollmentStatus = 'active', ?Student $student = null): Course
    {
        $course = Course::create(['teacher_staff_id' => $this->teacher->id, 'title' => $title, 'code' => 'C-'.Str::random(4), 'status' => 'published', 'is_free' => true]);
        if ($enrollmentStatus !== null) {
            Enrollment::create(['student_id' => ($student ?? $this->student)->id, 'course_id' => $course->id, 'status' => $enrollmentStatus]);
        }

        return $course;
    }

    private function assignment(Course $course, string $title, string $status = 'published', array $extra = []): Assignment
    {
        return Assignment::create(['course_id' => $course->id, 'title' => $title, 'status' => $status, 'points_possible' => 10, ...$extra]);
    }

    private function exam(Course $course, string $title, string $status = 'published', array $extra = []): Exam
    {
        return Exam::create([
            'course_id' => $course->id, 'title' => $title, 'status' => $status, 'is_published' => $status === 'published',
            'duration_minutes' => 10, 'max_attempts' => 1, 'show_results' => 'after_publish', 'total_points' => 10,
            ...$extra,
        ]);
    }

    private function fetch(string $uri, ?string $token = null, ?string $slug = null)
    {
        return $this->withHeaders(['X-Tenant-Slug' => $slug ?? $this->slug, 'Authorization' => 'Bearer '.($token ?? $this->studentToken)])->getJson($uri);
    }

    /** @return list<string> */
    private function titles($response): array
    {
        $titles = array_column($response->assertOk()->json('data'), 'title');
        sort($titles);

        return $titles;
    }

    public function test_student_sees_only_published_items_of_active_enrollments(): void
    {
        $enrolled = $this->course('Enrolled');
        $dropped = $this->course('Dropped', 'dropped');
        $notEnrolled = $this->course('Published but not enrolled', null);

        $this->assignment($enrolled, 'A visible');
        $this->assignment($enrolled, 'A draft', 'draft');
        $this->assignment($enrolled, 'A archived', 'archived');
        $this->assignment($dropped, 'A dropped course');
        $this->assignment($notEnrolled, 'A not enrolled');

        $this->exam($enrolled, 'E visible');
        $this->exam($enrolled, 'E draft', 'draft');
        $this->exam($enrolled, 'E closed', 'closed');
        $this->exam($enrolled, 'E archived', 'archived');
        $this->exam($dropped, 'E dropped course');
        $this->exam($notEnrolled, 'E not enrolled');

        $assignments = $this->fetch('/api/v1/me/assignments');
        $this->assertSame(['A visible'], $this->titles($assignments));
        $assignments->assertJsonPath('data.0.course.id', $enrolled->id)
            ->assertJsonPath('data.0.course.title', 'Enrolled')
            ->assertJsonPath('data.0.my_status', 'pending')
            ->assertJsonPath('meta.pagination.total', 1);

        $exams = $this->fetch('/api/v1/me/exams');
        $this->assertSame(['E visible'], $this->titles($exams));
        $exams->assertJsonPath('data.0.course.id', $enrolled->id)->assertJsonPath('data.0.my_status', 'not_started');
    }

    public function test_per_course_lists_apply_the_same_learner_visibility(): void
    {
        $course = $this->course('Course');
        $this->assignment($course, 'Published');
        $this->assignment($course, 'Draft', 'draft');
        $this->exam($course, 'Exam published');
        $this->exam($course, 'Exam draft', 'draft');

        $studentAssignments = array_column($this->fetch("/api/v1/courses/{$course->id}/assignments")->assertOk()->json('data.assignments'), 'title');
        $this->assertSame(['Published'], $studentAssignments);
        $studentExams = array_column($this->fetch("/api/v1/courses/{$course->id}/exams")->assertOk()->json('data.exams'), 'title');
        $this->assertSame(['Exam published'], $studentExams);

        // The course teacher still sees drafts.
        $teacherToken = TenantToken::createTokenFor($this->teacher->user)['plainTextToken'];
        $teacherAssignments = array_column($this->fetch("/api/v1/courses/{$course->id}/assignments", $teacherToken)->assertOk()->json('data.assignments'), 'title');
        sort($teacherAssignments);
        $this->assertSame(['Draft', 'Published'], $teacherAssignments);
    }

    public function test_assignment_score_and_feedback_hidden_until_grade_is_published(): void
    {
        $course = $this->course('Course');
        $assignment = $this->assignment($course, 'Homework');
        $submission = AssignmentSubmission::create([
            'assignment_id' => $assignment->id, 'student_id' => $this->student->id, 'attempt_number' => 1,
            'submitted_at' => now(), 'status' => 'graded', 'score' => 7, 'feedback' => 'Secret feedback', 'is_grade_published' => false,
        ]);

        $this->fetch('/api/v1/me/assignments')
            ->assertJsonPath('data.0.my_status', 'submitted')
            ->assertJsonPath('data.0.my_submission.status', 'submitted')
            ->assertJsonPath('data.0.my_submission.score', null)
            ->assertJsonPath('data.0.my_submission.feedback', null);

        $submission->update(['is_grade_published' => true]);

        $response = $this->fetch('/api/v1/me/assignments')
            ->assertJsonPath('data.0.my_status', 'graded')
            ->assertJsonPath('data.0.my_submission.feedback', 'Secret feedback');
        $this->assertEquals(7, $response->json('data.0.my_submission.score'));
    }

    public function test_exam_score_hidden_until_released(): void
    {
        $course = $this->course('Course');
        $exam = $this->exam($course, 'After publish');
        ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $this->student->id, 'attempt_number' => 1, 'started_at' => now(), 'submitted_at' => now(), 'status' => 'graded', 'score' => 8]);
        $immediate = $this->exam($course, 'After submit', 'published', ['show_results' => 'after_submit']);
        ExamAttempt::create(['exam_id' => $immediate->id, 'student_id' => $this->student->id, 'attempt_number' => 1, 'started_at' => now(), 'submitted_at' => now(), 'status' => 'submitted', 'score' => 6]);

        $byTitle = collect($this->fetch('/api/v1/me/exams')->assertOk()->json('data'))->keyBy('title');
        $this->assertSame('submitted', $byTitle['After publish']['my_status']);
        $this->assertNull($byTitle['After publish']['my_attempt']['score']);
        $this->assertSame(1, $byTitle['After publish']['my_attempts_count']);
        $this->assertFalse($byTitle['After publish']['can_attempt']);
        $this->assertSame('graded', $byTitle['After submit']['my_status']);
        $this->assertEquals(6, $byTitle['After submit']['my_attempt']['score']);

        $exam->update(['is_grades_published' => true]);

        $byTitle = collect($this->fetch('/api/v1/me/exams')->assertOk()->json('data'))->keyBy('title');
        $this->assertSame('graded', $byTitle['After publish']['my_status']);
        $this->assertEquals(8, $byTitle['After publish']['my_attempt']['score']);
    }

    public function test_another_students_submission_and_attempt_never_leak(): void
    {
        [$other] = $this->studentAccount('other');
        $course = $this->course('Shared');
        Enrollment::create(['student_id' => $other->id, 'course_id' => $course->id, 'status' => 'active']);

        $assignment = $this->assignment($course, 'Homework');
        AssignmentSubmission::create(['assignment_id' => $assignment->id, 'student_id' => $other->id, 'attempt_number' => 1, 'submitted_at' => now(), 'status' => 'graded', 'score' => 9, 'is_grade_published' => true]);
        $exam = $this->exam($course, 'Exam', 'published', ['is_grades_published' => true]);
        ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $other->id, 'attempt_number' => 1, 'started_at' => now(), 'submitted_at' => now(), 'status' => 'graded', 'score' => 9]);

        $this->fetch('/api/v1/me/assignments')
            ->assertJsonPath('data.0.my_status', 'pending')
            ->assertJsonPath('data.0.my_submission', null);
        $this->fetch('/api/v1/me/exams')
            ->assertJsonPath('data.0.my_status', 'not_started')
            ->assertJsonPath('data.0.my_attempt', null)
            ->assertJsonPath('data.0.my_attempts_count', 0)
            ->assertJsonPath('data.0.can_attempt', true);
    }

    public function test_non_students_are_forbidden(): void
    {
        $teacherToken = TenantToken::createTokenFor($this->teacher->user)['plainTextToken'];
        $owner = $this->user('owner', 'staff', 'owner');
        $ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];
        $parent = $this->user('parent', 'parent', 'parent');
        ParentProfile::create(['user_id' => $parent->id, 'status' => 'active'])->students()->attach($this->student->id, ['relation_type' => 'father']);
        $parentToken = TenantToken::createTokenFor($parent)['plainTextToken'];

        foreach (['teacher' => $teacherToken, 'owner' => $ownerToken, 'parent' => $parentToken] as $role => $token) {
            foreach (['/api/v1/me/assignments', '/api/v1/me/exams'] as $uri) {
                $response = $this->fetch($uri, $token);
                $this->assertSame(403, $response->status(), "$role on $uri");
            }
        }

        $this->flushHeaders()->withHeaders(['X-Tenant-Slug' => $this->slug])->getJson('/api/v1/me/assignments')->assertUnauthorized();
    }

    public function test_other_tenant_items_are_never_returned(): void
    {
        $this->assignment($this->course('Home course'), 'Home homework');

        // Tenant B holds a row set that reuses the same student/user ids, enrolled and published.
        $studentId = $this->student->id;
        $userId = $this->student->user_id;
        $otherTenant = $this->makeTenant('myassess-b-'.strtolower(Str::random(5)));
        $foreignUser = TenantUser::forceCreate(['id' => $userId, 'name' => 'Twin', 'email' => 'twin@b.test', 'password' => bcrypt('x'), 'type' => 'student', 'status' => 'active']);
        $foreignUser->roles()->attach(Role::where('name', 'student')->firstOrFail()->id);
        Student::forceCreate(['id' => $studentId, 'user_id' => $userId, 'student_code' => 'B-1', 'status' => 'active']);
        $foreignTeacher = Staff::create(['user_id' => $this->user('b-teacher', 'staff', 'teacher')->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $foreignCourse = Course::create(['teacher_staff_id' => $foreignTeacher->id, 'title' => 'Foreign', 'code' => 'F-1', 'status' => 'published', 'is_free' => true]);
        Enrollment::create(['student_id' => $studentId, 'course_id' => $foreignCourse->id, 'status' => 'active']);
        Assignment::create(['course_id' => $foreignCourse->id, 'title' => 'Foreign homework', 'status' => 'published', 'points_possible' => 10]);

        $this->useTenant($this->tenant);

        $this->assertSame(['Home homework'], $this->titles($this->fetch('/api/v1/me/assignments')));
        // The tenant-A token is not a credential in tenant B.
        $this->fetch('/api/v1/me/assignments', null, $otherTenant->slug)->assertUnauthorized();
    }

    public function test_filters_and_bounded_paging(): void
    {
        $first = $this->course('First');
        $second = $this->course('Second');
        $this->assignment($first, 'Past', 'published', ['due_at' => now()->subDay()]);
        $this->assignment($first, 'Soon', 'published', ['due_at' => now()->addDay()]);
        $this->assignment($second, 'Later', 'published', ['due_at' => now()->addDays(3)]);

        $upcoming = $this->fetch('/api/v1/me/assignments?upcoming=1')->assertOk()->json('data');
        $this->assertSame(['Soon', 'Later'], array_column($upcoming, 'title'));

        $this->assertSame(['Later'], $this->titles($this->fetch("/api/v1/me/assignments?course_id={$second->id}")));

        $this->fetch('/api/v1/me/assignments?per_page=2')
            ->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.pagination.total', 3)
            ->assertJsonPath('meta.pagination.last_page', 2);

        $this->fetch('/api/v1/me/assignments?per_page=101')->assertStatus(422);
        $this->fetch('/api/v1/me/exams?course_id=not-a-uuid')->assertStatus(422);
    }

    public function test_query_count_does_not_grow_with_the_number_of_courses(): void
    {
        $seed = function (int $courses): void {
            for ($i = 0; $i < $courses; $i++) {
                $course = $this->course('Course '.Str::random(4));
                $assignment = $this->assignment($course, 'A '.$i);
                AssignmentSubmission::create(['assignment_id' => $assignment->id, 'student_id' => $this->student->id, 'attempt_number' => 1, 'submitted_at' => now(), 'status' => 'submitted']);
                $exam = $this->exam($course, 'E '.$i);
                ExamAttempt::create(['exam_id' => $exam->id, 'student_id' => $this->student->id, 'attempt_number' => 1, 'started_at' => now(), 'submitted_at' => now(), 'status' => 'submitted']);
            }
        };

        $queries = 0;
        // Reads only: the token's throttled last_used_at write is unrelated to the feed.
        DB::listen(function ($query) use (&$queries) {
            if (str_starts_with(strtolower(ltrim($query->sql)), 'select')) {
                $queries++;
            }
        });
        $count = function (string $uri) use (&$queries): int {
            $queries = 0;
            $this->fetch($uri)->assertOk();

            return $queries;
        };

        $seed(2);
        $smallAssignments = $count('/api/v1/me/assignments');
        $smallExams = $count('/api/v1/me/exams');

        $seed(6);
        $this->assertSame(8, $this->fetch('/api/v1/me/assignments')->json('meta.pagination.total'));
        $this->assertSame($smallAssignments, $count('/api/v1/me/assignments'));
        $this->assertSame($smallExams, $count('/api/v1/me/exams'));
    }
}
