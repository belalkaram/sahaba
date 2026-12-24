<?php

namespace App\Support\Authorization\Rules;

use App\Models\Course;
use App\Models\TenantUser;
use App\Support\Authorization\AbacRule;
use App\Support\Authorization\AccessDecision;
use App\Support\Authorization\ScopeResolver;

/**
 * Changing or deleting a course follows the user's effective scope on that permission (the widest of all their
 * roles), never a role name: `own` reaches their own courses only, `branch` / `tenant` reach every course.
 */
class TeacherCourseRule implements AbacRule
{
    public function evaluate(TenantUser $user, string $action, mixed $resource = null, array $context = []): AccessDecision
    {
        if (! $resource instanceof Course) {
            return AccessDecision::INHERIT;
        }

        if ($action === 'courses.update' || $action === 'courses.delete') {
            return ScopeResolver::canAccess($user, $action, $resource) ? AccessDecision::ALLOW : AccessDecision::DENY;
        }

        return AccessDecision::INHERIT;
    }
}
