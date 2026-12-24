<?php

namespace App\Domain\Dashboard\Services;

use App\Domain\Dashboard\Support\StaffPermission;
use App\Models\Tenant;
use App\Models\TenantUser;

/**
 * PERF-07: the staff dashboard summary — counts, sums and short lists computed in SQL instead of the dashboards
 * downloading whole tables. Each section is gated by module + permission and follows the caller's scope.
 */
class DashboardSummaryService
{
    public function __construct(
        private readonly DashboardSectionRegistry $registry,
        private readonly StaffPermission $permission,
    ) {}

    /**
     * @param  list<string>|null  $only  section keys to compute; null = every section the caller may see
     * @return array<string, array<string, mixed>>
     */
    public function summarize(TenantUser $user, Tenant $tenant, ?array $only = null): array
    {
        $sections = [];

        foreach ($this->registry->all() as $section) {
            if ($only !== null && ! in_array($section->key(), $only, true)) {
                continue;
            }
            if ($section->module() !== null && ! $tenant->hasFeature($section->module())) {
                continue;
            }
            if (! $this->permission->grantsAny($user, $section->permissions())) {
                continue;
            }

            $data = $section->compute($user);
            if ($data !== []) {
                $sections[$section->key()] = $data;
            }
        }

        return $sections;
    }
}
