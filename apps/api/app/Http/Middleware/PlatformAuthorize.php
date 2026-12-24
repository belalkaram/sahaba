<?php

namespace App\Http\Middleware;

use App\Models\PlatformUser;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * DAC-2: `platform.can:<permission>`, after `platform.auth`. The static token used by tests and local setup acts as
 * the super admin, except where `platform.person` asks for a real account.
 */
class PlatformAuthorize
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->attributes->get('platform_user');
        $allowed = $user instanceof PlatformUser
            ? $user->hasPermission($permission)
            : $request->attributes->get('platform_actor_type') === 'platform_token';

        if (! $allowed) {
            return ApiResponse::error('PLATFORM_FORBIDDEN', 'حسابك على المنصة ما عنده صلاحية لهذا الإجراء.', Response::HTTP_FORBIDDEN, ['permission' => $permission]);
        }

        return $next($request);
    }
}
