<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Services\HomeworkCheckRecorder;
use App\Http\Controllers\Controller;
use App\Models\ClassSession;
use App\Models\OfflineHomeworkCheck;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OfflineHomeworkCheckController extends Controller
{
    /**
     * List homework checks for a specific session.
     */
    public function index(Request $request, string $sessionId): JsonResponse
    {
        $session = ClassSession::with('schoolClass')->findOrFail($sessionId);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('sessions.view')) {
            throw new AuthorizationException('You do not have permission to view session details.');
        }

        if (! ScopeResolver::canAccess($user, 'sessions.view', $session)) {
            throw new AuthorizationException('You are not authorized to view homework checks for this session.');
        }

        $checks = OfflineHomeworkCheck::with(['student.user', 'checkedByStaff.user'])
            ->where('session_id', $session->id)
            ->get();

        return ApiResponse::success([
            'session_id' => $session->id,
            'checks' => $checks,
        ]);
    }

    /**
     * Record or update homework check for a single student.
     */
    public function store(Request $request, string $sessionId, HomeworkCheckRecorder $recorder): JsonResponse
    {
        $session = $this->recordable($request->user(), $sessionId);
        $validated = $request->validate([
            'student_id' => 'required|uuid|exists:tenant.students,id',
            'status' => 'required|string|in:done,partial,not_done,absent',
            'note' => 'nullable|string|max:500',
        ]);

        $check = $recorder->record($session, [$validated], $request->user())['checks'][0]
            ?? throw new AttendanceRefused('STUDENT_NOT_IN_CLASS', 'الطالب غير مسجل في هذه المجموعة/الفصل الدراسي.');

        AuditLogger::log(
            action: 'homework_check.recorded',
            entityType: 'OfflineHomeworkCheck',
            entityId: $check->id,
            payload: ['session_id' => $session->id, 'student_id' => $check->student_id, 'status' => $check->status, 'note' => $check->note],
        );

        return ApiResponse::success(['check' => $check->load(['student.user', 'checkedByStaff.user'])]);
    }

    /**
     * Bulk record or update homework checks for multiple students.
     */
    public function bulk(Request $request, string $sessionId, HomeworkCheckRecorder $recorder): JsonResponse
    {
        $session = $this->recordable($request->user(), $sessionId);
        $validated = $request->validate([
            'checks' => 'required|array|min:1|max:1000',
            'checks.*.student_id' => 'required|uuid',
            'checks.*.status' => 'required|string|in:done,partial,not_done,absent',
            'checks.*.note' => 'nullable|string|max:500',
        ]);

        $result = $recorder->record($session, $validated['checks'], $request->user());

        AuditLogger::log(
            action: 'homework_check.bulk_recorded',
            entityType: 'ClassSession',
            entityId: $session->id,
            payload: ['count' => count($result['checks'])],
        );

        return ApiResponse::success(['count' => count($result['checks']), 'checks' => $result['checks'], 'skipped' => $result['skipped']]);
    }

    /** Homework is marked before, during or after the session; never for a cancelled one. */
    private function recordable(TenantUser $user, string $sessionId): ClassSession
    {
        $session = ClassSession::with('schoolClass')->findOrFail($sessionId);
        ScopeResolver::authorize($user, 'homework_checks.record', $session, 'You can only record homework checks for sessions in your assigned classes.');
        if ($session->status === 'cancelled') {
            throw new AttendanceRefused('SESSION_CLOSED', 'الحصة ملغاة ولا يمكن متابعة واجبها.');
        }

        return $session;
    }
}
