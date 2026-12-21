<?php

namespace Tests\Feature;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\AttendanceRecord;
use App\Models\AttendanceRecordChange;
use App\Models\AuditLog;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantDomain;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * AUD-9: a teacher assigns their own assistants to the classes and courses they own.
 *
 * Uses the real catalog roles (RoleSynchronizer): teacher = scope own, assistant = scope assigned.
 */
class TeacherAssistantAssignmentTest extends TestCase
{
    use RefreshDatabase;

    private const SLUG = 'aud9-academy';

    protected Tenant $tenant;

    /** Teacher A owns $classA / $courseA; teacher B owns $classB / $courseB. */
    protected array $teacherA;

    protected array $teacherB;

    protected array $assistant;

    protected array $otherAssistant;

    protected SchoolClass $classA;

    protected SchoolClass $classB;

    protected Course $courseA;

    protected Course $courseB;

    protected ClassSession $sessionA;

    protected Student $studentInA;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();

        $this->tenant = $this->makeTenant(self::SLUG, 'aud9_test_'.uniqid());
        app(TenantDatabaseManager::class)->configureConnection($this->tenant);
        app(TenantContext::class)->setTenant($this->tenant);
        app(RoleSynchronizer::class)->sync();

        $this->teacherA = $this->staff('teacher-a@aud9.test', 'teacher');
        $this->teacherB = $this->staff('teacher-b@aud9.test', 'teacher');
        $this->assistant = $this->staff('assistant@aud9.test', 'assistant');
        $this->otherAssistant = $this->staff('assistant-2@aud9.test', 'assistant');

        $this->classA = SchoolClass::create(['name' => 'Class A', 'code' => 'CLS-A', 'status' => 'active', 'teacher_staff_id' => $this->teacherA['staff']->id]);
        $this->classB = SchoolClass::create(['name' => 'Class B', 'code' => 'CLS-B', 'status' => 'active', 'teacher_staff_id' => $this->teacherB['staff']->id]);
        $this->courseA = Course::create(['code' => 'A-1', 'title' => 'Course A', 'teacher_staff_id' => $this->teacherA['staff']->id, 'status' => 'published', 'is_free' => true]);
        $this->courseB = Course::create(['code' => 'B-1', 'title' => 'Course B', 'teacher_staff_id' => $this->teacherB['staff']->id, 'status' => 'published', 'is_free' => true]);
        $this->sessionA = ClassSession::create(['class_id' => $this->classA->id, 'title' => 'S1', 'starts_at' => now(), 'ends_at' => now()->addHour(), 'attendance_mode' => 'both', 'timing_mode' => 'scheduled', 'status' => 'in_progress']);

        $studentUser = $this->user('student@aud9.test', 'student', 'student');
        $this->studentInA = Student::create(['user_id' => $studentUser['user']->id, 'student_code' => 'STU-'.Str::upper(Str::random(6)), 'status' => 'active']);
        $this->classA->students()->attach($this->studentInA->id, ['id' => (string) Str::uuid(), 'status' => 'active', 'enrolled_at' => now()]);
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    private function makeTenant(string $slug, string $connection): Tenant
    {
        $tenant = Tenant::create(['name' => $slug, 'slug' => $slug, 'type' => 'organization', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => $connection, 'status' => 'ready']);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => $slug.'.localhost', 'active' => true]);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);

        return $tenant;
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
        $u['staff'] = Staff::create(['user_id' => $u['user']->id, 'staff_type' => $role, 'status' => 'active']);

        return $u;
    }

    private function as(array $actor, string $slug = self::SLUG)
    {
        return $this->withHeaders(['X-Tenant-Slug' => $slug, 'Authorization' => 'Bearer '.$actor['token']]);
    }

    // ---------------------------------------------------------------- Classes

    public function test_teacher_assigns_an_assistant_to_their_own_class_and_it_is_audited(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertCreated()
            ->assertJsonPath('data.assistants.0.staff_id', $this->assistant['staff']->id);

        $this->assertTrue(StaffAssignment::where('staff_id', $this->assistant['staff']->id)
            ->where('assignable_type', 'class')->where('assignable_id', $this->classA->id)->exists());
        $this->assertTrue(AuditLog::where('action', 'class.assistant_assigned')
            ->where('entity_id', $this->classA->id)->where('actor_id', $this->teacherA['user']->id)->exists());

        // Assigning again is idempotent: no duplicate row, no second audit entry.
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertOk();
        $this->assertSame(1, StaffAssignment::where('assignable_id', $this->classA->id)->count());
        $this->assertSame(1, AuditLog::where('action', 'class.assistant_assigned')->count());
    }

    public function test_teacher_cannot_assign_to_another_teachers_class(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classB->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertForbidden();

        $this->as($this->teacherA)->getJson("/api/v1/classes/{$this->classB->id}/assistants")->assertForbidden();
        $this->assertSame(0, StaffAssignment::count());
    }

    public function test_teacher_cannot_assign_a_staff_member_who_is_not_an_assistant(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->teacherB['staff']->id])
            ->assertStatus(422)
            ->assertJsonValidationErrors('staff_id', 'error.details');

        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => (string) Str::uuid()])
            ->assertStatus(422);

        $this->assertSame(0, StaffAssignment::count());
    }

    public function test_an_assistant_cannot_assign_themselves(): void
    {
        $this->as($this->assistant)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertForbidden();

        $this->assertSame(0, StaffAssignment::count());
    }

    public function test_assigned_assistant_records_and_corrects_attendance_and_unassigned_one_cannot(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertCreated();

        // Not assigned: denied for both recording and correcting.
        $this->as($this->otherAssistant)
            ->postJson("/api/v1/sessions/{$this->sessionA->id}/attendance", ['student_id' => $this->studentInA->id, 'status' => 'present'])
            ->assertForbidden();

        // Assigned: records, then corrects.
        $this->as($this->assistant)
            ->postJson("/api/v1/sessions/{$this->sessionA->id}/attendance", ['student_id' => $this->studentInA->id, 'status' => 'absent'])
            ->assertSuccessful();
        $record = AttendanceRecord::where('session_id', $this->sessionA->id)->where('student_id', $this->studentInA->id)->firstOrFail();

        $this->as($this->otherAssistant)
            ->putJson("/api/v1/attendance-records/{$record->id}", ['status' => 'present', 'reason' => 'not mine'])
            ->assertForbidden();

        $this->as($this->assistant)
            ->putJson("/api/v1/attendance-records/{$record->id}", ['status' => 'late', 'reason' => 'arrived late'])
            ->assertOk();
        $this->assertSame('late', $record->fresh()->status);
        $this->assertSame(1, AttendanceRecordChange::where('attendance_record_id', $record->id)->count());

        // The teacher sees what the assistant recorded.
        $this->as($this->teacherA)
            ->getJson("/api/v1/sessions/{$this->sessionA->id}/attendance/report")
            ->assertOk()
            ->assertSee('late');
    }

    public function test_teacher_lists_and_removes_assistants_and_removal_revokes_access(): void
    {
        $this->as($this->teacherA)
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertCreated();

        $list = $this->as($this->teacherA)->getJson("/api/v1/classes/{$this->classA->id}/assistants")->assertOk();
        $this->assertSame([$this->assistant['staff']->id], array_column($list->json('data.assistants'), 'staff_id'));
        $candidateIds = array_column($list->json('data.candidates'), 'staff_id');
        $this->assertContains($this->otherAssistant['staff']->id, $candidateIds);
        $this->assertNotContains($this->assistant['staff']->id, $candidateIds);
        $this->assertNotContains($this->teacherB['staff']->id, $candidateIds, 'Teachers are not offered as assistants');

        $this->as($this->teacherA)
            ->deleteJson("/api/v1/classes/{$this->classA->id}/assistants/{$this->assistant['staff']->id}")
            ->assertOk()
            ->assertJsonPath('data.assistants', []);
        $this->assertTrue(AuditLog::where('action', 'class.assistant_unassigned')->where('entity_id', $this->classA->id)->exists());

        $this->as($this->teacherA)
            ->deleteJson("/api/v1/classes/{$this->classA->id}/assistants/{$this->assistant['staff']->id}")
            ->assertNotFound();

        $this->as($this->assistant)
            ->postJson("/api/v1/sessions/{$this->sessionA->id}/attendance", ['student_id' => $this->studentInA->id, 'status' => 'present'])
            ->assertForbidden();
    }

    public function test_teacher_cannot_remove_an_assistant_from_another_teachers_class(): void
    {
        StaffAssignment::create(['staff_id' => $this->assistant['staff']->id, 'assignable_type' => 'class', 'assignable_id' => $this->classB->id]);

        $this->as($this->teacherA)
            ->deleteJson("/api/v1/classes/{$this->classB->id}/assistants/{$this->assistant['staff']->id}")
            ->assertForbidden();

        $this->assertSame(1, StaffAssignment::where('assignable_id', $this->classB->id)->count());
    }

    // ---------------------------------------------------------------- Courses

    public function test_teacher_assigns_an_assistant_to_their_own_course_only(): void
    {
        $this->as($this->assistant)->getJson("/api/v1/courses/{$this->courseA->id}")->assertForbidden();

        $this->as($this->teacherA)
            ->postJson("/api/v1/courses/{$this->courseA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertCreated();
        $this->assertTrue(AuditLog::where('action', 'course.assistant_assigned')->where('entity_id', $this->courseA->id)->exists());

        // OD-52: the assignment gives the course's students to follow, never its content.
        $this->as($this->assistant)->getJson("/api/v1/courses/{$this->courseA->id}")->assertForbidden();
        $this->as($this->assistant)->getJson('/api/v1/follow-up/summary')->assertOk();

        $this->as($this->teacherA)
            ->postJson("/api/v1/courses/{$this->courseB->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertForbidden();
        $this->as($this->teacherA)
            ->postJson("/api/v1/courses/{$this->courseA->id}/assistants", ['staff_id' => $this->teacherB['staff']->id])
            ->assertStatus(422);

        $this->as($this->teacherA)
            ->deleteJson("/api/v1/courses/{$this->courseA->id}/assistants/{$this->assistant['staff']->id}")
            ->assertOk();
        $this->as($this->assistant)->getJson("/api/v1/courses/{$this->courseA->id}")->assertForbidden();
    }

    // ---------------------------------------------------------------- Cross-tenant

    public function test_teacher_token_is_rejected_by_another_tenant(): void
    {
        $this->makeTenant('aud9-other', 'aud9_other_'.uniqid());

        $this->as($this->teacherA, 'aud9-other')
            ->postJson("/api/v1/classes/{$this->classA->id}/assistants", ['staff_id' => $this->assistant['staff']->id])
            ->assertUnauthorized();
    }
}
