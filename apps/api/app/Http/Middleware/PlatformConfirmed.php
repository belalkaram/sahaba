<?php

namespace App\Http\Middleware;

use App\Models\PlatformToken;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * DAC-4: the most powerful screens. A named platform account only (the static token is refused everywhere here), and
 * with `:recent` a password typed in this session during the last minutes (POST /platform/auth/confirm).
 */
class PlatformConfirmed
{
    public function handle(Request $request, Closure $next, ?string $recent = null): Response
    {
        $token = $request->attributes->get('platform_token');
        if (! $token instanceof PlatformToken) {
            return ApiResponse::error('PLATFORM_PERSON_REQUIRED', 'هذه الشاشة تحتاج دخولاً بحساب شخصي على المنصة.', Response::HTTP_FORBIDDEN);
        }
        if ($recent !== null && ($token->confirmed_at === null || $token->confirmed_at->lt(now()->subMinutes(config('access.confirm_minutes'))))) {
            return ApiResponse::error('CONFIRMATION_REQUIRED', 'اكتب كلمة مرورك للتأكيد قبل الحفظ.', Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
