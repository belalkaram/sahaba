<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Exceptions\AttendanceRefused;
use App\Domain\Attendance\Services\PaperTestScores;
use App\Http\Controllers\Controller;
use App\Models\OfflineAssessment;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\AcademyTime;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class OfflineAssessmentController extends Controller
{
    /**
     * List offline assessments for a class.
     */
    public function index(Request $request, string $classId): JsonResponse
    {
        $schoolClass = SchoolClass::findOrFail($classId);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classes.view')) {
            throw new AuthorizationException('You do not have permission to view class details.');
        }

        if (! ScopeResolver::canAccess($user, 'classes.view', $schoolClass)) {
            throw new AuthorizationException('You are not authorized to view assessments for this class.');
        }

        $assessments = OfflineAssessment::with(['createdByStaff.user', 'session:id,title,starts_at'])
            ->withCount('scores')
            ->where('class_id', $schoolClass->id)
            ->orderBy('date', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();

        return ApiResponse::success([
            'class_id' => $schoolClass->id,
            'assessments' => $assessments,
        ]);
    }

    /**
     * Create a new offline assessment for a class.
     */
    public function store(Request $request, string $classId): JsonResponse
    {
        $schoolClass = SchoolClass::findOrFail($classId);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('offline_assessments.manage')) {
            throw new AuthorizationException('You do not have permission to manage offline assessments.');
        }

        if (! ScopeResolver::canAccess($user, 'offline_assessments.manage', $schoolClass)) {
            throw new AuthorizationException('You can only create offline assessments for your own classes.');
        }

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'max_score' => 'required|numeric|min:1|max:1000',
            'date' => 'nullable|date',
            'session_id' => 'nullable|uuid|exists:tenant.sessions,id',
            'description' => 'nullable|string|max:1000',
        ]);

        if (! empty($validated['session_id']) && ! $schoolClass->sessions()->whereKey($validated['session_id'])->exists()) {
            throw new AttendanceRefused('SESSION_NOT_IN_CLASS', 'الحصة المختارة ليست من حصص هذه الشعبة.');
        }

        $assessment = $schoolClass->offlineAssessments()->create([
            'session_id' => $validated['session_id'] ?? null,
            'title' => $validated['title'],
            'max_score' => $validated['max_score'],
            'date' => $validated['date'] ?? AcademyTime::today()->toDateString(),
            'description' => $validated['description'] ?? null,
            'created_by_staff_id' => $user->staff?->id,
        ]);

        AuditLogger::log(
            action: 'offline_assessment.created',
            entityType: 'OfflineAssessment',
            entityId: $assessment->id,
            payload: [
                'class_id' => $schoolClass->id,
                'title' => $assessment->title,
                'max_score' => $assessment->max_score,
            ]
        );

        return ApiResponse::success([
            'assessment' => $assessment->load(['createdByStaff.user']),
        ], Response::HTTP_CREATED);
    }

    /**
     * Show assessment details along with student scores.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $assessment = OfflineAssessment::with([
            'schoolClass.activeStudents.user',
            'schoolClass.students.user',
            'session:id,title,starts_at',
            'scores.student.user',
            'createdByStaff.user',
        ])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('classes.view')) {
            throw new AuthorizationException('You do not have permission to view class details.');
        }

        if (! ScopeResolver::canAccess($user, 'classes.view', $assessment->schoolClass)) {
            throw new AuthorizationException('You are not authorized to view this assessment.');
        }

        return ApiResponse::success([
            'assessment' => $assessment,
        ]);
    }

    /**
     * Record scores for students on an offline assessment.
     */
    public function recordScores(Request $request, string $id, PaperTestScores $scores): JsonResponse
    {
        $assessment = OfflineAssessment::with('schoolClass')->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->hasPermissionTo('offline_scores.record')) {
            throw new AuthorizationException('You do not have permission to record offline assessment scores.');
        }

        if (! ScopeResolver::canAccess($user, 'offline_scores.record', $assessment->schoolClass)) {
            throw new AuthorizationException('You can only record scores for assessments in your assigned classes.');
        }

        $validated = $request->validate([
            'scores' => 'required|array|min:1|max:1000',
            'scores.*.student_id' => 'required|uuid',
            'scores.*.score' => 'nullable|numeric|min:0',
            'scores.*.is_absent' => 'nullable|boolean',
            'scores.*.notes' => 'nullable|string|max:500',
        ]);

        $result = $scores->record($assessment, $validated['scores'], $user);

        AuditLogger::log(
            action: 'offline_scores.recorded',
            entityType: 'OfflineAssessment',
            entityId: $assessment->id,
            payload: [
                'count' => count($result['scores']),
            ]
        );

        return ApiResponse::success([
            'count' => count($result['scores']),
            'scores' => $result['scores'],
            'skipped' => $result['skipped'],
        ], Response::HTTP_OK);
    }
}
