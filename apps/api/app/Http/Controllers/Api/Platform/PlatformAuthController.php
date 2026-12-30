<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Access\AccessResolver;
use App\Domain\Access\AccessRuleSet;
use App\Http\Controllers\Controller;
use App\Models\PlatformToken;
use App\Models\PlatformUser;
use App\Models\SupportAccessLog;
use App\Models\SupportExchangeCode;
use App\Models\TenantToken;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantDatabaseManager;
use App\Tenancy\TenantRunner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

/**
 * PlatformAuthController (R1-A9)
 *
 * Handles control-plane platform user authentication and support session termination.
 */
class PlatformAuthController extends Controller
{
    /**
     * POST /platform/auth/login
     * Authenticate platform user and issue platform bearer token.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $user = PlatformUser::with('roles')
            ->where('email', strtolower(trim($validated['email'])))
            ->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            return ApiResponse::error(
                'INVALID_CREDENTIALS',
                'Invalid email or password.',
                Response::HTTP_UNAUTHORIZED
            );
        }

        if (! $user->isActive()) {
            return ApiResponse::error(
                'USER_INACTIVE',
                'Platform account is suspended.',
                Response::HTTP_FORBIDDEN
            );
        }

        $tokenResult = $user->createToken();

        AuditLogger::log(
            action: 'platform.login',
            actorType: 'platform_user',
            actorId: (string) $user->id,
            actorEmail: $user->email,
        );

        return ApiResponse::success([
            'token' => $tokenResult['plainTextToken'],
            'token_type' => 'Bearer',
            'expires_at' => $tokenResult['token']->expires_at?->toIso8601String(),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'roles' => $user->roles->map(fn ($r) => [
                    'name' => $r->name,
                    'label' => $r->label,
                ]),
                'permissions' => $user->permissions(),
            ],
        ]);
    }

    /**
     * POST /platform/auth/confirm
     * The password again, before a sensitive change (DAC-4). Counts for this session only, for a few minutes.
     */
    public function confirm(Request $request): JsonResponse
    {
        $validated = $request->validate(['password' => 'required|string']);
        /** @var PlatformUser $user platform.person refuses anything else */
        $user = $request->attributes->get('platform_user');
        if (! Hash::check($validated['password'], $user->password)) {
            return ApiResponse::error('INVALID_CREDENTIALS', 'كلمة المرور غير صحيحة.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        $request->attributes->get('platform_token')->update(['confirmed_at' => now()]);

        return ApiResponse::success(['confirmed_until' => now()->addMinutes(config('access.confirm_minutes'))->toIso8601String()]);
    }

    /**
     * GET /platform/auth/me
     * Return authenticated platform user and roles.
     */
    public function me(Request $request): JsonResponse
    {
        /** @var PlatformUser|null $user */
        $user = $request->attributes->get('platform_user');

        if ($user) {
            $user->loadMissing('roles');

            return ApiResponse::success([
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'roles' => $user->roles->map(fn ($r) => [
                    'name' => $r->name,
                    'label' => $r->label,
                ]),
                'permissions' => $user->permissions(),
                'closed_pages' => array_map(fn (array $s) => ['message' => $s['message'], 'until' => $s['until']], (new AccessResolver(AccessRuleSet::forPlatform()))->closed(['platform'])),
            ]);
        }

        // Static token actor fallback
        return ApiResponse::success([
            'id' => null,
            'name' => 'Platform Administrator (Token)',
            'email' => 'platform-admin@system.local',
            'status' => 'active',
            'roles' => [
                ['name' => 'super_admin', 'label' => 'مدير المنصة العام'],
            ],
            'permissions' => ['*'],
        ]);
    }

    /**
     * POST /platform/auth/logout
     * Revoke active platform bearer token.
     */
    public function logout(Request $request): JsonResponse
    {
        /** @var PlatformToken|null $token */
        $token = $request->attributes->get('platform_token');

        if ($token) {
            $token->delete();
        }

        return ApiResponse::success(['message' => 'Platform session ended successfully.']);
    }

    /**
     * POST /platform/support-sessions/{id}/end
     * Terminate an active support session immediately.
     */
    public function endSupportSession(Request $request, string $id): JsonResponse
    {
        $session = SupportAccessLog::findOrFail($id);

        $session->end();

        SupportExchangeCode::where('tenant_id', $session->tenant_id)->whereNull('used_at')->update(['used_at' => now()]);
        // The token opened with this session's code (valid 60 s after the session starts) stops working now. An academy
        // whose schema was never made, or is gone, holds no tokens.
        if ($session->tenant && $session->accessed_at && app(TenantDatabaseManager::class)->schemaExists(app(TenantDatabaseManager::class)->getSchemaName($session->tenant))) {
            app(TenantRunner::class)->run($session->tenant, fn () => TenantToken::where('name', 'support_token')
                ->whereBetween('created_at', [$session->accessed_at->copy()->subSecond(), $session->accessed_at->copy()->addSeconds(65)])->delete());
        }

        AuditLogger::log(
            action: 'platform.support_session_ended',
            tenantId: $session->tenant_id,
            entityType: 'SupportAccessLog',
            entityId: $session->id,
            payload: [
                'ended_at' => $session->ended_at?->toIso8601String(),
            ]
        );

        return ApiResponse::success([
            'id' => $session->id,
            'status' => $session->status,
            'ended_at' => $session->ended_at?->toIso8601String(),
            'message' => 'Support session ended successfully.',
        ]);
    }
}
