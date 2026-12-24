<?php

namespace Tests\Feature;

use App\Domain\Attendance\Services\SessionLifecycle;
use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Communication\FanOut\AudienceType;
use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Jobs\DeliverNotificationBatch;
use App\Jobs\SendNotificationEmail;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\NotificationPreference;
use App\Models\ParentProfile;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

/** PERF-08 / ADR-012: the request only queues; batches deliver once per person, idempotently, in their tenant. */
class NotificationFanOutTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;

    private string $ownerToken;

    private int $seq = 0;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = $this->makeTenant('fan-a');
        $this->ownerToken = TenantToken::createTokenFor($this->user('owner', 'owner', 'staff'))['plainTextToken'];
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_publishing_a_bell_announcement_only_queues_and_costs_the_same_for_any_audience(): void
    {
        Queue::fake();
        $this->students(2);
        $this->publishBell()->assertCreated(); // warm-up: the token's throttled last_used_at write happens once
        $small = $this->countQueries(fn () => $this->publishBell()->assertCreated());

        $this->students(25);
        $large = $this->countQueries(fn () => $this->publishBell()->assertCreated());

        $this->assertSame($small, $large, 'Publishing must not cost more queries for a bigger audience.');
        $this->assertSame(0, DB::connection('tenant')->table('notifications')->count(), 'Nothing is delivered inside the request.');
        Queue::assertPushed(DeliverNotificationBatch::class, 3);
        Queue::assertPushed(DeliverNotificationBatch::class, fn (DeliverNotificationBatch $job) => $job->tenantId === $this->tenant->id
            && $job->audience === AudienceType::Users && count($job->ids) === 27);
    }

    public function test_the_audience_is_split_into_batches_of_500(): void
    {
        Queue::fake();
        $ids = array_map(fn () => (string) Str::uuid(), range(1, 1201));

        app(NotificationFanOut::class)->toUsers(NotificationCatalog::ANNOUNCEMENT, $ids, ['title' => 't', 'body' => 'b']);

        Queue::assertPushed(DeliverNotificationBatch::class, 3);
        Queue::assertPushed(DeliverNotificationBatch::class, fn ($job) => count($job->ids) === 201);
    }

    public function test_a_batch_delivers_exactly_one_notification_per_person_and_a_retry_adds_nothing(): void
    {
        $users = collect(range(1, 3))->map(fn () => $this->user('p', 'parent', 'parent'));
        $job = new DeliverNotificationBatch($this->tenant->id, NotificationCatalog::ANNOUNCEMENT, AudienceType::Users,
            $users->pluck('id')->all(), ['title' => 'Exam moved', 'body' => 'Sunday'], null, 'announcement:x');

        $this->runJob($job);
        $this->runJob($job); // a retried / duplicated job

        foreach ($users as $user) {
            $rows = $user->notifications()->get();
            $this->assertCount(1, $rows);
            $this->assertSame('announcement:x', $rows[0]->data['dedupe_key']);
            $this->assertSame('Exam moved', $rows[0]->data['title']);
        }
        $this->assertSame(3, DB::connection('tenant')->table('notifications')->where('dedupe_key', 'announcement:x')->count());
    }

    public function test_a_retried_batch_does_not_send_outbound_channels_twice(): void
    {
        Queue::fake([SendNotificationEmail::class]);
        [$student, $studentUser, $parentUser] = $this->studentWithParent();
        $job = new DeliverNotificationBatch($this->tenant->id, NotificationCatalog::ATTENDANCE_ABSENT, AudienceType::Students,
            [$student->id], ['title' => 'Algebra'], '/student/attendance', 'attendance_absent:s1');

        $this->runJob($job);
        $this->runJob($job);

        Queue::assertPushed(SendNotificationEmail::class, 2); // once for the student, once for the parent
        Queue::assertPushed(SendNotificationEmail::class, fn ($mail) => $mail->email === $parentUser->email);
        $this->assertCount(1, $studentUser->notifications()->get());
    }

    public function test_student_batches_keep_od33_routing_links_text_and_preferences(): void
    {
        [$student, $studentUser, $parentUser] = $this->studentWithParent();
        [$other, $otherUser, $otherParent] = $this->studentWithParent();
        NotificationPreference::create(['user_id' => $otherParent->id, 'event_key' => NotificationCatalog::GRADE_PUBLISHED, 'in_app' => false, 'mail' => false]);

        app(NotificationService::class)->gradesPublished([$student->id, $other->id], 'Quiz 1'); // sync queue in tests

        $s = $studentUser->notifications()->sole();
        $this->assertSame(NotificationCatalog::GRADE_PUBLISHED, $s->data['event']);
        $this->assertSame('/student/grades', $s->data['url']);
        $this->assertSame('/parent/dashboard', $parentUser->notifications()->sole()->data['url']);
        $this->assertStringContainsString('Quiz 1', $s->data['message']);
        $this->assertCount(1, $otherUser->notifications()->get());
        $this->assertCount(0, $otherParent->notifications()->get(), 'A parent who turned the event off gets nothing.');
    }

    public function test_a_parent_of_two_children_gets_one_notification_per_child(): void
    {
        [$first, , $parentUser] = $this->studentWithParent();
        $second = Student::create(['user_id' => $this->user('s', 'student', 'student')->id, 'student_code' => 'S-'.Str::random(6), 'status' => 'active']);
        $second->parents()->attach($parentUser->parentProfile->id, ['relation_type' => 'father']);

        app(NotificationService::class)->gradesPublished([$first->id, $second->id], 'Quiz 2');

        $this->assertCount(2, $parentUser->notifications()->get());
    }

    public function test_ending_a_session_bulk_records_absences_and_only_queues_the_notifications(): void
    {
        Queue::fake();
        $closing = app(SessionLifecycle::class);

        $small = $this->sessionWithStudents(2);
        $smallQueries = $this->countQueries(fn () => $this->assertSame(2, $closing->end($small, null, true)['marked_absent']));

        $large = $this->sessionWithStudents(20);
        $largeQueries = $this->countQueries(fn () => $this->assertSame(20, $closing->end($large, null, true)['marked_absent']));

        $this->assertSame($smallQueries, $largeQueries);
        $this->assertSame(20, AttendanceRecord::where('session_id', $large->id)->where('status', 'absent')->where('attendance_mode', 'system')->count());
        $this->assertSame('completed', $large->fresh()->status);
        $this->assertSame(0, DB::connection('tenant')->table('notifications')->count());
        Queue::assertPushed(DeliverNotificationBatch::class, fn ($job) => $job->event === NotificationCatalog::ATTENDANCE_ABSENT
            && $job->audience === AudienceType::Students && count($job->ids) === 20 && $job->dedupeKey === 'attendance_absent:'.$large->id);
    }

    public function test_a_batch_only_reads_and_writes_its_own_tenant(): void
    {
        $userA = $this->user('a', 'parent', 'parent');
        $tenantB = $this->makeTenant('fan-b');
        $userB = $this->user('b', 'parent', 'parent');
        $this->useTenant($this->tenant);

        // Tenant A's job carrying a tenant B id reaches nobody.
        $this->runJob(new DeliverNotificationBatch($this->tenant->id, NotificationCatalog::ANNOUNCEMENT, AudienceType::Users,
            [$userB->id], ['title' => 't', 'body' => 'b'], null, 'announcement:leak'));
        $this->assertSame(0, DB::connection('tenant')->table('notifications')->count());

        // Tenant B's job, run while tenant A is current, writes only into tenant B and restores tenant A.
        $this->runJob(new DeliverNotificationBatch($tenantB->id, NotificationCatalog::ANNOUNCEMENT, AudienceType::Users,
            [$userB->id, $userA->id], ['title' => 't', 'body' => 'b'], null, 'announcement:b'));
        $this->assertSame($this->tenant->id, app(TenantContext::class)->getTenantId());
        $this->assertSame(0, DB::connection('tenant')->table('notifications')->count());

        $this->useTenant($tenantB);
        $this->assertSame(1, DB::connection('tenant')->table('notifications')->count());
        $this->assertCount(1, TenantUser::find($userB->id)->notifications()->get());
    }

    // --- helpers -----------------------------------------------------------------------------------------------

    private function makeTenant(string $prefix): Tenant
    {
        $slug = $prefix.'-'.strtolower(Str::random(6));
        $tenant = Tenant::create(['name' => 'Fan-out '.$prefix, 'slug' => $slug, 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);
        $this->useTenant($tenant);
        app(RoleSynchronizer::class)->sync();

        return $tenant;
    }

    private function useTenant(Tenant $tenant): void
    {
        app(TenantContext::class)->setTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
    }

    private function user(string $tag, string $role, string $type): TenantUser
    {
        $n = ++$this->seq;
        $user = TenantUser::create(['name' => "U $tag $n", 'email' => "$tag$n@fan.test", 'password' => 'x-secret-123', 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return $user;
    }

    /** @return array<int, Student> */
    private function students(int $count): array
    {
        return array_map(fn () => Student::create([
            'user_id' => $this->user('s', 'student', 'student')->id,
            'student_code' => 'S-'.Str::random(8),
            'status' => 'active',
        ]), range(1, $count));
    }

    /** @return array{0: Student, 1: TenantUser, 2: TenantUser} */
    private function studentWithParent(): array
    {
        [$student] = $this->students(1);
        $parentUser = $this->user('parent', 'parent', 'parent');
        $parent = ParentProfile::create(['user_id' => $parentUser->id, 'status' => 'active']);
        $student->parents()->attach($parent->id, ['relation_type' => 'father']);

        return [$student, $student->user, $parentUser];
    }

    private function sessionWithStudents(int $count): ClassSession
    {
        $class = SchoolClass::create(['name' => 'Class '.Str::random(4), 'code' => 'C-'.Str::random(6), 'status' => 'active']);
        foreach ($this->students($count) as $student) {
            $class->students()->attach($student->id, ['id' => (string) Str::uuid(), 'status' => 'active']);
        }

        return ClassSession::create([
            'class_id' => $class->id,
            'title' => 'Algebra',
            'starts_at' => now()->subHour(),
            'ends_at' => now(),
            'status' => 'in_progress',
            'attendance_mode' => 'qr',
        ])->load('schoolClass');
    }

    private function publishBell()
    {
        return $this->withHeaders(['X-Tenant-Slug' => $this->tenant->slug, 'Authorization' => 'Bearer '.$this->ownerToken])
            ->postJson('/api/v1/announcements', [
                'title' => 'Exam moved',
                'body' => 'The exam moved to Sunday.',
                'display' => 'bell',
                'audience' => ['target' => 'all', 'students' => true, 'parents' => false],
            ]);
    }

    private function runJob(DeliverNotificationBatch $job): void
    {
        app()->call([$job, 'handle']);
    }

    private function countQueries(callable $callback): int
    {
        $count = 0;
        $active = true; // listeners cannot be removed: this one stops counting when the callback returns
        DB::listen(function () use (&$count, &$active) {
            if ($active) {
                $count++;
            }
        });
        $callback();
        $active = false;

        return $count;
    }
}
