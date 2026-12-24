<?php

namespace App\Http\Middleware;

use App\Models\TenantUser;
use App\Support\Authorization\AbacEngine;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class TenantAuthorize
{
    /**
     * Handle an incoming request requiring a permission (any one of several).
     */
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();

        if (! $user instanceof TenantUser) {
            throw new AuthorizationException('This action requires an authenticated tenant user.');
        }

        $abacEngine = app(AbacEngine::class);

        $allowed = false;
        foreach ($permissions as $permission) {
            $allowed = $allowed || $abacEngine->authorize($user, $permission);
        }
        if (! $allowed) {
            throw new AuthorizationException(
                sprintf('Forbidden. Missing required permission or denied by policy [%s].', implode(', ', $permissions))
            );
        }

        return $next($request);
    }
}
