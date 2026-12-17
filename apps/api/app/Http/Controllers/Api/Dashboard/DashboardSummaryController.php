<?php

namespace App\Http\Controllers\Api\Dashboard;

use App\Domain\Dashboard\Services\DashboardSectionRegistry;
use App\Domain\Dashboard\Services\DashboardSummaryService;
use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class DashboardSummaryController extends Controller
{
    /**
     * GET /dashboard/summary?sections=students,payments — PERF-07.
     *
     * Each section is gated by its own module + permission and scoped like its list endpoint; a section the caller
     * may not see is left out of `data.sections`.
     */
    public function __invoke(
        Request $request,
        TenantContext $tenantContext,
        DashboardSectionRegistry $registry,
        DashboardSummaryService $summary,
    ): JsonResponse {
        /** @var TenantUser $user */
        $user = $request->user();

        $sections = $summary->summarize($user, $tenantContext->getTenant(), $this->requestedSections($request, $registry));

        // Always a JSON object, also when no section is available (an empty PHP array would encode as `[]`).
        return ApiResponse::success(['sections' => (object) $sections]);
    }

    /** @return list<string>|null */
    private function requestedSections(Request $request, DashboardSectionRegistry $registry): ?array
    {
        $request->validate(['sections' => 'nullable|string|max:500']);

        if (! $request->filled('sections')) {
            return null;
        }

        $requested = array_values(array_unique(array_filter(array_map('trim', explode(',', (string) $request->query('sections'))))));
        $unknown = array_diff($requested, $registry->keys());

        if ($unknown !== []) {
            throw ValidationException::withMessages([
                'sections' => ['Unknown dashboard sections: '.implode(', ', $unknown).'.'],
            ]);
        }

        return $requested;
    }
}
