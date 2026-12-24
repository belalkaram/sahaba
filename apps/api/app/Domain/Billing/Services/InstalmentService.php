<?php

namespace App\Domain\Billing\Services;

use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Models\Entitlement;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\PackageInstalmentPlan;
use App\Models\PaymentRequest;
use App\Models\Subscription;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * ADR-012 §7 / AUD-10 (SEG-7). Payment ≠ entitlement still holds: this service only switches the entitlements of an
 * instalment subscription on/off by the schedule; it never creates or deletes payments.
 *
 * - First part: the learner pays part 1; approval creates the subscription (PaymentReviewService) and the schedule.
 * - Later parts: a payment request carries `instalment_id`; approval marks the part paid and restores access.
 * - Enforcement (daily): a pending part past due date + grace ⇒ subscription `suspended`, its entitlements inactive.
 * - `billing` module off: nobody can pay, so nothing is suspended (DAC-1). Schedules and past suspensions stay as they are.
 */
class InstalmentService
{
    public function __construct(private readonly TenantContext $context) {}

    public function activePlan(Package $package): ?PackageInstalmentPlan
    {
        return PackageInstalmentPlan::where('package_id', $package->id)->where('is_active', true)->first();
    }

    /** Amount of part 1 for a package with an active plan. */
    public function firstPartAmount(Package $package): ?string
    {
        $plan = $this->activePlan($package);

        return $plan ? $plan->amountsFor($package->price)[0] : null;
    }

    /** Called inside the approval transaction of part 1. */
    public function createSchedule(PaymentRequest $first, Subscription $subscription): void
    {
        $package = $first->package()->firstOrFail();
        $plan = $this->activePlan($package);
        if (! $plan) {
            throw new \DomainException('INSTALMENTS_NOT_OFFERED');
        }

        $amounts = $plan->amountsFor($package->price);
        $start = CarbonImmutable::today();
        foreach ($amounts as $index => $amount) {
            $sequence = $index + 1;
            $part = Instalment::create([
                'student_id' => $first->student_id,
                'package_id' => $package->id,
                'subscription_id' => $subscription->id,
                'sequence' => $sequence,
                'total' => count($amounts),
                'amount' => $amount,
                'currency' => $first->currency,
                'due_at' => $start->addMonthsNoOverflow($index)->toDateString(),
                'grace_days' => $plan->grace_days,
                'status' => $sequence === 1 ? 'paid' : 'pending',
                'paid_at' => $sequence === 1 ? now() : null,
            ]);
            if ($sequence === 1) {
                $first->update(['instalment_id' => $part->id]);
            }
        }
    }

    /** Called inside the approval transaction of a later part. */
    public function markPaid(PaymentRequest $payment): Instalment
    {
        $part = Instalment::whereKey($payment->instalment_id)->lockForUpdate()->firstOrFail();
        if ($part->status !== 'paid') {
            $part->update(['status' => 'paid', 'paid_at' => now()]);
        }
        $this->refreshAccess($part->subscription()->firstOrFail());

        return $part;
    }

    /**
     * Suspend when any part is overdue past grace; restore when none is. Only a subscription suspended by this
     * rule is restored, so an access revoked by staff is never revived.
     */
    public function refreshAccess(Subscription $subscription, ?CarbonImmutable $today = null): string
    {
        $overdue = Instalment::where('subscription_id', $subscription->id)->where('status', 'pending')->get()
            ->contains(fn (Instalment $i) => $i->isOverdue($today));

        if ($overdue && $subscription->status === 'active') {
            if ($this->billingIsOff()) {
                return 'unchanged';
            }
            $subscription->update(['status' => 'suspended']);
            // Only entitlements that are on now are switched off and marked, so a hand revocation stays revoked.
            Entitlement::where('subscription_id', $subscription->id)->where('is_active', true)
                ->update(['is_active' => false, 'suspended_at' => now()]);
            AuditLogger::log(action: 'instalment.access_suspended', entityType: 'Subscription', entityId: $subscription->id, actorType: 'system');

            return 'suspended';
        }

        if (! $overdue && $subscription->status === 'suspended') {
            $subscription->update(['status' => 'active']);
            Entitlement::where('subscription_id', $subscription->id)->whereNotNull('suspended_at')
                ->update(['is_active' => true, 'suspended_at' => null]);
            AuditLogger::log(action: 'instalment.access_restored', entityType: 'Subscription', entityId: $subscription->id, actorType: 'system');

            return 'restored';
        }

        return 'unchanged';
    }

    /** Daily job for the current tenant. @return array{suspended: int} */
    public function enforce(?CarbonImmutable $today = null): array
    {
        if ($this->billingIsOff()) {
            return ['suspended' => 0];
        }

        $today ??= CarbonImmutable::today();
        $suspended = 0;

        $subscriptionIds = Instalment::where('status', 'pending')
            ->whereDate('due_at', '<', $today->toDateString())
            ->distinct()->pluck('subscription_id');

        foreach (Subscription::whereIn('id', $subscriptionIds)->where('status', 'active')->get() as $subscription) {
            $result = DB::connection('tenant')->transaction(fn () => $this->refreshAccess($subscription, $today));
            if ($result === 'suspended') {
                $suspended++;
                $this->notifySuspended($subscription, $today);
            }
        }

        return ['suspended' => $suspended];
    }

    private function billingIsOff(): bool
    {
        return $this->context->getTenant()?->hasFeature('billing') === false;
    }

    private function notifySuspended(Subscription $subscription, CarbonImmutable $today): void
    {
        $part = Instalment::where('subscription_id', $subscription->id)->where('status', 'pending')
            ->orderBy('sequence')->get()->first(fn (Instalment $i) => $i->isOverdue($today));
        $subscription->loadMissing('student.user', 'package');
        if (! $part || ! $subscription->student) {
            return;
        }

        $notifier = app(NotificationService::class);
        $params = [
            'sequence' => $part->sequence,
            'package' => $subscription->package?->name ?? '',
            'date' => $part->due_at->toDateString(),
            'student' => $subscription->student->user?->name ?? '',
        ];
        // OD-33: the parent too where one exists (creator learners have none).
        $notifier->sendToStudent(NotificationCatalog::INSTALMENT_OVERDUE, $subscription->student, $params, '/student/payments');
        $notifier->send(NotificationCatalog::INSTALMENT_OVERDUE_STAFF, $notifier->usersWithPermission('payments.approve'), $params);
    }
}
