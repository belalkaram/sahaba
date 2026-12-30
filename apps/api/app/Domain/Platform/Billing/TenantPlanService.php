<?php

namespace App\Domain\Platform\Billing;

use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Models\TenantPlan;
use App\Support\Audit\AuditLogger;
use App\Support\Dialect;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * ADR-012 §5 (SEG-6): platform plan per tenant, invoices, and the past-due rule.
 *
 * - monthly: an invoice per month, due on the period start; `next_due_at` moves one month at a time.
 * - lifetime: one invoice, due on the start date.
 * - A tenant is `past_due` while any open invoice is older than due date + grace days. While past due it cannot add
 *   learners or content; learners who already paid keep their access (they are not the platform's customer).
 */
class TenantPlanService
{
    /** Create or replace the plan (super admin). Opens the first invoice when the amount is above zero. */
    public function setPlan(Tenant $tenant, array $data, string $actorId): TenantPlan
    {
        return DB::transaction(function () use ($tenant, $data, $actorId) {
            $start = CarbonImmutable::parse($data['starts_at'] ?? now()->toDateString())->startOfDay();
            $before = TenantPlan::where('tenant_id', $tenant->id)->lockForUpdate()->first();

            $plan = TenantPlan::updateOrCreate(['tenant_id' => $tenant->id], [
                'billing_cycle' => $data['billing_cycle'],
                'amount' => $data['amount'],
                'currency' => strtoupper($data['currency'] ?? Dialect::currency()),
                'grace_days' => (int) ($data['grace_days'] ?? 7),
                'starts_at' => $start->toDateString(),
                'next_due_at' => $data['billing_cycle'] === TenantPlan::MONTHLY ? $start->toDateString() : null,
                'status' => 'active',
                'notes' => $data['notes'] ?? null,
                'updated_by' => $actorId,
            ]);

            // A new plan replaces what was still open under the old terms.
            PlatformInvoice::where('tenant_id', $tenant->id)->whereIn('status', ['pending', 'submitted'])
                ->update(['status' => 'void', 'decision_note' => 'plan changed']);

            if ((float) $plan->amount > 0) {
                $this->issueDueInvoices($plan);
            }
            $this->refreshStatus($plan);

            AuditLogger::log(
                action: 'platform.plan.set',
                tenantId: $tenant->id,
                entityType: 'TenantPlan',
                entityId: $plan->id,
                payload: [
                    'before' => $before?->only(['billing_cycle', 'amount', 'currency', 'grace_days']),
                    'after' => $plan->only(['billing_cycle', 'amount', 'currency', 'grace_days', 'starts_at']),
                ],
                actorType: 'platform_user',
                actorId: $actorId,
            );

            return $plan->fresh();
        });
    }

    /** Issue every invoice due up to $today (monthly: one per month; lifetime: once). Idempotent. */
    public function issueDueInvoices(TenantPlan $plan, ?CarbonImmutable $today = null): int
    {
        $today ??= CarbonImmutable::today();
        if ($plan->status === 'cancelled' || (float) $plan->amount <= 0) {
            return 0;
        }

        $issued = 0;
        if ($plan->billing_cycle === TenantPlan::LIFETIME) {
            $start = CarbonImmutable::parse($plan->starts_at);
            $issued += $this->issue($plan, $start, null) ? 1 : 0;

            return $issued;
        }

        $due = CarbonImmutable::parse($plan->next_due_at ?? $plan->starts_at);
        while ($due->lessThanOrEqualTo($today)) {
            $issued += $this->issue($plan, $due, $due->addMonthNoOverflow()->subDay()) ? 1 : 0;
            $due = $due->addMonthNoOverflow();
        }
        $plan->update(['next_due_at' => $due->toDateString()]);

        return $issued;
    }

    private function issue(TenantPlan $plan, CarbonImmutable $periodStart, ?CarbonImmutable $periodEnd): bool
    {
        $exists = PlatformInvoice::where('tenant_id', $plan->tenant_id)
            ->whereDate('period_start', $periodStart->toDateString())
            ->where('status', '!=', 'void')
            ->exists();
        if ($exists) {
            return false;
        }

        // A voided invoice for the same period keeps the unique key; reuse it instead of failing.
        PlatformInvoice::updateOrCreate(
            ['tenant_id' => $plan->tenant_id, 'period_start' => $periodStart->toDateString()],
            [
                'billing_cycle' => $plan->billing_cycle,
                'period_end' => $periodEnd?->toDateString(),
                'amount' => $plan->amount,
                'currency' => $plan->currency,
                'due_at' => $periodStart->toDateString(),
                'status' => 'pending',
                'proof_path' => null,
                'reference' => null,
                'submitted_at' => null,
                'reviewed_by' => null,
                'reviewed_at' => null,
                'decision_note' => null,
            ],
        );

        return true;
    }

    /** past_due when an open invoice is past due date + grace; active otherwise (cancelled stays cancelled). */
    public function refreshStatus(TenantPlan $plan, ?CarbonImmutable $today = null): TenantPlan
    {
        if ($plan->status === 'cancelled') {
            return $plan;
        }
        $today ??= CarbonImmutable::today();
        $limit = $today->subDays($plan->grace_days)->toDateString();

        $overdue = PlatformInvoice::where('tenant_id', $plan->tenant_id)
            ->whereIn('status', ['pending', 'submitted'])
            ->whereDate('due_at', '<', $limit)
            ->exists();

        $status = $overdue ? 'past_due' : 'active';
        if ($plan->status !== $status) {
            $plan->update(['status' => $status]);
            AuditLogger::log(action: 'platform.plan.status', tenantId: $plan->tenant_id, entityType: 'TenantPlan', entityId: $plan->id, payload: ['status' => $status], actorType: 'system');
        }

        return $plan;
    }

    /** Daily job: issue due invoices and refresh every plan's status. */
    public function runDaily(?CarbonImmutable $today = null): array
    {
        $issued = 0;
        $pastDue = 0;
        TenantPlan::where('status', '!=', 'cancelled')->each(function (TenantPlan $plan) use ($today, &$issued, &$pastDue) {
            $issued += $this->issueDueInvoices($plan, $today);
            if ($this->refreshStatus($plan->fresh(), $today)->status === 'past_due') {
                $pastDue++;
            }
        });

        return ['issued' => $issued, 'past_due' => $pastDue];
    }

    /** Tenant uploads a transfer proof. */
    public function submitProof(PlatformInvoice $invoice, string $proofPath, ?string $reference, string $actorId): PlatformInvoice
    {
        if (! $invoice->isOpen()) {
            throw new \DomainException('INVOICE_NOT_OPEN');
        }
        $invoice->update(['status' => 'submitted', 'proof_path' => $proofPath, 'reference' => $reference, 'submitted_at' => now()]);
        AuditLogger::log(action: 'tenant.platform_invoice.submitted', tenantId: $invoice->tenant_id, entityType: 'PlatformInvoice', entityId: $invoice->id, actorType: 'staff', actorId: $actorId);

        return $invoice;
    }

    /** Super admin: paid (idempotent) or sent back to pending with a reason. */
    public function review(PlatformInvoice $invoice, bool $paid, ?string $note, string $actorId): PlatformInvoice
    {
        return DB::transaction(function () use ($invoice, $paid, $note, $actorId) {
            $locked = PlatformInvoice::lockForUpdate()->findOrFail($invoice->id);
            if ($locked->status === 'paid' || $locked->status === 'void') {
                throw new \DomainException('INVOICE_ALREADY_DECIDED');
            }
            $locked->update([
                'status' => $paid ? 'paid' : 'pending',
                'reviewed_by' => $actorId,
                'reviewed_at' => now(),
                'decision_note' => $note,
            ]);
            AuditLogger::log(action: $paid ? 'platform.invoice.paid' : 'platform.invoice.returned', tenantId: $locked->tenant_id, entityType: 'PlatformInvoice', entityId: $locked->id, payload: ['note' => $note], actorType: 'platform_user', actorId: $actorId);

            if ($plan = TenantPlan::where('tenant_id', $locked->tenant_id)->first()) {
                $this->refreshStatus($plan);
            }

            return $locked;
        });
    }

    /** Fail closed for growth while past due; a tenant without a plan is not billed. */
    public function assertCanGrow(string $tenantId): void
    {
        if (TenantPlan::where('tenant_id', $tenantId)->where('status', 'past_due')->exists()) {
            throw new PlanPastDueException;
        }
    }
}
