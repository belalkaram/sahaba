<?php

namespace Tests\Feature;

use App\Models\AccessCredential;
use App\Models\AttendanceRecord;
use App\Models\AttendanceRecordChange;
use App\Models\AuditLog;
use App\Models\ClassSession;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantFeature;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\Feature\Concerns\MakesOfflineClass;
use Tests\TestCase;

/** Recording attendance: when, by whom, and never losing what was recorded. */
class OfflineAttendanceTest extends TestCase
{
    use MakesAcademy, MakesOfflineClass, RefreshDatabase;

    private Staff $teacher;

    private Staff $assistant;

    private SchoolClass $class;

    private Student $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->setTime(12, 0));
        $this->makeAcademy('off-att');
        $this->teacher = $this->staff('المدرس', 'teacher');
        $this->assistant = $this->staff('المساعد', 'assistant');
        $this->class = $this->schoolClass($this->teacher);
        $this->assign($this->assistant, $this->class);
        $this->student = $this->student('طالب');
        $this->enroll($this->class, $this->student);
    }

    private function record(ClassSession $session, string $status = 'present', array $with = [])
    {
        return $this->postJson("/api/v1/sessions/{$session->id}/attendance", $with + ['student_id' => $this->student->id, 'status' => $status]);
    }

    public function test_every_way_of_recording_follows_the_same_window(): void
    {
        $early = $this->classSession($this->class, ['starts_at' => now()->addMinutes(31), 'ends_at' => now()->addMinutes(90)]);
        $over = $this->classSession($this->class, ['starts_at' => now()->subHours(3), 'ends_at' => now()->subMinutes(31)]);
        $overOpen = $this->classSession($this->class, ['starts_at' => now()->subHours(3), 'ends_at' => now()->subMinutes(31), 'timing_mode' => 'open']);
        $noEnd = $this->classSession($this->class, ['starts_at' => now()->subHours(5), 'ends_at' => null]);
        $this->as($this->teacher);

        foreach ([[$early, 'not_started'], [$over, 'ended'], [$overOpen, 'ended'], [$noEnd, 'ended']] as [$session, $reason]) {
            $this->record($session)->assertStatus(422)->assertJsonPath('error.code', 'SESSION_OUTSIDE_WINDOW')->assertJsonPath('error.details.reason', $reason);
            $this->postJson("/api/v1/sessions/{$session->id}/attendance/bulk", ['status' => 'present'])->assertStatus(422)->assertJsonPath('error.code', 'SESSION_OUTSIDE_WINDOW');
            $this->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['qr_data' => 'x'])->assertStatus(422)->assertJsonPath('error.code', 'SESSION_OUTSIDE_WINDOW');
        }
        $this->assertSame(0, AttendanceRecord::count());

        // Open timing has no lower limit, and the edges of the grace period are inside.
        $this->record($this->classSession($this->class, ['starts_at' => now()->addHours(2), 'ends_at' => now()->addHours(3), 'timing_mode' => 'open']))->assertOk();
        $this->record($this->classSession($this->class, ['starts_at' => now()->addMinutes(29), 'ends_at' => now()->addHours(2)]))->assertOk();
        $this->record($this->classSession($this->class, ['starts_at' => now()->subHours(3), 'ends_at' => now()->subMinutes(29)]))->assertOk();
    }

    public function test_closed_sessions_archived_classes_and_inactive_students_are_refused(): void
    {
        $this->as($this->teacher);
        $this->record($this->classSession($this->class, ['status' => 'completed']))->assertStatus(422)->assertJsonPath('error.code', 'SESSION_CLOSED');
        $this->record($this->classSession($this->class, ['status' => 'cancelled']))->assertStatus(422)->assertJsonPath('error.code', 'SESSION_CLOSED');

        $session = $this->classSession($this->class);
        $this->student->update(['status' => 'suspended']);
        $this->record($session)->assertStatus(422)->assertJsonPath('error.code', 'STUDENT_INACTIVE');
        $this->student->update(['status' => 'active']);

        $this->class->update(['status' => 'archived']);
        $this->record($session)->assertStatus(422)->assertJsonPath('error.code', 'CLASS_ARCHIVED');
    }

    public function test_a_record_is_never_replaced_silently(): void
    {
        $session = $this->classSession($this->class);
        $this->as($this->teacher);
        $id = $this->record($session)->assertOk()->assertJsonPath('data.already_recorded', false)->json('data.record.id');
        $this->record($session)->assertOk()->assertJsonPath('data.already_recorded', true)->assertJsonPath('data.record.id', $id);
        $this->record($session, 'absent')->assertStatus(409)->assertJsonPath('error.code', 'ATTENDANCE_EXISTS')->assertJsonPath('error.details.record.status', 'present');

        $this->assertSame('in_progress', $session->fresh()->status);
        $this->assertSame('present', AttendanceRecord::sole()->status);
    }

    public function test_a_correction_keeps_history_and_works_after_the_end(): void
    {
        $session = $this->classSession($this->class);
        $this->as($this->teacher);
        $id = $this->record($session)->json('data.record.id');
        $session->update(['status' => 'completed']);

        $this->putJson("/api/v1/attendance-records/{$id}", ['status' => 'absent'])->assertStatus(422);
        $this->putJson("/api/v1/attendance-records/{$id}", ['status' => 'absent', 'reason' => 'خطأ في الرصد'])->assertOk()->assertJsonPath('data.record.status', 'absent');
        $this->putJson("/api/v1/attendance-records/{$id}", ['status' => 'absent', 'reason' => 'ضغطة ثانية'])->assertOk();
        $this->assertSame(1, AttendanceRecordChange::count());
    }

    public function test_a_recent_correction_to_absent_tells_the_parents_and_an_old_one_does_not(): void
    {
        $parent = $this->parentOf($this->student);
        $recent = $this->classSession($this->class);
        $old = $this->classSession($this->class);
        $this->as($this->teacher);
        $recentId = $this->record($recent)->json('data.record.id');
        $oldId = $this->record($old)->json('data.record.id');
        $old->update(['starts_at' => now()->subDays(5), 'ends_at' => now()->subDays(5)->addHour(), 'status' => 'completed']);

        $this->putJson("/api/v1/attendance-records/{$oldId}", ['status' => 'absent', 'reason' => 'مراجعة قديمة'])->assertOk();
        $this->assertSame([], $this->noticesOf($parent));
        $this->putJson("/api/v1/attendance-records/{$recentId}", ['status' => 'absent', 'reason' => 'خطأ في الرصد'])->assertOk();
        $this->assertCount(1, $this->noticesOf($parent));
    }

    public function test_undo_is_for_the_recorder_for_a_moment_and_leaves_a_trace(): void
    {
        $session = $this->classSession($this->class);
        $this->as($this->teacher);
        $id = $this->record($session)->json('data.record.id');

        $this->as($this->staff('المالك', 'owner'))->deleteJson("/api/v1/attendance-records/{$id}")->assertStatus(409)->assertJsonPath('error.code', 'UNDO_NOT_ALLOWED');
        $this->as($this->teacher)->deleteJson("/api/v1/attendance-records/{$id}")->assertOk();
        $this->assertSame($this->student->id, AuditLog::where('action', 'attendance.deleted')->sole()->payload['student_id']);

        $id = $this->record($session)->json('data.record.id');
        $this->travel(46)->seconds();
        $this->as($this->teacher)->deleteJson("/api/v1/attendance-records/{$id}")->assertStatus(409);

        // A corrected record has a history: undo reverses the correction, it never deletes the row.
        $this->putJson("/api/v1/attendance-records/{$id}", ['status' => 'late', 'reason' => 'وصل متأخر'])->assertOk();
        $this->deleteJson("/api/v1/attendance-records/{$id}")->assertOk();
        $this->assertSame('present', AttendanceRecord::findOrFail($id)->status);
        $this->assertSame(2, AttendanceRecordChange::where('attendance_record_id', $id)->count());
    }

    public function test_bulk_marks_the_rest_and_leaves_existing_records(): void
    {
        $second = $this->student('ثاني');
        $online = $this->student('أونلاين');
        $left = $this->student('طلع من الشعبة');
        $this->enroll($this->class, $second);
        $this->enroll($this->class, $online, ['mode' => 'online']);
        $this->enroll($this->class, $left, ['status' => 'withdrawn']);
        $session = $this->classSession($this->class);

        $this->as($this->teacher);
        $this->record($session, 'late')->assertOk();
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/bulk", ['status' => 'present'])->assertOk()->assertJsonPath('data.created', 1);
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/bulk", ['status' => 'present'])->assertOk()->assertJsonPath('data.created', 0);
        // Named students outside the class are skipped, not recorded.
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/bulk", ['status' => 'present', 'student_ids' => [$left->id, $online->id]])->assertOk()->assertJsonPath('data.created', 1)->assertJsonPath('data.skipped', 1);

        $this->assertSame(['late'], AttendanceRecord::where('student_id', $this->student->id)->pluck('status')->all());
        $this->assertSame(3, AttendanceRecord::count());
        $report = $this->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertOk();
        $this->assertSame(3, $report->json('data.summary.attended'));
        $this->assertEquals(100, $report->json('data.summary.attendance_rate_percentage'));
    }

    public function test_the_report_lists_who_is_not_recorded_yet(): void
    {
        $second = $this->student('ثاني');
        $this->enroll($this->class, $second);
        $session = $this->classSession($this->class);
        $this->as($this->teacher);
        $this->record($session, 'late');

        $report = $this->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertOk();
        $this->assertSame([$second->id], array_column($report->json('data.unrecorded'), 'student_id'));
        $this->assertCount(2, $report->json('data.roster'));
        $this->assertEquals(50, $report->json('data.summary.attendance_rate_percentage'));
        $this->assertTrue($report->json('data.session.window.open'));
    }

    public function test_scan_permission_alone_scans_and_sees_the_list_but_does_not_record_by_hand(): void
    {
        $this->customRole('scanner', ['attendance.scan' => 'tenant']);
        $scanner = $this->staff('موظف الباب', 'scanner');
        $session = $this->classSession($this->class);
        $credential = AccessCredential::generate($this->student, $this->teacher->user)['credential'];

        $this->as($scanner);
        // The printed card was never used to sign in (`pending`), and the QR carries a prefix.
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['qr_data' => $credential->qr_payload])->assertOk()->assertJsonPath('data.student.status', 'present');
        $this->assertSame('pending', $credential->fresh()->status);
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['qr_data' => $credential->credential_code])->assertOk()->assertJsonPath('data.already_recorded', true);
        $this->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertOk();
        $this->getJson('/api/v1/offline/today')->assertOk()->assertJsonPath('data.sessions.0.id', $session->id);
        $this->record($session)->assertForbidden();

        // The session page reads the same report with sessions.view alone; a student's own sessions.view never does.
        $this->customRole('viewer', ['sessions.view' => 'tenant']);
        $this->as($this->staff('موظف المتابعة', 'viewer'))->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertOk();
        $this->as($this->student)->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertForbidden();
        $this->as($scanner);

        $credential->revoke('ضاعت');
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['qr_data' => $credential->credential_code])->assertStatus(422)->assertJsonPath('error.code', 'CREDENTIAL_REVOKED');
    }

    public function test_the_live_qr_works_for_academies_that_sign_in_with_cards(): void
    {
        Tenant::whereKey($this->academy->id)->update(['auth_mode' => 'coupon']);
        $session = $this->classSession($this->class);
        $this->as($this->student)->getJson('/api/v1/me/attendance-qr')->assertForbidden()->assertJsonPath('error.code', 'CREDENTIAL_REQUIRED');

        $credential = AccessCredential::generate($this->student, $this->teacher->user)['credential'];
        $credential->update(['status' => 'active']);
        $token = $this->as($this->student)->getJson('/api/v1/me/attendance-qr')->assertOk()->json('data.token');
        $this->as($this->teacher)->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['token' => $token])->assertOk();

        $credential->revoke('ضاعت');
        AttendanceRecord::query()->delete();
        $this->postJson("/api/v1/sessions/{$session->id}/attendance/scan", ['token' => $token])->assertStatus(422)->assertJsonPath('error.code', 'CREDENTIAL_REVOKED');
    }

    public function test_the_session_state_machine(): void
    {
        $session = $this->classSession($this->class);
        $this->as($this->teacher);
        $this->postJson("/api/v1/sessions/{$session->id}/start")->assertOk();
        $this->postJson("/api/v1/sessions/{$session->id}/start")->assertOk(); // twice is once
        $this->postJson("/api/v1/sessions/{$session->id}/end")->assertOk();
        $this->postJson("/api/v1/sessions/{$session->id}/start")->assertStatus(409)->assertJsonPath('error.code', 'SESSION_STATE_INVALID');
        $this->postJson("/api/v1/sessions/{$session->id}/cancel")->assertStatus(409);

        $future = $this->classSession($this->class, ['starts_at' => now()->addDay(), 'ends_at' => now()->addDay()->addHour()]);
        $this->postJson("/api/v1/sessions/{$future->id}/end")->assertStatus(409)->assertJsonPath('error.code', 'SESSION_NOT_STARTED');
        $this->postJson("/api/v1/sessions/{$future->id}/cancel")->assertOk();
        $this->postJson("/api/v1/sessions/{$future->id}/end")->assertStatus(409);
    }

    public function test_reopening_needs_its_permission_and_a_reason(): void
    {
        $session = $this->classSession($this->class, ['starts_at' => now()->subHours(4), 'ends_at' => now()->subHours(3), 'status' => 'completed']);
        $url = "/api/v1/sessions/{$session->id}/reopen";
        $this->as($this->assistant)->postJson($url, ['reason' => 'نسيت طالب'])->assertForbidden();
        $this->as($this->staff('مدرس ثاني', 'teacher'))->postJson($url, ['reason' => 'نسيت طالب'])->assertForbidden();
        $this->as($this->teacher)->postJson($url)->assertStatus(422);
        $this->postJson($url, ['reason' => 'نسيت طالب', 'minutes' => 20])->assertOk()->assertJsonPath('data.session.status', 'in_progress');
        $this->assertSame('نسيت طالب', AuditLog::where('action', 'session.reopened')->sole()->payload['reason']);

        $this->record($session)->assertOk();
        $this->artisan('lms:sessions:close-due')->assertSuccessful();
        $this->assertSame('in_progress', $session->fresh()->status);
        $this->travel(21)->minutes();
        $this->artisan('lms:sessions:close-due')->assertSuccessful();
        $this->assertSame('completed', $session->fresh()->status);
    }

    public function test_due_sessions_close_themselves_and_mark_the_missing_once(): void
    {
        $parent = $this->parentOf($this->student);
        $online = $this->student('أونلاين');
        $suspended = $this->student('موقوف');
        $this->enroll($this->class, $online, ['mode' => 'online']);
        $this->enroll($this->class, $suspended);
        $suspended->update(['status' => 'suspended']);
        $due = $this->classSession($this->class, ['starts_at' => now()->subHours(2), 'ends_at' => now()->subMinutes(31)]);
        $running = $this->classSession($this->class);
        $forgotten = $this->classSession($this->class, ['starts_at' => now()->subDays(10), 'ends_at' => now()->subDays(10)->addHour()]);
        // An academy whose schema is gone must not stop this one.
        $broken = Tenant::create(['name' => 'خربانة', 'slug' => 'off-broken', 'type' => 'organization', 'status' => 'active']);

        TenantFeature::create(['tenant_id' => $broken->id, 'feature_key' => 'offline', 'enabled' => true]);
        TenantDatabase::create(['tenant_id' => $broken->id, 'connection_identifier' => 'gone_'.uniqid(), 'status' => 'ready']);

        $this->artisan('lms:sessions:close-due')->assertSuccessful();
        $this->artisan('lms:sessions:close-due')->assertSuccessful();

        $this->assertSame(['completed', 'scheduled', 'completed'], [$due->fresh()->status, $running->fresh()->status, $forgotten->fresh()->status]);
        $this->assertSame([$this->student->id], AttendanceRecord::pluck('student_id')->all());
        $this->assertNull(AttendanceRecord::sole()->recorded_by_user_id);
        $this->assertSame(['attendance_absent'], $this->noticesOf($parent));
        $broken->delete();
    }

    public function test_a_make_up_is_linked_to_the_missed_session_of_the_same_subject(): void
    {
        $course = $this->course($this->teacher);
        $this->class->update(['course_id' => $course->id]);
        $other = $this->schoolClass($this->teacher, $course);
        $unrelated = $this->schoolClass($this->teacher, $this->course($this->teacher, 'العلوم'));
        $missed = $this->classSession($this->class, ['starts_at' => now()->subDays(2), 'ends_at' => now()->subDays(2)->addHour(), 'status' => 'completed']);
        AttendanceRecord::create(['session_id' => $missed->id, 'student_id' => $this->student->id, 'status' => 'absent', 'recorded_at' => now()]);
        $session = $this->classSession($other);

        $this->as($this->teacher);
        $this->record($this->classSession($unrelated), 'present', ['makeup' => true])->assertStatus(422)->assertJsonPath('error.code', 'MAKEUP_NOT_ALLOWED');
        $this->record($session)->assertStatus(422)->assertJsonPath('error.code', 'STUDENT_NOT_IN_CLASS')->assertJsonPath('error.details.makeup_allowed', true)->assertJsonPath('error.details.missed_sessions.0.id', $missed->id);
        $this->record($session, 'present', ['makeup' => true])->assertOk()->assertJsonPath('data.record.is_makeup', true)->assertJsonPath('data.record.makeup_for_session_id', $missed->id);
        $this->record($this->classSession($other), 'present', ['makeup' => true, 'makeup_for_session_id' => $missed->id])->assertStatus(422);

        $report = $this->getJson("/api/v1/sessions/{$session->id}/attendance/report")->assertOk();
        $this->assertSame([1, 0], [$report->json('data.summary.makeup'), $report->json('data.summary.attended')]);
        // The absence is made up, so it no longer counts against the student.
        $this->as($this->student)->getJson('/api/v1/me/attendance')->assertOk()->assertJsonPath('data.summary.attendance_rate', 100);
    }

    public function test_late_counts_as_attended_for_the_student(): void
    {
        foreach (['present', 'late', 'absent', 'absent'] as $status) {
            AttendanceRecord::create(['session_id' => $this->classSession($this->class)->id, 'student_id' => $this->student->id, 'status' => $status, 'recorded_at' => now()]);
        }
        $this->as($this->student)->getJson('/api/v1/me/attendance')->assertOk()
            ->assertJsonPath('data.summary.attendance_rate', 50)->assertJsonPath('data.summary.attended', 2)->assertJsonPath('data.classes.0.attendance_rate', 50);
    }

    public function test_today_is_the_local_day_and_stays_in_scope(): void
    {
        $this->travelTo(now()->setTime(22, 30)); // 01:30 of the next day in Riyadh
        $mine = $this->classSession($this->class);
        $yesterday = $this->classSession($this->class, ['starts_at' => now()->subHours(3), 'ends_at' => now()->subHours(2)]);
        $foreign = $this->classSession($this->schoolClass($this->staff('مدرس ثاني', 'teacher')));

        foreach ([$this->teacher, $this->assistant] as $who) {
            $response = $this->as($who)->getJson('/api/v1/offline/today')->assertOk();
            $this->assertSame([$mine->id], array_column($response->json('data.sessions'), 'id'));
            $this->assertSame($this->student->id, $response->json('data.sessions.0.unrecorded.0.student_id'));
        }
        $this->as($this->student)->getJson('/api/v1/offline/today')->assertForbidden();
        $this->as($this->assistant)->postJson("/api/v1/sessions/{$foreign->id}/attendance/bulk", ['status' => 'present'])->assertForbidden();
        $this->assertNotNull($yesterday);
    }
}
