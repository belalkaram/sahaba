<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantFeature;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** DAC-1: switching `assessment` off lets a student finish the attempt they are in, and nothing else. */
class OpenExamAttemptExemptionTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private Course $course;

    private Exam $exam;

    private Question $question;

    private Student $student;

    private string $token;

    private string $ownerToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->buildAcademy();
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    /** Builds an academy and makes it the current one for the helpers below. */
    private function buildAcademy(): void
    {
        $slug = 'open-'.Str::lower(Str::random(6));
        $this->tenant = Tenant::create(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $this->tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);
        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        $db->configureConnection($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $owner = $this->user('owner', 'staff');
        $this->ownerToken = TenantToken::createTokenFor($owner)['plainTextToken'];
        $teacher = Staff::create(['user_id' => $this->user('teacher', 'staff')->id, 'staff_type' => 'teacher', 'status' => 'active']);
        $this->course = Course::create(['teacher_staff_id' => $teacher->id, 'title' => 'Math', 'code' => 'M-'.Str::random(4), 'status' => 'published', 'is_free' => true]);
        $this->exam = $this->newExam();
        $this->question = Question::create(['exam_id' => $this->exam->id, 'question_text' => '1+1?', 'question_type' => 'short_answer', 'points' => 10, 'correct_answer' => '2', 'sort_order' => 1]);
        [$this->student, $this->token] = $this->enrolledStudent();
    }

    private function newExam(array $attributes = []): Exam
    {
        return Exam::create(array_merge(['course_id' => $this->course->id, 'title' => 'Quiz', 'duration_minutes' => 15, 'total_points' => 10, 'max_attempts' => 3, 'status' => 'published', 'is_published' => true], $attributes));
    }

    private function user(string $role, string $type): TenantUser
    {
        $user = TenantUser::create(['name' => $role, 'email' => Str::random(8).'@open.test', 'password' => bcrypt('x'), 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return $user;
    }

    /** @return array{0: Student, 1: string} */
    private function enrolledStudent(): array
    {
        $user = $this->user('student', 'student');
        $student = Student::create(['user_id' => $user->id, 'student_code' => 'S-'.Str::random(5), 'status' => 'active']);
        Enrollment::create(['student_id' => $student->id, 'course_id' => $this->course->id, 'status' => 'active', 'enrolled_at' => now()]);

        return [$student, TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function examCall(string $method, string $path, array $body = [], ?string $token = null): TestResponse
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => 'Bearer '.($token ?? $this->token)])
            ->json($method, "/api/v1/courses/{$this->course->id}/exams{$path}", $body);
    }

    private function startAttempt(): string
    {
        return $this->examCall('POST', "/{$this->exam->id}/start")->assertCreated()->json('data.attempt.id');
    }

    private function switchAssessmentOff(): void
    {
        TenantFeature::updateOrCreate(['tenant_id' => $this->tenant->id, 'feature_key' => 'assessment'], ['enabled' => false]);
    }

    private function assertClosed(TestResponse $response): void
    {
        $response->assertForbidden()->assertJsonPath('error.code', 'MODULE_DISABLED');
    }

    /** @return array<string, array{0: string, 1: string, 2: array<string, string>}> */
    private function attemptCalls(string $attemptId): array
    {
        $base = "/{$this->exam->id}/attempts/{$attemptId}";

        return [
            'active' => ['GET', "/{$this->exam->id}/active-attempt", []],
            'read' => ['GET', $base, []],
            'answer' => ['POST', "{$base}/answers", ['question_id' => $this->question->id, 'answer_text' => '2']],
            'heartbeat' => ['POST', "{$base}/heartbeat", []],
            'integrity' => ['POST', "{$base}/integrity-events", ['type' => 'copy_attempt']],
            'submit' => ['POST', "{$base}/submit", []],
        ];
    }

    public function test_student_finishes_the_attempt_they_started(): void
    {
        $attemptId = $this->startAttempt();
        $this->switchAssessmentOff();

        foreach ($this->attemptCalls($attemptId) as [$method, $path, $body]) {
            $this->examCall($method, $path, $body)->assertOk();
        }

        $attempt = ExamAttempt::findOrFail($attemptId);
        $this->assertSame('submitted', $attempt->status);
        $this->assertEquals(10, $attempt->score);

        // Finished: the exemption ends with it.
        foreach ($this->attemptCalls($attemptId) as [$method, $path, $body]) {
            $this->assertClosed($this->examCall($method, $path, $body));
        }
    }

    public function test_everything_else_stays_closed_during_the_attempt(): void
    {
        $attemptId = $this->startAttempt();
        $second = $this->newExam();
        $this->switchAssessmentOff();

        $this->assertClosed($this->examCall('POST', "/{$this->exam->id}/start"));
        $this->assertClosed($this->examCall('POST', "/{$second->id}/start"));
        $this->assertClosed($this->examCall('GET', "/{$second->id}/active-attempt"));
        // The attempt is only reachable under its own exam.
        $this->assertClosed($this->examCall('GET', "/{$second->id}/attempts/{$attemptId}"));
        $this->assertClosed($this->examCall('GET', ''));
        $this->assertClosed($this->examCall('GET', "/{$this->exam->id}"));
        $this->assertClosed($this->examCall('GET', "/{$this->exam->id}/questions"));
        $this->assertClosed($this->examCall('GET', "/{$this->exam->id}/attempts/{$attemptId}/results"));
        $this->assertClosed($this->examCall('GET', "/{$this->exam->id}/attempts/not-a-uuid"));
    }

    public function test_only_the_owner_of_the_attempt_is_exempt(): void
    {
        $attemptId = $this->startAttempt();
        [, $classmate] = $this->enrolledStudent();
        $this->switchAssessmentOff();

        foreach ($this->attemptCalls($attemptId) as [$method, $path, $body]) {
            $this->assertClosed($this->examCall($method, $path, $body, $classmate));
            $this->assertClosed($this->examCall($method, $path, $body, $this->ownerToken));
        }
        $this->withHeaders(['Authorization' => ''])
            ->getJson("/api/v1/courses/{$this->course->id}/exams/{$this->exam->id}/active-attempt")->assertUnauthorized();
        $this->assertSame('in_progress', ExamAttempt::findOrFail($attemptId)->status);
    }

    public function test_no_exemption_once_the_server_side_time_is_over(): void
    {
        $attemptId = $this->startAttempt();
        $this->switchAssessmentOff();
        $this->travel(16)->minutes();

        $calls = $this->attemptCalls($attemptId);
        [$submitMethod, $submitPath] = $calls['submit'];
        unset($calls['submit']);
        foreach ($calls as [$method, $path, $body]) {
            $this->assertClosed($this->examCall($method, $path, $body));
        }

        // The page submits when its clock reaches zero, which is already late on the server: handing in still works.
        $this->examCall($submitMethod, $submitPath)->assertOk();
        $this->assertSame('submitted', ExamAttempt::findOrFail($attemptId)->status);
        $this->assertClosed($this->examCall($submitMethod, $submitPath));
    }

    public function test_question_picture_opens_during_the_attempt_but_never_its_model_answer(): void
    {
        $attemptId = $this->startAttempt();
        [, $classmate] = $this->enrolledStudent();
        $this->switchAssessmentOff();
        $image = "/{$this->exam->id}/questions/{$this->question->id}/image";

        // This question has no picture: 404 from the controller proves the module check let the student through.
        $this->examCall('GET', $image)->assertNotFound()->assertJsonPath('error.code', 'IMAGE_NOT_FOUND');
        $this->assertClosed($this->examCall('GET', $image.'?variant=model_answer'));
        $this->assertClosed($this->examCall('GET', $image, [], $classmate));

        $this->examCall('POST', "/{$this->exam->id}/attempts/{$attemptId}/submit")->assertOk();
        $this->assertClosed($this->examCall('GET', $image));
    }

    public function test_split_session_attempt_is_exempt_only_inside_its_time_budget(): void
    {
        $this->exam->update(['allow_split_sessions' => true, 'closes_at' => now()->addDays(3)]);
        $attemptId = $this->startAttempt();
        $this->switchAssessmentOff();

        $this->travel(1)->days();
        $this->token = TenantToken::createTokenFor($this->student->user)['plainTextToken']; // the first one expired
        $this->examCall('POST', "/{$this->exam->id}/attempts/{$attemptId}/heartbeat", ['resume' => true])->assertOk()->assertJsonPath('data.expired', false);

        ExamAttempt::whereKey($attemptId)->update(['time_used_seconds' => 15 * 60]);
        $this->assertClosed($this->examCall('POST', "/{$this->exam->id}/attempts/{$attemptId}/heartbeat"));
    }

    public function test_attempt_of_another_academy_gives_no_exemption(): void
    {
        $attemptId = $this->startAttempt();
        $foreign = $this->attemptCalls($attemptId);
        $foreignCourse = $this->course;

        $this->buildAcademy();
        $this->switchAssessmentOff();
        $this->course = $foreignCourse;

        foreach ($foreign as [$method, $path, $body]) {
            $this->assertClosed($this->examCall($method, $path, $body));
        }
    }
}
