<?php

namespace App\Http\Controllers\Api\Integration;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Domain\Integrations\DTOs\MeetingRequest;
use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Exceptions\ProviderTimeoutException;
use App\Domain\Integrations\Google\GoogleNotConnectedException;
use App\Domain\Integrations\Meetings\MeetingProviderManager;
use App\Http\Controllers\Controller;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Meeting;
use App\Models\MeetingAttendance;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class MeetingController extends Controller
{
    /** Never returned to students or parents outside the join endpoint. */
    private const PRIVATE_FIELDS = ['join_url', 'host_url', 'passcode', 'metadata', 'idempotency_key'];

    /**
     * List scheduled or active meetings.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Meeting::query()->with(['course', 'session', 'host']);

        if ($request->has('course_id')) {
            $query->where('course_id', $request->query('course_id'));
        }

        if ($request->has('session_id')) {
            $query->where('session_id', $request->query('session_id'));
        }

        if ($request->has('status')) {
            $query->where('status', $request->query('status'));
        }

        /** @var TenantUser $user */
        $user = $request->user();
        $isStaff = $this->isStaff($user);

        if ($isStaff) {
            $this->limitToStaffScope($query, $user);
        } else {
            $this->limitToOwnMeetings($query, $user);
        }

        $meetings = $query->orderBy('start_time', 'asc')->get();

        // Links are issued by the join endpoint, after the access check.
        if (! $isStaff) {
            $meetings->each(fn (Meeting $meeting) => $meeting->makeHidden(self::PRIVATE_FIELDS));
        }

        return ApiResponse::success(['meetings' => $meetings]);
    }

    /**
     * Create a new remote meeting.
     */
    public function store(Request $request, MeetingProviderManager $providerManager): JsonResponse
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'provider' => ['nullable', 'string', Rule::in($this->allowedProviders())],
            'start_time' => 'nullable|date',
            'duration_minutes' => 'nullable|integer|min:5|max:480',
            'idempotency_key' => 'nullable|string|max:128',
            // A live belongs to a subject (course) or to a class session — owner decision 2026-12-01.
            'course_id' => 'required_without:session_id|nullable|uuid|exists:tenant.courses,id',
            'session_id' => 'required_without:course_id|nullable|uuid|exists:tenant.sessions,id',
            'host_staff_id' => 'nullable|uuid|exists:tenant.staff,id',
            'meeting_code' => 'nullable|string|max:255',
            'meet_url' => 'nullable|string|max:500',
            'settings' => 'nullable|array',
            'enable_failover' => 'nullable|boolean',
        ]);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! empty($validated['course_id'])) {
            ScopeResolver::authorize($user, 'meetings.create', Course::findOrFail($validated['course_id']), 'لا يمكنك إنشاء حصة مباشرة لمادة مدرس آخر.');
        }
        if (! empty($validated['session_id'])) {
            ScopeResolver::authorize($user, 'meetings.create', ClassSession::findOrFail($validated['session_id']), 'لا يمكنك إنشاء حصة مباشرة لفصل مدرس آخر.');
        }

        // The host is the teacher who creates the live; only an academy-wide manager may name another host.
        $hostStaffId = $validated['host_staff_id'] ?? $user->staff?->id;
        if ($hostStaffId !== $user->staff?->id && $user->permissionScope('meetings.manage') !== 'tenant') {
            throw new AuthorizationException('لا يمكنك تعيين مدرس آخر مضيفاً للحصة.');
        }
        $validated['host_staff_id'] = $hostStaffId;

        // Idempotency check (per host: a key never returns another teacher's live)
        if (! empty($validated['idempotency_key'])) {
            $existing = Meeting::where('idempotency_key', $validated['idempotency_key'])
                ->where('host_staff_id', $hostStaffId)
                ->first();
            if ($existing) {
                return ApiResponse::success([
                    'meeting' => $existing,
                    'idempotent' => true,
                ], Response::HTTP_OK);
            }
        }

        if (! empty($validated['meeting_code']) || ! empty($validated['meet_url'])) {
            $validated['settings'] = array_merge($validated['settings'] ?? [], [
                'meeting_code' => $validated['meeting_code'] ?? null,
                'meet_url' => $validated['meet_url'] ?? null,
            ]);
        }

        $meetingRequest = MeetingRequest::fromArray($validated);
        $hasLink = ! empty($validated['meeting_code']) || ! empty($validated['meet_url']);
        $requested = $validated['provider'] ?? 'manual';

        // A pasted link is always a manual meeting, whatever provider was asked for (OD-5).
        $providerName = $hasLink ? 'manual' : $requested;
        $enableFailover = $this->simulatedProvidersAllowed() && ($validated['enable_failover'] ?? false);

        if ($providerName === 'manual' && ! $hasLink) {
            return ApiResponse::error(
                'MEETING_LINK_REQUIRED',
                'أدخل رابط الاجتماع.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        try {
            if ($enableFailover) {
                $priority = [$providerName];
                if ($providerName !== 'mock') {
                    $priority[] = 'mock';
                }
                $response = $providerManager->createMeetingWithFailover($meetingRequest, $priority);
            } else {
                $provider = $providerManager->provider($providerName);
                $response = $provider->createMeeting($meetingRequest);
            }
        } catch (GoogleNotConnectedException) {
            return ApiResponse::error(
                'GOOGLE_NOT_CONNECTED',
                'حساب Google غير مربوط. اطلب من مدير المؤسسة ربطه من صفحة التكاملات، أو الصق رابط الاجتماع يدوياً.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        } catch (ProviderTimeoutException $e) {
            return ApiResponse::error('PROVIDER_TIMEOUT', $e->getMessage(), Response::HTTP_GATEWAY_TIMEOUT);
        } catch (ProviderException $e) {
            return ApiResponse::error('PROVIDER_ERROR', $e->getMessage(), Response::HTTP_BAD_GATEWAY);
        }

        $meeting = Meeting::create([
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'provider' => $response->provider,
            'external_meeting_id' => $response->externalMeetingId,
            'join_url' => $response->joinUrl,
            'host_url' => $response->hostUrl,
            'passcode' => $response->passcode,
            'idempotency_key' => $validated['idempotency_key'] ?? null,
            // No time means "now": the join window must always have a start.
            'start_time' => $meetingRequest->startTime ?? now(),
            'duration_minutes' => $meetingRequest->durationMinutes,
            'status' => 'scheduled',
            'course_id' => $validated['course_id'] ?? null,
            'session_id' => $validated['session_id'] ?? null,
            'host_staff_id' => $validated['host_staff_id'],
            'metadata' => $response->rawPayload,
        ]);

        AuditLogger::log(action: 'meeting.created', entityType: 'Meeting', entityId: $meeting->id, payload: [
            'course_id' => $meeting->course_id,
            'session_id' => $meeting->session_id,
            'host_staff_id' => $meeting->host_staff_id,
            'provider' => $meeting->provider,
        ]);

        return ApiResponse::success(['meeting' => $meeting], Response::HTTP_CREATED);
    }

    /**
     * Show meeting details.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $meeting = Meeting::with(['course', 'session', 'host'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        if ($this->isStaff($user)) {
            ScopeResolver::authorize($user, 'meetings.view', $meeting, 'لا يمكنك عرض حصة مباشرة خارج نطاقك.');
        } else {
            $visible = Meeting::whereKey($meeting->id);
            $this->limitToOwnMeetings($visible, $user);
            if (! $visible->exists()) {
                throw new AuthorizationException('هذه الحصة المباشرة ليست ضمن موادك.');
            }
            $meeting->makeHidden(self::PRIVATE_FIELDS);
        }

        return ApiResponse::success(['meeting' => $meeting]);
    }

    /**
     * Get dynamic join URL for the meeting.
     */
    public function joinUrl(Request $request, string $id, MeetingProviderManager $providerManager, ContentAccessPolicy $policy): JsonResponse
    {
        $meeting = Meeting::with('course')->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $isStaff = $this->isStaff($user);

        if ($meeting->status === 'cancelled') {
            return ApiResponse::error('MEETING_CANCELLED', 'تم إلغاء هذه الحصة.', Response::HTTP_CONFLICT);
        }

        if ($meeting->ended_at) {
            return ApiResponse::error('MEETING_ENDED', 'انتهت هذه الحصة المباشرة.', Response::HTTP_CONFLICT);
        }

        $decision = $policy->canJoinMeeting($user, $meeting);
        if (! $decision->allowed) {
            return ApiResponse::error('MEETING_ACCESS_DENIED', 'ليس لديك صلاحية دخول هذه الحصة.', Response::HTTP_FORBIDDEN);
        }

        if (! $isStaff && ! $this->withinJoinWindow($meeting)) {
            return ApiResponse::error('MEETING_NOT_OPEN', 'لم يحن موعد الدخول إلى هذه الحصة بعد أو انتهى.', Response::HTTP_FORBIDDEN);
        }

        // Live attendance: a student who takes the link inside the window is counted as attending.
        if (! $isStaff && $user->student) {
            $this->recordAttendance($meeting, $user->student->id);
        }

        // Manual and Google Meet links are stored as given; simulated providers exist only in tests.
        $joinUrl = in_array($meeting->provider, ['manual', 'google_meet'], true)
            ? $meeting->join_url
            : $providerManager->provider($meeting->provider)->getJoinUrl($meeting->external_meeting_id, ['role' => $isStaff ? 'host' : 'attendee']);

        return ApiResponse::success([
            'meeting_id' => $meeting->id,
            'external_meeting_id' => $meeting->external_meeting_id,
            'provider' => $meeting->provider,
            'join_url' => $joinUrl,
            'passcode' => $meeting->passcode,
            'status' => $meeting->status,
        ]);
    }

    /**
     * Cancel scheduled meeting.
     */
    public function cancel(Request $request, string $id, MeetingProviderManager $providerManager): JsonResponse
    {
        $meeting = Meeting::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'meetings.manage', $meeting, 'لا يمكنك إلغاء حصة مباشرة لمدرس آخر.');
        if ($meeting->ended_at) {
            return ApiResponse::error('MEETING_ENDED', 'انتهت هذه الحصة المباشرة ولا يمكن إلغاؤها.', Response::HTTP_CONFLICT);
        }

        $providerCancelled = true;
        try {
            $providerManager->provider($meeting->provider)->cancelMeeting((string) $meeting->external_meeting_id);
        } catch (\Throwable $e) {
            // The platform record is still cancelled (join is refused); the calendar event may remain.
            $providerCancelled = false;
            Log::warning('Meeting provider cancel failed', ['meeting_id' => $meeting->id, 'provider' => $meeting->provider, 'error' => $e->getMessage()]);
        }

        $meeting->update(['status' => 'cancelled']);

        AuditLogger::log(action: 'meeting.cancelled', entityType: 'Meeting', entityId: $meeting->id, payload: ['provider_cancelled' => $providerCancelled]);

        return ApiResponse::success([
            'meeting' => $meeting,
            'provider_cancelled' => $providerCancelled,
            'message' => 'Meeting cancelled successfully.',
        ]);
    }

    /**
     * End a live now: nobody can take the link any more. What was attended stays.
     */
    public function end(Request $request, string $id): JsonResponse
    {
        $meeting = Meeting::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'meetings.manage', $meeting, 'لا يمكنك إنهاء حصة مباشرة لمدرس آخر.');

        if ($meeting->status === 'cancelled') {
            return ApiResponse::error('MEETING_CANCELLED', 'تم إلغاء هذه الحصة.', Response::HTTP_CONFLICT);
        }
        if (Carbon::parse($meeting->start_time ?? $meeting->created_at)->isFuture()) {
            return ApiResponse::error('MEETING_NOT_STARTED', 'لم تبدأ الحصة المباشرة بعد. يمكنك إلغاؤها.', Response::HTTP_CONFLICT);
        }
        // The filter makes a second press keep the first end time.
        $ended = Meeting::whereKey($meeting->id)->whereNull('ended_at')->update(['ended_at' => now(), 'status' => 'ended']);
        if ($ended) {
            AuditLogger::log(action: 'meeting.ended', entityType: 'Meeting', entityId: $meeting->id);
        }

        return ApiResponse::success(['meeting' => $meeting->refresh()]);
    }

    /**
     * Mock and Zoom providers fabricate links, so they are only available to automated tests.
     */
    private function simulatedProvidersAllowed(): bool
    {
        return app()->environment('testing');
    }

    /**
     * @return array<int, string>
     */
    private function allowedProviders(): array
    {
        return $this->simulatedProvidersAllowed()
            ? ['manual', 'google_meet', 'zoom', 'mock']
            : ['manual', 'google_meet'];
    }

    private function isStaff(?TenantUser $user): bool
    {
        return $user !== null && ($user->staff !== null || $user->type === 'staff' || $user->hasPermissionTo('meetings.manage'));
    }

    /**
     * Students see their enrolled courses and classes; parents their children's.
     */
    private function limitToOwnMeetings(Builder $query, TenantUser $user): void
    {
        $studentIds = collect([$user->student?->id])
            ->merge($user->parentProfile?->students()->pluck('students.id') ?? [])
            ->filter();

        $courseIds = Enrollment::whereIn('student_id', $studentIds)->where('status', 'active')->pluck('course_id');
        $sessionIds = ClassSession::whereHas('schoolClass.students', fn ($q) => $q->whereIn('students.id', $studentIds))->pluck('id');

        $query->where(function ($q) use ($courseIds, $sessionIds) {
            $q->whereIn('course_id', $courseIds)
                ->orWhereIn('session_id', $sessionIds);
        });
    }

    private function withinJoinWindow(Meeting $meeting): bool
    {
        // Lives saved without a time (before 2026-12-24) started when they were made.
        $start = Carbon::parse($meeting->start_time ?? $meeting->created_at);
        $grace = (int) config('services.meetings.join_window_minutes', 15);

        return now()->between(
            $start->copy()->subMinutes($grace),
            $start->copy()->addMinutes(($meeting->duration_minutes ?? 60) + $grace)
        );
    }

    /**
     * Who attended a live: every student expected (enrolled in the course or in the class) with their join record.
     */
    public function attendance(Request $request, string $id): JsonResponse
    {
        $meeting = Meeting::with(['course', 'session.schoolClass'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        if (! $this->isStaff($user)) {
            throw new AuthorizationException('حضور الحصة المباشرة متاح للمدرسين فقط.');
        }
        ScopeResolver::authorize($user, 'meetings.view', $meeting, 'لا يمكنك عرض حضور حصة مباشرة خارج نطاقك.');

        $expected = Student::with('user')
            ->where(function ($q) use ($meeting) {
                if ($meeting->course_id) {
                    $q->whereIn('id', Enrollment::where('course_id', $meeting->course_id)->where('status', 'active')->select('student_id'));
                }
                $classId = $meeting->session?->class_id;
                if ($classId) {
                    $q->orWhereHas('classes', fn ($c) => $c->where('classes.id', $classId));
                }
                if (! $meeting->course_id && ! $classId) {
                    $q->whereRaw('1 = 0');
                }
            })
            ->get();

        $joins = MeetingAttendance::where('meeting_id', $meeting->id)->get()->keyBy('student_id');

        $rows = $expected->map(fn (Student $student) => [
            'student_id' => $student->id,
            'name' => $student->user?->name,
            'student_code' => $student->student_code,
            'attended' => $joins->has($student->id),
            'first_joined_at' => $joins->get($student->id)?->first_joined_at,
            'join_count' => $joins->get($student->id)?->join_count ?? 0,
        ])->values();

        return ApiResponse::success([
            'meeting_id' => $meeting->id,
            'summary' => [
                'expected' => $rows->count(),
                'attended' => $rows->where('attended', true)->count(),
            ],
            'students' => $rows,
        ]);
    }

    private function recordAttendance(Meeting $meeting, string $studentId): void
    {
        $now = now();
        $existing = MeetingAttendance::where('meeting_id', $meeting->id)->where('student_id', $studentId)->first();

        if ($existing) {
            $existing->update(['last_joined_at' => $now, 'join_count' => $existing->join_count + 1]);

            return;
        }

        try {
            MeetingAttendance::create([
                'meeting_id' => $meeting->id,
                'student_id' => $studentId,
                'first_joined_at' => $now,
                'last_joined_at' => $now,
                'join_count' => 1,
            ]);
        } catch (UniqueConstraintViolationException) {
            // A parallel join already counted this student.
        }
    }

    /**
     * Staff see the lives they host and the lives of courses / class sessions in their scope.
     */
    private function limitToStaffScope(Builder $query, TenantUser $user): void
    {
        if ($user->permissionScope('meetings.view') === 'tenant') {
            return;
        }

        $courseIds = ScopeResolver::scopeCourses(Course::query(), $user, 'meetings.view')->select('id');
        $classIds = ScopeResolver::scopeClasses(SchoolClass::query(), $user, 'meetings.view')->select('id');

        $query->where(function ($q) use ($user, $courseIds, $classIds) {
            $q->whereIn('course_id', $courseIds)
                ->orWhereIn('session_id', ClassSession::whereIn('class_id', $classIds)->select('id'));
            if ($user->staff) {
                $q->orWhere('host_staff_id', $user->staff->id);
            }
        });
    }
}
