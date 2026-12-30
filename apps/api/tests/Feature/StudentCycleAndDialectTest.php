<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Entitlement;
use App\Models\Exam;
use App\Models\Lesson;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\Dialect;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

class StudentCycleAndDialectTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    public function test_public_config_resolves_dialect_from_geo_ip_headers(): void
    {
        $eg = $this->getJson('/api/v1/public/config', ['CF-IPCountry' => 'EG']);
        $eg->assertOk()
            ->assertHeader('X-Dialect', 'eg')
            ->assertJsonPath('data.dialect', 'eg');

        $sa = $this->getJson('/api/v1/public/config', ['CF-IPCountry' => 'SA']);
        $sa->assertOk()
            ->assertHeader('X-Dialect', 'sa')
            ->assertJsonPath('data.dialect', 'sa');

        $us = $this->getJson('/api/v1/public/config', ['CF-IPCountry' => 'US']);
        $us->assertOk()
            ->assertHeader('X-Dialect', 'sa')
            ->assertJsonPath('data.dialect', 'sa');

        Dialect::setCurrent(Dialect::SAUDI);
    }

    public function test_dialect_localizes_saudi_text_to_egyptian_only_when_egyptian(): void
    {
        Dialect::setCurrent(Dialect::EGYPTIAN);
        $this->assertSame('مقدرناش نوافق على طلبك', Dialect::localize('ما قدرنا نوافق على طلبك'));

        Dialect::setCurrent(Dialect::SAUDI);
        $this->assertSame('ما قدرنا نوافق على طلبك', Dialect::localize('ما قدرنا نوافق على طلبك'));
    }

    public function test_full_teacher_and_two_students_cycle(): void
    {
        Storage::fake('local');

        $tenant = $this->makeAcademy('cycle-'.Str::lower(Str::random(6)));

        // 1. Teacher account (owner + teacher staff) logs in
        $teacherUser = TenantUser::create([
            'name' => 'Teacher One',
            'email' => 'teacher@example.com',
            'password' => 'password123',
            'type' => 'staff',
            'status' => 'active',
        ]);
        $teacherStaff = Staff::create([
            'user_id' => $teacherUser->id,
            'staff_type' => 'teacher',
        ]);
        $teacherUser->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);

        $teacherLogin = $this->postJson('/api/v1/auth/login', [
            'identifier' => 'teacher@example.com',
            'password' => 'password123',
        ], ['X-Tenant-Slug' => $tenant->slug]);
        $teacherLogin->assertOk();
        $teacherHeaders = ['Authorization' => 'Bearer '.$teacherLogin->json('data.token'), 'X-Tenant-Slug' => $tenant->slug];

        // 2. Teacher creates & publishes course, lesson, and uploads diverse files
        $course = Course::create([
            'teacher_staff_id' => $teacherStaff->id,
            'title' => 'Physics 101',
            'code' => 'PHYS-101',
            'is_public' => true,
            'status' => 'published',
        ]);
        $lesson = Lesson::create([
            'course_id' => $course->id,
            'title' => 'Kinematics',
            'type' => 'text',
            'status' => 'published',
            'sort_order' => 1,
        ]);

        // The public academy page shows the published course
        $this->getJson('/api/v1/public/academy/courses', ['X-Tenant-Slug' => $tenant->slug])
            ->assertOk()->assertSee('Physics 101');

        $pdfRes = $this->post("/api/v1/lessons/{$lesson->id}/materials", [
            'title' => 'Lecture Notes',
            'kind' => 'file',
            'file' => UploadedFile::fake()->create('notes.pdf', 100, 'application/pdf'),
        ], $teacherHeaders);
        $pdfRes->assertCreated();
        $materialId = $pdfRes->json('data.material.id');

        $this->post("/api/v1/lessons/{$lesson->id}/materials", [
            'title' => 'Diagram',
            'kind' => 'file',
            'file' => UploadedFile::fake()->image('board.png'),
        ], $teacherHeaders)->assertCreated();

        $this->post("/api/v1/lessons/{$lesson->id}/materials", [
            'title' => 'Archive',
            'kind' => 'file',
            'file' => UploadedFile::fake()->create('pack.zip', 50, 'application/zip'),
        ], $teacherHeaders)->assertCreated();

        $this->post("/api/v1/lessons/{$lesson->id}/materials", [
            'title' => 'Unsafe',
            'kind' => 'file',
            'file' => UploadedFile::fake()->create('evil.php', 10, 'application/x-php'),
        ], $teacherHeaders + ['Accept' => 'application/json'])->assertStatus(422);

        // 3. Teacher creates a published assignment and a draft assignment
        $assignment = Assignment::create([
            'course_id' => $course->id,
            'title' => 'HW 1',
            'points_possible' => 20,
            'status' => 'published',
        ]);
        $draftAssignment = Assignment::create([
            'course_id' => $course->id,
            'title' => 'Draft HW',
            'points_possible' => 10,
            'status' => 'draft',
        ]);

        // 4. Teacher creates exam + adds 2 questions (verifying total_points updates after Q2)
        $exam = Exam::create([
            'course_id' => $course->id,
            'title' => 'Quiz 1',
            'status' => 'published',
            'duration_minutes' => 30,
            'total_points' => 0,
            'max_attempts' => 1,
            'allow_split_sessions' => true,
            'is_published' => true,
            'show_results' => 'after_submit',
        ]);

        $q1 = $this->postJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/questions", [
            'question_type' => 'multiple_choice',
            'question_text' => '2 + 2 = ?',
            'options' => ['3', '4', '5'],
            'correct_answer' => '4',
            'points' => 5,
        ], $teacherHeaders)->assertCreated()->json('data.question');

        $q2 = $this->postJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/questions", [
            'question_type' => 'true_false',
            'question_text' => 'Earth orbits the Sun.',
            'correct_answer' => 'true',
            'points' => 5,
        ], $teacherHeaders)->assertCreated()->json('data.question');

        $this->assertEquals(10, (float) $exam->fresh()->total_points);

        // 5. Create TWO students for the same teacher and log both in
        $studentRole = Role::where('name', 'student')->firstOrFail();
        $students = [];
        foreach ([1, 2] as $i) {
            $u = TenantUser::create([
                'name' => "Student {$i}",
                'email' => "student{$i}@example.com",
                'password' => 'password123',
                'type' => 'student',
                'status' => 'active',
            ]);
            $s = Student::create([
                'user_id' => $u->id,
                'student_code' => "STU-200{$i}",
                'status' => 'active',
            ]);
            $u->roles()->attach($studentRole->id);
            Enrollment::create([
                'student_id' => $s->id,
                'course_id' => $course->id,
                'status' => 'active',
                'enrolled_at' => now(),
            ]);
            Entitlement::create([
                'student_id' => $s->id,
                'entitlement_key' => "course:{$course->id}",
                'is_active' => true,
            ]);

            $login = $this->postJson('/api/v1/auth/login', [
                'identifier' => "student{$i}@example.com",
                'password' => 'password123',
            ], ['X-Tenant-Slug' => $tenant->slug]);
            $login->assertOk();

            $students[] = [
                'student' => $s,
                'headers' => ['Authorization' => 'Bearer '.$login->json('data.token'), 'X-Tenant-Slug' => $tenant->slug],
            ];
        }

        // 6. Both students complete course, materials, assignments, and exams
        foreach ($students as $idx => $entry) {
            $h = $entry['headers'];
            $this->getJson("/api/v1/courses/{$course->id}", $h)->assertOk();
            $this->get("/api/v1/materials/{$materialId}/download", $h)->assertOk();

            // Draft assignment must be hidden and un-submittable
            $this->getJson("/api/v1/courses/{$course->id}/assignments/{$draftAssignment->id}", $h)->assertNotFound();
            $this->postJson("/api/v1/courses/{$course->id}/assignments/{$draftAssignment->id}/submit", [
                'content' => 'Should fail',
            ], $h)->assertStatus(422);

            // Submit published assignment
            $subId = $this->postJson("/api/v1/courses/{$course->id}/assignments/{$assignment->id}/submit", [
                'content' => 'Student solution '.($idx + 1),
            ], $h)->assertCreated()->json('data.submission.id');

            // Teacher grades assignment; before publish, student must not see score
            $this->postJson("/api/v1/courses/{$course->id}/assignments/{$assignment->id}/submissions/{$subId}/grade", [
                'score' => 18 + $idx,
                'feedback' => 'Great work',
            ], $teacherHeaders)->assertOk();

            $beforePub = $this->getJson("/api/v1/courses/{$course->id}/assignments/{$assignment->id}", $h)->assertOk();
            $this->assertNull($beforePub->json('data.student_submission.score'));

            // Start & submit exam (verify split_sessions flag is present on start)
            $startRes = $this->postJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/start", [], $h)
                ->assertCreated()
                ->assertJsonPath('data.split_sessions', true);
            $attemptId = $startRes->json('data.attempt.id');

            // Answers are saved one by one while the student works; submitting only closes the attempt.
            foreach ([[$q1['id'], '4'], [$q2['id'], 'true']] as [$questionId, $answer]) {
                $this->postJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/attempts/{$attemptId}/answers", [
                    'question_id' => $questionId, 'answer_text' => $answer,
                ], $h)->assertOk();
            }
            $this->postJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/attempts/{$attemptId}/submit", [], $h)->assertOk();

            $this->getJson("/api/v1/courses/{$course->id}/exams/{$exam->id}/attempts/{$attemptId}/results", $h)
                ->assertOk()
                ->assertJsonPath('data.attempt.score', '10.00');
        }

        // Publish assignment grades and verify both students now see their scores
        $this->postJson("/api/v1/courses/{$course->id}/assignments/{$assignment->id}/publish-grades", [], $teacherHeaders)
            ->assertOk();

        foreach ($students as $idx => $entry) {
            $afterPub = $this->getJson("/api/v1/courses/{$course->id}/assignments/{$assignment->id}", $entry['headers'])->assertOk();
            $this->assertEquals(18 + $idx, (float) $afterPub->json('data.student_submission.score'));
        }
    }
}
