<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** ADR-003: the global identity feature is built but closed; while IDENTITY_ENABLED is false its routes do not exist. */
class IdentityEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('identity.enabled')) {
            return ApiResponse::error('NOT_FOUND', 'Not found.', Response::HTTP_NOT_FOUND);
        }

        return $next($request);
    }
}
