<?php

namespace App\Http\Middleware;

use App\Support\Dialect;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Resolves the caller's dialect from Geo-IP / proxy headers ('eg' for Egypt, 'sa' otherwise).
 */
class ResolveDialect
{
    public function handle(Request $request, Closure $next): Response
    {
        $dialect = Dialect::resolve($request);
        Dialect::setCurrent($dialect);

        /** @var Response $response */
        $response = $next($request);
        $response->headers->set('X-Dialect', $dialect);

        return $response;
    }
}
