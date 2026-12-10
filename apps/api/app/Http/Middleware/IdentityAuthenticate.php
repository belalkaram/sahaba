<?php

namespace App\Http\Middleware;

use App\Models\IdentitySession;
use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** ADR-003: bearer = platform-level identity session. It never authenticates a tenant route. */
class IdentityAuthenticate
{
    public function handle(Request $request, Closure $next): Response
    {
        $plain = $request->bearerToken();
        $session = $plain
            ? IdentitySession::with('identity')->where('token_hash', hash('sha256', $plain))->where('expires_at', '>', now())->first()
            : null;

        if (! $session || ! $session->identity || $session->identity->status !== 'active') {
            return ApiResponse::error('UNAUTHENTICATED', 'Identity session is missing or expired.', Response::HTTP_UNAUTHORIZED);
        }

        if ($session->last_used_at === null || $session->last_used_at->diffInSeconds(now()) >= 60) {
            $session->update(['last_used_at' => now()]);
        }
        $request->attributes->set('identity_session', $session);
        $request->attributes->set('identity', $session->identity);

        return $next($request);
    }
}
