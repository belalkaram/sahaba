<?php

namespace App\Domain\Billing\Services;

use App\Models\PaymentRequest;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Throwable;

/**
 * Platform payment reports (P4, PERF-04): monthly approved revenue and a per-tenant summary.
 *
 * Two aggregate queries per active tenant (monthly buckets, summary); nothing is loaded row by
 * row, so the cost depends on the number of tenants, not on the number of payment requests.
 */
class PlatformPaymentReportService
{
    /** Revenue month: the billed period, else the submission month (as before). */
    private const MONTH_SQL = "coalesce(period_month, to_char(submitted_at, 'YYYY-MM'))";

    public function __construct(private readonly TenantRunner $runner) {}

    /**
     * @return array{monthly_revenue: array<string, float>, tenants: list<array>}
     */
    public function reports(): array
    {
        $monthlyRevenue = [];
        $tenantSummaries = [];

        $tenants = Tenant::query()->with('databaseConfig')->where('status', 'active')->get();

        foreach ($tenants as $tenant) {
            try {
                [$months, $summary] = $this->runner->run($tenant, fn () => [
                    $this->approvedRevenueByMonth(),
                    $this->summary(),
                ]);
            } catch (Throwable) {
                continue;
            }

            foreach ($months as $row) {
                $month = $row->month ?? now()->format('Y-m');
                $monthlyRevenue[$month] = ($monthlyRevenue[$month] ?? 0.0) + (float) $row->revenue;
            }

            $tenantSummaries[] = [
                'tenant_id' => $tenant->id,
                'tenant_name' => $tenant->name,
                'tenant_slug' => $tenant->slug,
                'paid_students_count' => (int) $summary->paid_students,
                'pending_requests_count' => (int) $summary->pending_requests,
                'total_collected' => round((float) $summary->collected, 2),
            ];
        }

        ksort($monthlyRevenue);

        return [
            'monthly_revenue' => $monthlyRevenue,
            'tenants' => $tenantSummaries,
        ];
    }

    private function approvedRevenueByMonth(): iterable
    {
        return PaymentRequest::query()->toBase()
            ->selectRaw(self::MONTH_SQL.' as month, sum(amount) as revenue')
            ->where('status', 'approved')
            ->groupByRaw(self::MONTH_SQL)
            ->get();
    }

    private function summary(): object
    {
        return PaymentRequest::query()->toBase()
            ->selectRaw(
                'count(distinct student_id) filter (where status = ?) as paid_students, '
                .'count(*) filter (where status = ?) as pending_requests, '
                .'coalesce(sum(amount) filter (where status = ?), 0) as collected',
                ['approved', 'pending', 'approved']
            )
            ->first();
    }
}
