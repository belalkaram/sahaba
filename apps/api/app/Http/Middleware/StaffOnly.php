<?php

namespace App\Http\Middleware;

use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * DAC-2: for routes that return a whole class or course. A student or parent is "in scope" for the class, but must
 * not read the others in it, so a learner scope (`self`, `linked`) on the permission is refused.
 */
class StaffOnly
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();
        $scope = $user instanceof TenantUser ? $user->permissionScope($permission) : null;

        if ($scope === null || ScopeResolver::isLearnerScope($scope)) {
            throw new AuthorizationException('هذه البيانات للكادر فقط.');
        }

        return $next($request);
    }
}
