<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Billing\Services\PaymentReviewScope;
use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\PaymentRequest;
use App\Models\TenantUser;

/**
 * Payment requests the caller reviews (same PAY-REV-2 scope as `GET /payment-requests`): pending and approved
 * counts and amounts. Amounts are summed as stored, like the dashboard did before (no currency conversion).
 */
class PaymentsSection implements DashboardSection
{
    public function __construct(private readonly PaymentReviewScope $reviewScope) {}

    public function key(): string
    {
        return 'payments';
    }

    public function module(): ?string
    {
        return 'billing';
    }

    public function permissions(): array
    {
        return ['payments.view'];
    }

    public function compute(TenantUser $user): array
    {
        $row = $this->reviewScope->restrict(PaymentRequest::query(), $user, 'payments.view')
            ->toBase()
            ->selectRaw(
                'coalesce(sum(case when status = ? then 1 else 0 end), 0) as pending_count,'
                .' coalesce(sum(case when status = ? then amount else 0 end), 0) as pending_amount,'
                .' coalesce(sum(case when status = ? then 1 else 0 end), 0) as approved_count,'
                .' coalesce(sum(case when status = ? then amount else 0 end), 0) as approved_amount',
                ['pending', 'pending', 'approved', 'approved']
            )
            ->first();

        return [
            'pending_count' => (int) $row->pending_count,
            'pending_amount' => round((float) $row->pending_amount, 2),
            'approved_count' => (int) $row->approved_count,
            'approved_amount' => round((float) $row->approved_amount, 2),
        ];
    }
}
