<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\Course;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;

/** Courses the caller can see (same scope as `GET /courses`): total and published. */
class CoursesSection implements DashboardSection
{
    public function key(): string
    {
        return 'courses';
    }

    public function module(): ?string
    {
        return 'online';
    }

    public function permissions(): array
    {
        return ['courses.view'];
    }

    public function compute(TenantUser $user): array
    {
        $row = ScopeResolver::scopeCourses(Course::query(), $user, 'courses.view')
            ->toBase()
            ->selectRaw('count(*) as total, coalesce(sum(case when status = ? then 1 else 0 end), 0) as published', ['published'])
            ->first();

        return [
            'total' => (int) $row->total,
            'published' => (int) $row->published,
        ];
    }
}
