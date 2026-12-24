<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\ClassSchedule;
use App\Models\ClassSession;
use App\Models\Enrollment;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\Feature\Concerns\MakesOfflineClass;
use Tests\TestCase;

/** Classes, their subject and seats, and the weekly timetable in local time. */
class OfflineScheduleTest extends TestCase
{
    use MakesAcademy, MakesOfflineClass, RefreshDatabase;

    private Staff $teacher;

    private Staff $owner;

    private SchoolClass $class;

    private Student $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2027-01-03 09:00:00', 'UTC')); // Sunday noon in Riyadh
        $this->makeAcademy('off-sch');
        $this->teacher = $this->staff('المدرس', 'teacher');
        $this->owner = $this->staff('المالك', 'owner');
        $this->class = $this->schoolClass($this->teacher);
        $this->student = $this->student('طالب');
        $this->enroll($this->class, $this->student);
    }

    /** Mondays, 17:00 to 18:00 local, two weeks of sessions. */
    private function weekly(array $with = []): ClassSchedule
    {
        $this->as($this->teacher)->postJson("/api/v1/classes/{$this->class->id}/schedules", $with + [
            'day_of_week' => 1, 'start_time' => '17:00', 'end_time' => '18:00', 'effective_from' => '2027-01-03', 'generate_weeks' => 2,
        ])->assertCreated()->assertJsonPath('data.generated_count', 2);

        return ClassSchedule::sole();
    }

    /** @return list<string> */
    private function starts(): array
    {
        return ClassSession::orderBy('starts_at')->get()->map(fn (ClassSession $s) => $s->starts_at->format('Y-m-d H:i'))->all();
    }

    public function test_weekly_times_are_local_and_stored_in_utc(): void
    {
        $schedule = $this->weekly();
        $this->assertSame(['2027-01-04 14:00', '2027-01-11 14:00'], $this->starts());
        $this->postJson("/api/v1/schedules/{$schedule->id}/generate", ['from' => '2027-01-03', 'until' => '2027-01-17'])->assertOk()->assertJsonPath('data.created_count', 0)->assertJsonPath('data.skipped_existing', 2);
    }

    public function test_a_slot_after_midnight_lands_on_its_own_local_day(): void
    {
        $this->weekly(['start_time' => '01:00', 'end_time' => '02:00']);
        $this->assertSame(['2027-01-03 22:00', '2027-01-10 22:00'], $this->starts());
        $week = $this->getJson('/api/v1/schedule/weekly?week_start=2027-01-04')->assertOk();
        $this->assertCount(1, $week->json('data.sessions'));
    }

    public function test_the_repair_moves_only_untouched_future_sessions_and_can_run_again(): void
    {
        $schedule = $this->weekly(['day_of_week' => 1]);
        ClassSession::query()->delete();
        $make = fn (string $start, array $with = []) => $this->classSession($this->class, $with + ['schedule_id' => $schedule->id, 'starts_at' => $start, 'ends_at' => CarbonImmutable::parse($start)->addHour()]);
        $wrong = $make('2027-01-04 17:00:00');
        $past = $make('2026-12-28 17:00:00');
        $attended = $make('2027-01-11 17:00:00');
        AttendanceRecord::create(['session_id' => $attended->id, 'student_id' => $this->student->id, 'status' => 'present', 'recorded_at' => now()]);
        $right = $make('2027-01-18 14:00:00');
        $duplicate = $make('2027-01-18 17:00:00');
        $byHand = $this->classSession($this->class, ['starts_at' => '2027-01-25 17:00:00', 'ends_at' => '2027-01-25 18:00:00']);

        $migration = require database_path('migrations/tenant/2026_12_24_000201_store_schedule_sessions_in_local_time.php');
        foreach ([1, 2] as $run) {
            $migration->up();
            $this->assertSame('2027-01-04 14:00', $wrong->fresh()->starts_at->format('Y-m-d H:i'), "run {$run}");
            $this->assertSame('2027-01-04 15:00', $wrong->fresh()->ends_at->format('Y-m-d H:i'));
            $this->assertSame('17:00', $past->fresh()->starts_at->format('H:i'));
            $this->assertSame('17:00', $attended->fresh()->starts_at->format('H:i'));
            $this->assertSame(['scheduled', 'cancelled'], [$right->fresh()->status, $duplicate->fresh()->status]);
            $this->assertSame('17:00', $byHand->fresh()->starts_at->format('H:i'));
        }
    }

    public function test_editing_the_slot_moves_only_untouched_sessions_and_tells_the_class_once(): void
    {
        $schedule = $this->weekly();
        [$first, $second] = ClassSession::orderBy('starts_at')->get()->all();
        $this->putJson("/api/v1/sessions/{$first->id}/schedule", ['starts_at' => '2027-01-05T10:00:00Z'])->assertOk();
        $this->assertSame('2027-01-05 11:00', $first->fresh()->ends_at->format('Y-m-d H:i'), 'the length is kept');

        $this->putJson("/api/v1/schedules/{$schedule->id}", ['day_of_week' => 3, 'start_time' => '19:00', 'end_time' => '20:30'])->assertOk()
            ->assertJsonPath('data.moved_count', 1)->assertJsonPath('data.kept_count', 1);
        $this->assertSame(['2027-01-05 10:00', '2027-01-13 16:00'], $this->starts());
        $this->assertSame('2027-01-13 17:30', $second->fresh()->ends_at->format('Y-m-d H:i'));
        $this->assertEqualsCanonicalizing(['session_rescheduled', 'schedule_changed'], array_values(array_diff($this->noticesOf($this->student->user), ['session_scheduled'])));

        // The moved session still fills its own weekly slot.
        $this->putJson("/api/v1/schedules/{$schedule->id}", ['day_of_week' => 1, 'start_time' => '17:00', 'end_time' => '18:00'])->assertOk();
        $this->postJson("/api/v1/schedules/{$schedule->id}/generate", ['from' => '2027-01-03', 'until' => '2027-01-12'])->assertOk()->assertJsonPath('data.created_count', 0);
    }

    public function test_a_busy_time_refuses_the_move_and_the_whole_slot_edit(): void
    {
        $schedule = $this->weekly();
        $this->classSession($this->schoolClass($this->teacher), ['starts_at' => '2027-01-11 16:00:00', 'ends_at' => '2027-01-11 17:00:00']);
        $before = $this->starts();
        $session = ClassSession::where('schedule_id', $schedule->id)->orderBy('starts_at')->first();

        $this->putJson("/api/v1/sessions/{$session->id}/schedule", ['starts_at' => '2027-01-11T16:30:00Z'])->assertStatus(409)->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');
        $this->putJson("/api/v1/schedules/{$schedule->id}", ['start_time' => '19:00', 'end_time' => '20:00'])->assertStatus(409)->assertJsonPath('error.code', 'SCHEDULE_CONFLICT');
        $this->assertSame($before, $this->starts());
        $this->assertSame('17:00', $schedule->fresh()->start_time);

        $this->putJson("/api/v1/sessions/{$session->id}/schedule", ['starts_at' => '2027-01-01T10:00:00Z'])->assertStatus(422)->assertJsonPath('error.code', 'SESSION_IN_PAST');
        $session->update(['status' => 'completed']);
        $this->putJson("/api/v1/sessions/{$session->id}/schedule", ['starts_at' => '2027-02-01T10:00:00Z'])->assertStatus(409);
        $this->as($this->staff('مدرس ثاني', 'teacher'))->putJson("/api/v1/schedules/{$schedule->id}", ['start_time' => '10:00', 'end_time' => '11:00'])->assertForbidden();
    }

    public function test_a_class_follows_the_teacher_of_its_subject(): void
    {
        $mine = $this->course($this->teacher);
        $colleague = $this->staff('مدرس ثاني', 'teacher');
        $theirs = $this->course($colleague, 'العلوم');

        $this->as($this->teacher)->postJson('/api/v1/classes', ['name' => 'أ', 'course_id' => $theirs->id])->assertForbidden();
        $id = $this->postJson('/api/v1/classes', ['name' => 'أ', 'course_id' => $mine->id])->assertCreated()->assertJsonPath('data.class.course.id', $mine->id)->json('data.class.id');

        $this->as($this->owner)->postJson('/api/v1/classes', ['name' => 'ب', 'course_id' => $theirs->id])->assertCreated()->assertJsonPath('data.class.teacher_staff_id', $colleague->id);
        $this->postJson('/api/v1/classes', ['name' => 'ج', 'course_id' => $theirs->id, 'teacher_staff_id' => $this->teacher->id])->assertStatus(422)->assertJsonPath('error.code', 'CLASS_TEACHER_MISMATCH');
        $this->putJson("/api/v1/classes/{$id}", ['teacher_staff_id' => $colleague->id])->assertStatus(422)->assertJsonPath('error.code', 'CLASS_TEACHER_MISMATCH');
        $this->putJson("/api/v1/classes/{$this->class->id}", ['name' => 'قديمة بدون مادة'])->assertOk()->assertJsonPath('data.class.course_id', null);

        $this->assertSame([$id], array_column($this->getJson("/api/v1/classes?course_id={$mine->id}")->json('data.classes'), 'id'));
        $session = $this->classSession(SchoolClass::findOrFail($id));
        $listed = $this->getJson("/api/v1/sessions?course_id={$mine->id}")->assertOk();
        $this->assertSame([$session->id], array_column($listed->json('data.sessions'), 'id'));
        $this->assertSame($mine->title, $listed->json('data.sessions.0.school_class.course.title'));
        $this->assertSame([], $this->getJson("/api/v1/sessions?teacher_staff_id={$colleague->id}")->json('data.sessions'));
    }

    public function test_the_backfill_links_only_teachers_with_one_subject(): void
    {
        $one = $this->course($this->teacher);
        $busy = $this->staff('بمادتين', 'teacher');
        $this->course($busy, 'أ');
        $this->course($busy, 'ب');
        $unclear = $this->schoolClass($busy);
        $migration = require database_path('migrations/tenant/2026_12_24_000202_add_offline_operations_columns.php');
        $migration->up();
        $migration->up();
        $this->assertSame($one->id, $this->class->fresh()->course_id);
        $this->assertNull($unclear->fresh()->course_id);

        $migration->down();
        $this->assertFalse(DB::connection('tenant')->getSchemaBuilder()->hasColumn('classes', 'course_id'));
        $migration->up();
        $this->assertSame($one->id, $this->class->fresh()->course_id);
    }

    public function test_deleting_a_class_with_sessions_archives_it(): void
    {
        $schedule = $this->weekly();
        $held = $this->classSession($this->class, ['starts_at' => now()->subDays(3), 'ends_at' => now()->subDays(3)->addHour(), 'status' => 'completed']);
        AttendanceRecord::create(['session_id' => $held->id, 'student_id' => $this->student->id, 'status' => 'present', 'recorded_at' => now()]);

        $this->as($this->owner)->deleteJson("/api/v1/classes/{$this->class->id}")->assertOk()->assertJsonPath('data.archived', true);
        $this->assertSame('archived', $this->class->fresh()->status);
        $this->assertSame(1, AttendanceRecord::count());
        $this->assertFalse($schedule->fresh()->is_active);
        $this->assertSame(0, ClassSession::where('status', 'scheduled')->count());

        $empty = $this->schoolClass($this->teacher);
        $this->deleteJson("/api/v1/classes/{$empty->id}")->assertOk()->assertJsonPath('data.archived', false);
        $this->assertNull(SchoolClass::find($empty->id));

        $this->expectExceptionMessage('SESSION_HAS_HISTORY');
        $held->delete();
    }

    public function test_a_full_class_refuses_unless_the_administration_gives_a_reason(): void
    {
        $this->class->update(['capacity' => 1]);
        $url = "/api/v1/classes/{$this->class->id}/students";
        $second = $this->student('ثاني');
        $this->as($this->teacher)->postJson($url, ['student_id' => $this->student->id])->assertCreated(); // already in: no new seat
        $this->postJson($url, ['student_id' => $second->id])->assertStatus(409)->assertJsonPath('error.code', 'CLASS_FULL')->assertJsonPath('error.details.can_override', false);
        $this->postJson($url, ['student_id' => $second->id, 'override_capacity' => true, 'reason' => 'أخوه معه'])->assertStatus(409);
        $this->as($this->owner)->postJson($url, ['student_id' => $second->id, 'override_capacity' => true])->assertStatus(422);
        $this->postJson($url, ['student_id' => $second->id, 'override_capacity' => true, 'reason' => 'أخوه معه'])->assertCreated();
        $this->assertSame(2, $this->class->activeStudents()->count());
    }

    public function test_the_study_mode_moves_the_class_and_the_enrollment_together(): void
    {
        $course = $this->course($this->teacher);
        $this->class->update(['course_id' => $course->id]);
        $enrollment = Enrollment::create(['course_id' => $course->id, 'student_id' => $this->student->id, 'status' => 'active', 'enrolled_at' => now()]);
        $mode = fn () => [$this->class->students()->first()->pivot->mode, $enrollment->fresh()->mode];

        $this->as($this->teacher)->putJson("/api/v1/classes/{$this->class->id}/students/{$this->student->id}", ['mode' => 'offline'])->assertOk();
        $this->assertSame(['offline', 'offline'], $mode());
        $this->putJson("/api/v1/classes/{$this->class->id}/students/{$this->student->id}", ['mode' => 'moon'])->assertStatus(422);
        $this->as($this->student)->putJson("/api/v1/enrollments/{$enrollment->id}/mode", ['mode' => 'online'])->assertForbidden();
        $this->as($this->owner)->putJson("/api/v1/enrollments/{$enrollment->id}/mode", ['mode' => 'both'])->assertOk();
        $this->assertSame(['both', 'both'], $mode());
    }

    public function test_a_branch_manager_books_halls_of_their_branch_only(): void
    {
        [$here, $there] = [Branch::create(['name' => 'هنا', 'status' => 'active']), Branch::create(['name' => 'هناك', 'status' => 'active'])];
        $manager = $this->staff('مدير الفرع', 'branch_manager');
        $manager->branches()->attach($here->id, ['id' => (string) Str::uuid()]);
        $this->class->update(['branch_id' => $here->id]);
        $hall = Classroom::create(['branch_id' => $there->id, 'name' => 'قاعة', 'capacity' => 20, 'status' => 'active']);
        $this->as($manager)->postJson("/api/v1/classes/{$this->class->id}/sessions", ['classroom_id' => $hall->id, 'starts_at' => '2027-01-06T10:00:00Z'])->assertForbidden();
        $hall->update(['branch_id' => $here->id]);
        $this->postJson("/api/v1/classes/{$this->class->id}/sessions", ['classroom_id' => $hall->id, 'starts_at' => '2027-01-06T10:00:00Z'])->assertCreated();
    }
}
