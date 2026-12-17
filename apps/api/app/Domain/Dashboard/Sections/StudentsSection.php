<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;

/** Students the caller can see (same scope as `GET /students`): total and active. */
class StudentsSection implements DashboardSection
{
    public function key(): string
    {
        return 'students';
    }

    public function module(): ?string
    {
        return null;
    }

    public function permissions(): array
    {
        return ['students.view'];
    }

    public function compute(TenantUser $user): array
    {
        $row = ScopeResolver::scopeStudents(Student::query(), $user, 'students.view')
            ->toBase()
            ->selectRaw('count(*) as total, coalesce(sum(case when status = ? then 1 else 0 end), 0) as active', ['active'])
            ->first();

        return [
            'total' => (int) $row->total,
            'active' => (int) $row->active,
        ];
    }
}
