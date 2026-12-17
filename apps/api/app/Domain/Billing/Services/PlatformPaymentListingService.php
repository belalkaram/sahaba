<?php

namespace App\Domain\Billing\Services;

use App\Domain\Billing\ValueObjects\PlatformPaymentFilters;
use App\Models\PaymentRequest;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use Throwable;

/**
 * Cross-tenant payment review list for the platform (OD-27, ADR-004, PERF-04).
 *
 * Each tenant is its own schema, so the list is a k-way merge. Cost per request, with T tenants
 * in scope, page p and page size n:
 *  - phase 1, per tenant (3 queries): status totals (GROUP BY), filtered COUNT, and the keys
 *    (id, submitted_at) of at most p*n rows ordered submitted_at DESC, id. Any row of the global
 *    page is within the first p*n rows of its own tenant, so the merge is exact.
 *  - merge the T*p*n keys in PHP, take the requested page (n keys).
 *  - phase 2, only for tenants that own a row of the page: load those rows with their relations.
 * The query count depends on T, never on the number of payment requests.
 */
class PlatformPaymentListingService
{
    private const RELATIONS = ['student.user', 'package', 'reviewLogs'];

    public function __construct(private readonly TenantRunner $runner) {}

    /**
     * @return array{payment_requests: Collection, metrics: array, pagination: array}
     */
    public function list(PlatformPaymentFilters $filters): array
    {
        $tenants = $this->tenantsInScope($filters->tenantId);

        $metrics = ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'collected' => 0.0];
        $total = 0;
        $keys = [];

        foreach ($tenants as $position => $tenant) {
            try {
                $slice = $this->runner->run($tenant, fn () => $this->scanTenant($filters));
            } catch (Throwable) {
                // A tenant schema that is not migrated or unreachable is skipped, as before.
                continue;
            }

            foreach ($slice['metrics'] as $key => $value) {
                $metrics[$key] += $value;
            }
            $total += $slice['total'];
            foreach ($slice['keys'] as $row) {
                $keys[] = ['tenant' => $position, 'id' => $row->id, 'submitted_at' => $row->submitted_at];
            }
        }

        $pageKeys = array_slice($this->sortKeys($keys), $filters->offset(), $filters->perPage);

        return [
            'payment_requests' => $this->hydratePage($pageKeys, $tenants),
            'metrics' => [
                'total_requests' => $total,
                'pending_count' => $metrics['pending'],
                'approved_count' => $metrics['approved'],
                'rejected_count' => $metrics['rejected'],
                'total_amount_collected' => round($metrics['collected'], 2),
            ],
            'pagination' => [
                'current_page' => $filters->page,
                'per_page' => $filters->perPage,
                'total' => $total,
                'last_page' => max((int) ceil($total / $filters->perPage), 1),
            ],
        ];
    }

    /** @return EloquentCollection<int, Tenant> */
    private function tenantsInScope(?string $tenantId): EloquentCollection
    {
        return Tenant::query()
            ->with('databaseConfig')
            ->when($tenantId, fn ($query) => $query->where('id', $tenantId))
            ->orderBy('id') // stable tie-break between tenants, so pages never overlap
            ->get();
    }

    /**
     * Phase 1 for the current tenant. Metrics ignore the list filters (unchanged behavior).
     */
    private function scanTenant(PlatformPaymentFilters $filters): array
    {
        $metrics = ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'collected' => 0.0];

        $totals = PaymentRequest::query()->toBase()
            ->selectRaw('status, count(*) as requests, coalesce(sum(amount), 0) as amount')
            ->groupBy('status')
            ->get();

        foreach ($totals as $row) {
            if (array_key_exists($row->status, $metrics)) {
                $metrics[$row->status] = (int) $row->requests;
            }
            if ($row->status === 'approved') {
                $metrics['collected'] = (float) $row->amount;
            }
        }

        $listing = $this->filtered($filters);

        return [
            'metrics' => $metrics,
            'total' => (clone $listing)->count(),
            'keys' => $listing
                ->orderByDesc('submitted_at')
                ->orderBy('id')
                ->limit($filters->window())
                ->get(['id', 'submitted_at']),
        ];
    }

    private function filtered(PlatformPaymentFilters $filters): Builder
    {
        $query = PaymentRequest::query();

        if ($filters->status && $filters->status !== 'all') {
            $query->where('status', $filters->status);
        }

        if ($filters->periodMonth) {
            $query->where('period_month', $filters->periodMonth);
        }

        if ($filters->search !== '') {
            $term = '%'.strtolower($filters->search).'%';
            $query->where(function (Builder $q) use ($term) {
                $q->where('reference_code', 'like', $term)
                    ->orWhere('sender_phone', 'like', $term)
                    ->orWhereHas('student.user', function (Builder $uq) use ($term) {
                        $uq->where('name', 'like', $term)
                            ->orWhere('email', 'like', $term)
                            ->orWhere('phone', 'like', $term);
                    });
            });
        }

        return $query;
    }

    /** Newest first; ties by tenant position, then id (the same order each tenant used). */
    private function sortKeys(array $keys): array
    {
        usort($keys, fn (array $a, array $b) => [$b['submitted_at'], $a['tenant'], $a['id']]
            <=> [$a['submitted_at'], $b['tenant'], $b['id']]);

        return $keys;
    }

    /**
     * Phase 2: load the page rows (with relations) per owning tenant, keep the merged order.
     */
    private function hydratePage(array $pageKeys, EloquentCollection $tenants): Collection
    {
        $rows = [];

        foreach (collect($pageKeys)->groupBy('tenant') as $position => $tenantKeys) {
            $tenant = $tenants[$position];
            try {
                $this->runner->run($tenant, function () use ($tenant, $tenantKeys, &$rows) {
                    $models = PaymentRequest::with(self::RELATIONS)
                        ->whereIn('id', $tenantKeys->pluck('id')->all())
                        ->get();

                    foreach ($models as $model) {
                        $rows[$tenant->id.'|'.$model->id] = $this->present($model, $tenant);
                    }
                });
            } catch (Throwable) {
                continue;
            }
        }

        return collect($pageKeys)
            ->map(fn (array $key) => $rows[$tenants[$key['tenant']]->id.'|'.$key['id']] ?? null)
            ->filter()
            ->values();
    }

    private function present(PaymentRequest $item, Tenant $tenant): array
    {
        $data = $item->toArray();
        $data['tenant'] = [
            'id' => $tenant->id,
            'name' => $tenant->name,
            'slug' => $tenant->slug,
        ];
        $data['proof_url'] = $item->proof_path
            ? url('/api/v1/platform/payments/'.$tenant->id.'/'.$item->id.'/proof')
            : $item->proof_url;

        return $data;
    }
}
