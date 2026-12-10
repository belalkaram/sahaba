<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Devices\LearnerDeviceGuard;
use App\Http\Controllers\Controller;
use App\Models\LearnerDevice;
use App\Models\Student;
use App\Models\TenantFeature;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantProfile;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-012 §4: the creator's device limit and per-learner device reset.
 */
class LearnerDeviceController extends Controller
{
    public function __construct(protected LearnerDeviceGuard $guard) {}

    /** GET /tenant/learner-access */
    public function showSettings(TenantContext $context): JsonResponse
    {
        if ($error = $this->refuseForSchoolTenants($context)) {
            return $error;
        }

        return ApiResponse::success($this->settingsPayload($context));
    }

    /** PUT /tenant/learner-access */
    public function updateSettings(Request $request, TenantContext $context): JsonResponse
    {
        if ($error = $this->refuseForSchoolTenants($context)) {
            return $error;
        }

        $validated = $request->validate([
            'device_limit' => ['sometimes', 'integer', 'min:'.LearnerDeviceGuard::MIN_LIMIT, 'max:'.LearnerDeviceGuard::MAX_LIMIT],
            // The creator chooses whether to offer exams and assignments (module `assessment`).
            'assessments_enabled' => ['sometimes', 'boolean'],
        ]);

        if (isset($validated['device_limit'])) {
            TenantSetting::setValue(TenantSetting::LEARNER_DEVICE_LIMIT, (int) $validated['device_limit']);
        }
        if (array_key_exists('assessments_enabled', $validated)) {
            TenantFeature::updateOrCreate(
                ['tenant_id' => $context->getTenantOrFail()->id, 'feature_key' => 'assessment'],
                ['enabled' => (bool) $validated['assessments_enabled']]
            );
            $context->getTenantOrFail()->unsetRelation('features');
        }
        AuditLogger::log(action: 'tenant.learner_access.updated', entityType: 'TenantSetting', payload: $validated);

        return ApiResponse::success($this->settingsPayload($context));
    }

    /** GET /students/{id}/devices */
    public function index(Request $request, string $id): JsonResponse
    {
        $student = $this->studentInScope($request, $id, 'students.view');

        $devices = LearnerDevice::where('user_id', $student->user_id)
            ->orderByDesc('last_seen_at')
            ->get(['id', 'user_agent', 'first_seen_at', 'last_seen_at']);

        return ApiResponse::success(['devices' => $devices, 'limit' => $this->guard->limit()]);
    }

    /** DELETE /students/{id}/devices */
    public function reset(Request $request, string $id): JsonResponse
    {
        $student = $this->studentInScope($request, $id, 'students.update');

        // `students.update` at `self` scope lets a learner edit their profile; it must not let them
        // clear their own devices, or the limit would mean nothing. Only someone else (staff) resets.
        if ($student->user_id === $request->user()->id) {
            throw new AuthorizationException('Forbidden. A learner cannot reset their own devices.');
        }

        $removed = $this->guard->reset($student->user);
        AuditLogger::log(
            action: 'student.devices.reset',
            entityType: 'Student',
            entityId: $student->id,
            payload: ['removed' => $removed],
        );

        return ApiResponse::success(['removed' => $removed]);
    }

    private function studentInScope(Request $request, string $id, string $permission): Student
    {
        /** @var TenantUser $user */
        $user = $request->user();
        $student = Student::with('user')->findOrFail($id);

        if (! ScopeResolver::canAccess($user, $permission, $student)) {
            throw new AuthorizationException('Forbidden. This student is outside your scope.');
        }

        return $student;
    }

    private function refuseForSchoolTenants(TenantContext $context): ?JsonResponse
    {
        if (TenantProfile::learnerProfile($context->getTenantOrFail()->type) !== 'adult') {
            return ApiResponse::error('NOT_APPLICABLE', 'هذا الإعداد خاص بحسابات صناع المحتوى.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return null;
    }

    private function settingsPayload(TenantContext $context): array
    {
        return [
            'assessments_enabled' => $context->getTenantOrFail()->hasFeature('assessment'),
            'device_limit' => $this->guard->limit(),
            'min' => LearnerDeviceGuard::MIN_LIMIT,
            'max' => LearnerDeviceGuard::MAX_LIMIT,
        ];
    }
}
