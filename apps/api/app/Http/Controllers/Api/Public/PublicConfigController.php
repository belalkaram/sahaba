<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Identity\Services\EmailVerificationService;
use App\Http\Controllers\Controller;
use App\Models\PlatformSetting;
use App\Support\ApiResponse;
use App\Support\Dialect;
use Illuminate\Http\JsonResponse;

/**
 * Unauthenticated runtime configuration for public pages. Only non-sensitive flags belong here.
 */
class PublicConfigController extends Controller
{
    /**
     * GET /public/config
     */
    public function show(): JsonResponse
    {
        return ApiResponse::success([
            // OD-20: off unless a platform admin explicitly enables it.
            // ADR-003: the workspace switcher / OTP sign-in is shown only when the platform opened the feature.
            'email_verification_required' => EmailVerificationService::required(),
            'identity_enabled' => (bool) config('identity.enabled'),
            'demo_login_enabled' => (bool) PlatformSetting::getValue(PlatformSetting::DEMO_LOGIN_ENABLED, false),
            // ADR-012 §1 (SEG-8): public content-creator sign-up is closed unless the super admin turns it on.
            'creator_signup_enabled' => (bool) PlatformSetting::getValue(PlatformSetting::CREATOR_SIGNUP_ENABLED, false),
            // Geo-IP dialect: 'eg' for Egyptian IPs, 'sa' for all other IPs.
            'dialect' => Dialect::current(),
        ]);
    }
}
