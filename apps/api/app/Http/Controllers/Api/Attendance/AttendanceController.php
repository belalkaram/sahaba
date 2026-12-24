<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Services\AttendanceRecorder;
use App\Domain\Attendance\Services\ScannedStudentResolver;
use App\Domain\Attendance\Services\SessionAttendanceWindow;
use App\Domain\Attendance\Services\SessionRoster;
use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    private const STATUS = 'required|string|in:present,absent,late,excused';

    public function __construct(
        private readonly AttendanceRecorder $recorder,
        private readonly SessionAttendanceWindow $window,
        private readonly SessionRoster $roster,
    ) {}

    /**
     * Record one student by hand (R5-4). Never replaces a record: the same status again is the same answer, another status
     * is 409 with the existing record, and the change goes through correct().
     */
    public function record(Request $request, string $sessionId): JsonResponse
    {
        $session = $this->manualSession($request->user(), $sessionId);
        $validated = $request->validate([
            'student_id' => 'required|uuid|exists:tenant.students,id',
            'status' => self::STATUS,
            'notes' => 'nullable|string|max:500',
            'makeup' => 'nullable|boolean',
            'makeup_for_session_id' => 'nullable|uuid',
        ]);

        $result = $this->recorder->record(
            $session,
            Student::with('user')->findOrFail($validated['student_id']),
            $validated['status'],
            $request->user(),
            'manual',
            $validated['notes'] ?? null,
            (bool) ($validated['makeup'] ?? false),
            $validated['makeup_for_session_id'] ?? null,
        );
        $record = $result['record']->load(['student.user', 'recordedBy']);

        if (! $result['created'] && $record->status !== $validated['status']) {
            throw AttendanceRefused::conflict('ATTENDANCE_EXISTS', 'حضور هذا الطالب مسجّل من قبل. لتغييره استخدم «تصحيح الحضور».', ['record' => $record]);
        }

        return ApiResponse::success(['record' => $record, 'already_recorded' => ! $result['created']]);
    }

    /** One status for everyone not recorded yet, or for the students named. Existing records are left alone. */
    public function bulk(Request $request, string $sessionId): JsonResponse
    {
        $session = $this->manualSession($request->user(), $sessionId);
        $validated = $request->validate([
            'status' => self::STATUS,
            'student_ids' => 'nullable|array|min:1|max:1000',
            'student_ids.*' => 'uuid',
            'notes' => 'nullable|string|max:500',
        ]);

        return ApiResponse::success($this->recorder->recordRemaining(
            $session,
            $validated['status'],
            $request->user(),
            $validated['student_ids'] ?? null,
            $validated['notes'] ?? null,
        ));
    }

    /**
     * Record by scanning a card or the student's live QR (R5-2).
     */
    public function qrScan(Request $request, string $sessionId, TenantContext $context, ScannedStudentResolver $scanned): JsonResponse
    {
        $session = ClassSession::with('schoolClass')->findOrFail($sessionId);
        /** @var TenantUser $user */
        $user = $request->user();
        if (! ScopeResolver::canAccess($user, 'attendance.scan', $session) && ! ScopeResolver::canAccess($user, 'attendance.record', $session)) {
            throw new AuthorizationException('لا يمكنك مسح الحضور في فصل خارج نطاقك.');
        }
        $request->validate([
            'token' => 'nullable|string|max:2000',
            'qr_data' => 'nullable|string|max:2000',
            'makeup' => 'nullable|boolean',
            'makeup_for_session_id' => 'nullable|uuid',
        ]);

        $this->window->assertOpen($session);
        if ($session->attendance_mode === 'manual') {
            throw new AttendanceRefused('QR_SCAN_DISABLED', 'مسح الـ QR غير متاح لهذه الجلسة (وضع التسجيل اليدوي فقط).');
        }

        $tenant = $context->getTenantOrFail();
        $student = $scanned->resolve($request->input('token'), $request->input('qr_data'), $tenant);
        $status = $this->scanStatus($session, $tenant);
        $result = $this->recorder->record(
            $session,
            $student,
            $status,
            $user,
            'qr',
            null,
            $request->boolean('makeup'),
            $request->input('makeup_for_session_id'),
        );
        $record = $result['record'];
        $message = ! $result['created'] ? 'مسجل مسبقاً في هذه الجلسة' : ($status === 'late' ? 'تم تسجيل حضور الطالب (متأخر)' : 'تم تسجيل الحضور بنجاح');
        $already = ! $result['created'];

        // A student marked absent who then arrives and scans is recorded as late (owner decision 2026-12-01).
        if ($already && $record->status === 'absent') {
            $record = $this->recorder->correct($record, 'late', 'وصل الطالب بعد رصده غائباً وسُجّل حضوره بمسح QR.', $user, 'qr');
            $message = 'كان مسجلاً غائباً، وتم تحويله إلى متأخر';
            $already = false;
        }

        return ApiResponse::success([
            'already_recorded' => $already,
            'record' => $record->load(['student.user', 'recordedBy']),
            'student' => [
                'id' => $student->id,
                'name' => $student->user?->name,
                'student_code' => $student->student_code,
                'photo_initial' => mb_substr($student->user?->name ?? 'ط', 0, 1),
                'status' => $record->status,
            ],
            'message' => $message,
        ]);
    }

    /**
     * Correct an attendance record with mandatory reason & audit history (R5-4). Allowed after the session ended.
     */
    public function correct(Request $request, string $id): JsonResponse
    {
        $record = AttendanceRecord::with(['session.schoolClass'])->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'attendance.correct', $record, 'لا يمكنك تعديل حضور فصل خارج نطاقك.');

        $validated = $request->validate([
            'status' => self::STATUS,
            'reason' => 'required|string|min:3|max:500',
        ]);
        $record = $this->recorder->correct($record, $validated['status'], trim($validated['reason']), $request->user());

        return ApiResponse::success([
            'message' => 'تم تعديل حالة الحضور بنجاح.',
            'record' => $record->load(['student.user', 'recordedBy', 'changes.changedBy']),
        ]);
    }

    /**
     * Undo a record made by mistake a moment ago (P6.6). See AttendanceRecorder::undo() for the limits.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $record = AttendanceRecord::with(['session.schoolClass'])->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'attendance.delete', $record, 'لا يمكنك حذف حضور فصل خارج نطاقك.');
        $validated = $request->validate(['reason' => 'nullable|string|max:500']);

        $this->recorder->undo($record, $request->user(), $validated['reason'] ?? 'تراجع فوري عن المسح');

        return ApiResponse::success(['message' => 'تم التراجع عن تسجيل الحضور بنجاح.']);
    }

    /**
     * The session's attendance: summary, records, and the class roster with who is still missing. Open to anyone who may
     * record or scan here, because they need the list to do it.
     */
    public function report(Request $request, string $sessionId): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();
        if (ScopeResolver::isLearnerScope($user->permissionScope('attendance.view'))) {
            throw new AuthorizationException('تقرير حضور الحصة متاح للمدرسين فقط.');
        }

        $session = ClassSession::with([...SessionRoster::RELATIONS, 'attendanceRecords.recordedBy', 'attendanceRecords.changes.changedBy'])->findOrFail($sessionId);
        $allowed = collect(['attendance.view', 'attendance.record', 'attendance.scan', 'sessions.view'])
            ->contains(fn (string $permission) => ! ScopeResolver::isLearnerScope($user->permissionScope($permission)) && ScopeResolver::canAccess($user, $permission, $session));
        if (! $allowed) {
            throw new AuthorizationException('لا يمكنك عرض حضور حصة خارج نطاقك.');
        }

        return ApiResponse::success([
            'session' => $this->roster->describe($session),
            'summary' => $this->roster->summary($session),
            'records' => $session->attendanceRecords,
            'roster' => $this->roster->rows($session),
            'unrecorded' => $this->roster->unrecorded($session),
        ]);
    }

    private function manualSession(TenantUser $user, string $sessionId): ClassSession
    {
        $session = ClassSession::with('schoolClass')->findOrFail($sessionId);
        ScopeResolver::authorize($user, 'attendance.record', $session, 'لا يمكنك رصد الحضور في فصل خارج نطاقك.');
        $this->window->assertOpen($session);
        if ($session->attendance_mode === 'qr') {
            throw new AttendanceRefused('MANUAL_ATTENDANCE_DISABLED', 'التسجيل اليدوي غير مفعل لهذه الجلسة (وضع الـ QR فقط).');
        }

        return $session;
    }

    /** OD-29 / P6: late after `late_after_minutes` (15 by default). */
    private function scanStatus(ClassSession $session, Tenant $tenant): string
    {
        $lateAfter = (int) ($tenant->brand_settings['late_after_minutes'] ?? 15);

        return $session->starts_at && now()->gt($session->starts_at->clone()->addMinutes($lateAfter)) ? 'late' : 'present';
    }
}
