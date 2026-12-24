<?php

namespace Tests\Feature;

use App\Domain\Attendance\Services\ExamAttendanceGate;
use App\Models\Enrollment;
use App\Models\Meeting;
use App\Models\Staff;
use App\Models\Student;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\Feature\Concerns\MakesOfflineClass;
use Tests\TestCase;

/** A live has a beginning and an end, and its attendance is a separate line. */
class LiveAttendanceTest extends TestCase
{
    use MakesAcademy, MakesOfflineClass, RefreshDatabase;

    private Staff $teacher;

    private Student $student;

    private string $courseId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('off-live');
        $this->teacher = $this->staff('المدرس', 'teacher');
        $this->student = $this->student('طالب');
        $course = $this->course($this->teacher);
        $course->update(['is_free' => true]);
        $this->courseId = $course->id;
        Enrollment::create(['course_id' => $course->id, 'student_id' => $this->student->id, 'status' => 'active', 'enrolled_at' => now()->subMonth()]);
    }

    private function live(array $with = []): Meeting
    {
        return Meeting::create($with + ['title' => 'مباشرة', 'provider' => 'manual', 'external_meeting_id' => 'ext-'.uniqid(), 'join_url' => 'https://meet.example.test/x', 'course_id' => $this->courseId, 'host_staff_id' => $this->teacher->id, 'start_time' => now(), 'duration_minutes' => 60, 'status' => 'scheduled']);
    }

    public function test_a_live_without_a_time_is_not_open_for_ever(): void
    {
        $this->as($this->teacher)->postJson('/api/v1/meetings', ['title' => 'الآن', 'course_id' => $this->courseId, 'meet_url' => 'https://meet.example.test/now'])->assertCreated();
        $this->assertNotNull(Meeting::sole()->start_time);

        $old = $this->live(['start_time' => null]);
        $this->as($this->student)->getJson("/api/v1/meetings/{$old->id}/join")->assertOk();
        $this->travel(2)->hours();
        $this->as($this->student)->getJson("/api/v1/meetings/{$old->id}/join")->assertForbidden()->assertJsonPath('error.code', 'MEETING_NOT_OPEN');
    }

    public function test_ending_a_live_closes_the_link_for_everyone(): void
    {
        $live = $this->live();
        $future = $this->live(['start_time' => now()->addDay()]);
        $this->as($this->student)->postJson("/api/v1/meetings/{$live->id}/end")->assertForbidden();
        $this->as($this->staff('مدرس ثاني', 'teacher'))->postJson("/api/v1/meetings/{$live->id}/end")->assertForbidden();
        $this->as($this->teacher)->postJson("/api/v1/meetings/{$future->id}/end")->assertStatus(409)->assertJsonPath('error.code', 'MEETING_NOT_STARTED');
        $this->postJson("/api/v1/meetings/{$live->id}/end")->assertOk()->assertJsonPath('data.meeting.status', 'ended');
        $this->postJson("/api/v1/meetings/{$live->id}/end")->assertOk();
        foreach ([$this->teacher, $this->student] as $who) {
            $this->as($who)->getJson("/api/v1/meetings/{$live->id}/join")->assertStatus(409)->assertJsonPath('error.code', 'MEETING_ENDED');
        }
        $this->as($this->teacher)->postJson("/api/v1/meetings/{$live->id}/cancel")->assertStatus(409);
    }

    public function test_live_attendance_is_its_own_line_and_never_enters_the_exam_gate(): void
    {
        $joined = $this->live();
        $this->live(['start_time' => now()->subDay()]);
        $this->live(['start_time' => now()->addDay()]);
        $this->live(['status' => 'cancelled']);
        $this->live(['start_time' => now()->subMonths(2)]); // before the student joined the subject
        $this->as($this->student)->getJson("/api/v1/meetings/{$joined->id}/join")->assertOk();

        $response = $this->getJson('/api/v1/me/attendance')->assertOk();
        $this->assertSame([2, 1], [$response->json('data.live.expected'), $response->json('data.live.attended')]);
        $this->assertSame(0, $response->json('data.summary.total_records'));
        $this->assertNull($response->json('data.summary.attendance_rate'));
        $this->assertNull(app(ExamAttendanceGate::class)->rate($this->student));

        $overview = $this->as($this->teacher)->getJson('/api/v1/reports/overview')->assertOk();
        $this->assertSame(1, $overview->json('data.live.joins') ?? $overview->json('data.overview.live.joins'));
    }
}
