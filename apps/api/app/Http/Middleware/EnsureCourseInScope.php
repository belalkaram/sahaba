<?php

namespace App\Http\Middleware;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Models\Course;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Closure;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Every `/courses/{courseId}/...` assessment route acts on one course: the course must be in the caller's scope
 * (R-AUD-1). `tenant.can:` only proves the permission exists; this proves the course is theirs to touch.
 *
 * - Staff: the course is in their `courses.view` scope (own course, assigned, branch or tenant).
 * - Learners reading: the course is in their `courses.view` scope (an active enrollment, or a linked child's).
 * - Learners acting (start an exam, submit work): full content access — published, enrolled and paid.
 */
class EnsureCourseInScope
{
    public function __construct(private readonly ContentAccessPolicy $policy) {}

    public function handle(Request $request, Closure $next): Response
    {
        $courseId = $request->route('courseId');
        $user = $request->user();

        if ($courseId === null || ! $user instanceof TenantUser) {
            return $next($request);
        }

        // Unknown course: let the route's own permission check (403) run first; the controller then answers 404.
        $course = Course::find($courseId);
        if ($course === null) {
            return $next($request);
        }
        $isLearner = ScopeResolver::isLearnerScope($user->permissionScope('courses.view'))
            || ($user->staff === null && $user->type !== 'staff');

        if (! $isLearner) {
            $ownsCourse = $user->staff !== null && $course->teacher_staff_id === $user->staff->id;
            if (! $ownsCourse) {
                ScopeResolver::authorize($user, 'courses.view', $course, 'هذا المقرر خارج نطاق صلاحياتك.');
            }

            return $next($request);
        }

        // Reading: an active enrollment (own or a linked child's) is enough, so past results stay visible.
        // Acting: the full content decision — published, enrolled and paid.
        $allowed = ($request->isMethodSafe() && ScopeResolver::canAccess($user, 'courses.view', $course))
            || $this->policy->canAccessCourse($user, $course)->isAllowed();

        if (! $allowed) {
            throw new AuthorizationException('يجب أن تكون مسجلاً في هذا المقرر.');
        }

        return $next($request);
    }
}
