<?php

namespace App\Domain\Identity\Devices;

use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared HTTP step for password login and learner sign-up (ADR-012 §4): returns an error response,
 * or null when the device is admitted (or the rule does not apply to this user).
 */
class LearnerDeviceCheck
{
    public function __construct(protected LearnerDeviceGuard $guard) {}

    public function __invoke(Request $request, TenantUser $user, Tenant $tenant): ?JsonResponse
    {
        if (! $this->guard->appliesTo($user, $tenant)) {
            return null;
        }

        $deviceId = trim((string) $request->input('device_id', ''));
        if ($deviceId === '' || mb_strlen($deviceId) > 100) {
            return ApiResponse::error('DEVICE_ID_REQUIRED', 'Device identifier is required.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        try {
            $this->guard->admit($user, $deviceId, mb_substr((string) $request->userAgent(), 0, 255) ?: null);
        } catch (DeviceLimitReachedException $e) {
            return ApiResponse::error(
                'DEVICE_LIMIT_REACHED',
                'وصلت للحد الأقصى من الأجهزة المسموح بها. تواصل مع صاحب المحتوى لإعادة ضبط أجهزتك.',
                Response::HTTP_FORBIDDEN,
                ['limit' => $e->limit]
            );
        }

        return null;
    }
}
