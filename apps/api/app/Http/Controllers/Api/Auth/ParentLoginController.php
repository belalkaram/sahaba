<?php

namespace App\Http\Controllers\Api\Auth;

use App\Domain\Authorization\Services\AuthPayloadBuilder;
use App\Domain\Identity\Services\ParentPortalGate;
use App\Domain\Identity\Services\ParentPortalLogin;
use App\Http\Controllers\Controller;
use App\Models\TenantToken;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ParentLoginController extends Controller
{
    /** POST /auth/parent/login {parent_phone, child_identifier} (ADR-013). */
    public function __invoke(Request $request, TenantContext $context, ParentPortalLogin $login): JsonResponse
    {
        $tenant = $context->getTenantOrFail();

        // Before any lookup, so a closed portal answers the same for every number.
        if (! $tenant->hasFeature('parents')) {
            return ApiResponse::error(ParentPortalGate::ERROR_CODE, ParentPortalGate::MESSAGE, Response::HTTP_FORBIDDEN);
        }

        $data = $request->validate([
            'parent_phone' => ['required', 'string', 'max:30'],
            'child_identifier' => ['required', 'string', 'max:50'],
        ]);

        $user = $login->resolve($data['parent_phone'], $data['child_identifier']);
        if (! $user) {
            return ApiResponse::error(
                'INVALID_CREDENTIALS',
                'ما لقينا ولي أمر وطالب مربوطين بهالبيانات. تأكد من الأرقام أو تواصل مع الإدارة.',
                Response::HTTP_UNAUTHORIZED
            );
        }

        $token = TenantToken::createTokenFor($user, 'parent_portal');
        AuditLogger::log(
            action: 'parent.portal_login',
            tenantId: $tenant->id,
            entityType: 'ParentProfile',
            entityId: $user->parentProfile->id,
            actorType: 'tenant_user',
            actorId: $user->id,
        );

        return ApiResponse::success([
            'token' => $token['plainTextToken'],
            'token_type' => 'Bearer',
            'auth_method' => 'parent_portal',
        ] + AuthPayloadBuilder::build($user, $tenant, $token['token']));
    }
}
