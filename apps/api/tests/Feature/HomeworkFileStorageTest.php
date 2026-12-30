<?php

namespace Tests\Feature;

use App\Domain\Platform\Services\TenantRemovalService;
use App\Models\Assignment;
use App\Models\AssignmentSubmission;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantProvisioningService;
use App\Tenancy\TenantRunner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Homework files on the disks the application really configures. Storage::fake() would create any disk it is asked
 * for, which is how an unconfigured one went unnoticed; here only the root folder is moved to a temporary one.
 */
class HomeworkFileStorageTest extends TestCase
{
    use RefreshDatabase;

    private const CONTENT = "%PDF-1.4\nhomework of student one\n%%EOF";

    private string $root;

    private array $a;

    private array $b;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = storage_path('framework/testing/homework-'.Str::random(8));
        config(['filesystems.disks.local.root' => $this->root]);
        Storage::forgetDisk('local');
        $this->a = $this->academy('homework-a');
        $this->b = $this->academy('homework-b');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    /** An academy with its real system roles, a course and its assignment, and one enrolled student. */
    private function academy(string $slug): array
    {
        $tenant = app(TenantProvisioningService::class)->provision(['name' => $slug, 'slug' => $slug, 'type' => 'organization',
            'owner' => ['name' => 'مالك', 'email' => 'owner@example.com', 'password' => 'Secret-123']]);

        return app(TenantRunner::class)->run($tenant, function () use ($tenant) {
            [$teacher, $teacherToken] = $this->person('teacher', 'teacher');
            $course = Course::create(['teacher_staff_id' => $teacher->id, 'title' => 'أحياء', 'code' => 'BIO-1', 'status' => 'published', 'is_free' => true]);
            [, $otherTeacherToken] = $this->person('teacher', 'other-teacher');
            [$student, $studentToken] = $this->person('student', 'student');
            [$classmate, $classmateToken] = $this->person('student', 'classmate');
            [, $outsiderToken] = $this->person('student', 'outsider');
            foreach ([$student, $classmate] as $enrolled) {
                Enrollment::create(['student_id' => $enrolled->id, 'course_id' => $course->id, 'status' => 'active', 'enrolled_at' => now()]);
            }
            $assignment = Assignment::create(['course_id' => $course->id, 'title' => 'واجب', 'points_possible' => 10, 'status' => 'published', 'allowed_file_types' => 'pdf']);

            return compact('tenant', 'course', 'assignment', 'student', 'teacherToken', 'otherTeacherToken', 'studentToken', 'classmateToken', 'outsiderToken');
        });
    }

    /** @return array{0: Staff|Student, 1: string} */
    private function person(string $role, string $name): array
    {
        $type = $role === 'student' ? 'student' : 'staff';
        $user = TenantUser::create(['name' => $name, 'email' => $name.'@example.com', 'password' => 'Secret-123', 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);
        $profile = $type === 'student'
            ? Student::create(['user_id' => $user->id, 'student_code' => 'STU-'.$name, 'status' => 'active'])
            : Staff::create(['user_id' => $user->id, 'staff_type' => 'teacher', 'status' => 'active']);

        return [$profile, TenantToken::createTokenFor($user)['plainTextToken']];
    }

    private function as(Tenant $tenant, ?string $token): static
    {
        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $tenant->slug, 'Accept' => 'application/json'] + ($token ? ['Authorization' => 'Bearer '.$token] : []));
    }

    private function upload(array $env, string $name = 'واجب الأحياء.pdf'): TestResponse
    {
        return $this->as($env['tenant'], $env['studentToken'])->post($this->url($env).'/submit', [
            'file' => UploadedFile::fake()->createWithContent($name, self::CONTENT),
        ]);
    }

    private function url(array $env): string
    {
        return "/api/v1/courses/{$env['course']->id}/assignments/{$env['assignment']->id}";
    }

    private function fileUrl(array $env, string $submissionId): string
    {
        return $this->url($env)."/submissions/{$submissionId}/file";
    }

    public function test_a_real_upload_is_kept_privately_per_academy_and_downloads_intact(): void
    {
        $submission = $this->upload($this->a)->assertCreated()->json('data.submission');

        $this->assertStringStartsWith("tenants/homework-a/assignments/{$this->a['assignment']->id}/", $submission['file_path']);
        $this->assertSame(self::CONTENT, file_get_contents($this->root.'/'.$submission['file_path']));
        $this->assertFalse(config('filesystems.disks.local.serve'));

        foreach (['studentToken', 'teacherToken'] as $who) {
            $download = $this->as($this->a['tenant'], $this->a[$who])->get($this->fileUrl($this->a, $submission['id']))->assertOk();
            $this->assertSame(self::CONTENT, $download->streamedContent(), $who);
            $this->assertStringStartsWith('attachment', $download->headers->get('Content-Disposition'));
            $this->assertStringContainsString(rawurlencode('واجب الأحياء.pdf'), $download->headers->get('Content-Disposition'));
        }
    }

    public function test_nobody_else_gets_the_file(): void
    {
        $id = $this->upload($this->a)->assertCreated()->json('data.submission.id');
        $url = $this->fileUrl($this->a, $id);

        foreach (['classmateToken', 'outsiderToken', 'otherTeacherToken'] as $who) {
            $this->assertSame(403, $this->as($this->a['tenant'], $this->a[$who])->get($url)->status(), $who);
        }
        $this->as($this->a['tenant'], null)->get($url)->assertUnauthorized();

        // Another academy: its own people do not find the submission, and its tokens do not open this academy.
        $this->as($this->b['tenant'], $this->b['teacherToken'])->get($url)->assertNotFound();
        $this->as($this->b['tenant'], $this->b['teacherToken'])->get($this->fileUrl($this->b, $id))->assertNotFound();
        $this->as($this->a['tenant'], $this->b['teacherToken'])->get($url)->assertUnauthorized();
    }

    public function test_a_path_of_another_academy_is_never_served(): void
    {
        $foreign = $this->upload($this->b)->assertCreated()->json('data.submission.file_path');
        $id = $this->upload($this->a)->assertCreated()->json('data.submission.id');

        foreach ([$foreign, 'tenants/homework-a/assignments/../../homework-b/'.Str::after($foreign, 'homework-b/')] as $path) {
            app(TenantRunner::class)->run($this->a['tenant'], fn () => AssignmentSubmission::whereKey($id)->update(['file_path' => $path]));
            $this->as($this->a['tenant'], $this->a['studentToken'])->get($this->fileUrl($this->a, $id))->assertNotFound()->assertJsonPath('error.code', 'FILE_NOT_FOUND');
        }
    }

    public function test_a_file_that_could_not_be_saved_is_not_reported_as_submitted(): void
    {
        File::ensureDirectoryExists($this->root.'/tenants/homework-a');
        file_put_contents($this->root.'/tenants/homework-a/assignments', 'a file where the folder should be');

        $this->upload($this->a)->assertStatus(500)->assertJsonPath('error.code', 'FILE_NOT_SAVED');
        $this->assertSame(0, app(TenantRunner::class)->run($this->a['tenant'], fn () => AssignmentSubmission::count()));
    }

    public function test_emptying_and_deleting_an_academy_remove_its_homework_files_only(): void
    {
        $removal = app(TenantRemovalService::class);

        foreach (['wipeData', 'delete'] as $method) {
            $env = $method === 'wipeData' ? $this->a : $this->academy('homework-c');
            $path = $this->upload($env)->assertCreated()->json('data.submission.file_path');
            $kept = $this->upload($this->b)->json('data.submission.file_path') ?? $kept;

            $this->assertFileExists($this->root.'/'.$path);
            $this->assertTrue($removal->{$method}($env['tenant'], null)['files_deleted']);
            $this->assertDirectoryDoesNotExist($this->root.'/tenants/'.$env['tenant']->slug.'/assignments');
            $this->assertFileExists($this->root.'/'.$kept);
        }
    }
}
