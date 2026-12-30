<?php

namespace App\Domain\Billing\Services;

use App\Models\Instalment;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\Student;
use App\Models\Subscription;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Support\Dialect;
use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Cash taken at the centre's desk. It only creates the payment request the student would have sent; subscription,
 * entitlements and instalments stay the job of PaymentReviewService::approve().
 *
 * The request is committed before it is approved, under the caller's idempotency key: a retry after a failure finds it
 * and finishes it, and a second press returns the same payment.
 */
class CashPaymentService
{
    public function __construct(
        private readonly PaymentReviewService $reviews,
        private readonly InstalmentService $instalments,
    ) {}

    /**
     * @param  array{package_id?: ?string, instalment_id?: ?string, pay_in_instalments?: bool, period_month?: ?string, reference_code?: ?string, notes?: ?string}  $data
     * @return array{payment_request: PaymentRequest, created: bool}
     *
     * @throws DomainException with a stable code as its message
     */
    public function record(Student $student, array $data, string $idempotencyKey, TenantUser $actor): array
    {
        [$payment, $created] = $this->open($student, $data, $idempotencyKey);
        if (! $payment->isPending()) {
            return ['payment_request' => $payment, 'created' => false];
        }

        try {
            $this->reviews->approve($payment, $actor, $data['notes'] ?? 'دفع نقدي في السنتر', $payment->period_month);
        } catch (DomainException $e) {
            if ($payment->refresh()->status !== 'approved') {
                throw $e;
            }

            return ['payment_request' => $payment, 'created' => false]; // the same press, twice at once
        }
        AuditLogger::log(action: 'payment.cash_recorded', entityType: 'PaymentRequest', entityId: $payment->id, payload: [
            'student_id' => $student->id,
            'package_id' => $payment->package_id,
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'instalment_sequence' => $payment->instalment_sequence,
        ]);

        return ['payment_request' => $payment->refresh(), 'created' => $created];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{0: PaymentRequest, 1: bool}
     */
    private function open(Student $student, array $data, string $key): array
    {
        return DB::connection('tenant')->transaction(function () use ($student, $data, $key) {
            Student::whereKey($student->id)->lockForUpdate()->first();

            $existing = PaymentRequest::where('idempotency_key', $key)->first();
            if ($existing) {
                $same = $existing->student_id === $student->id
                    && (empty($data['instalment_id']) ? $existing->package_id === ($data['package_id'] ?? null) : $existing->instalment_id === $data['instalment_id']);

                return $same ? [$existing, false] : throw new DomainException('IDEMPOTENCY_KEY_REUSED');
            }

            $payment = [
                'student_id' => $student->id,
                'payment_method' => 'cash',
                'reference_code' => $data['reference_code'] ?? null,
                'status' => 'pending',
                'submitted_at' => now(),
                'idempotency_key' => $key,
                'period_month' => $data['period_month'] ?? now(config('attendance.timezone'))->format('Y-m'),
            ];
            $payment += empty($data['instalment_id'])
                ? $this->forPackage($student, (string) $data['package_id'], (bool) ($data['pay_in_instalments'] ?? false), $payment['period_month'])
                : $this->forInstalment($student, $data['instalment_id']);

            return [PaymentRequest::create($payment), true];
        });
    }

    /** @return array<string, mixed> */
    private function forInstalment(Student $student, string $instalmentId): array
    {
        $part = Instalment::where('student_id', $student->id)->where('status', 'pending')->findOrFail($instalmentId);
        if (PaymentRequest::where('instalment_id', $part->id)->where('status', 'pending')->exists()) {
            throw new DomainException('PAYMENT_ALREADY_PENDING');
        }
        $package = Package::findOrFail($part->package_id);

        return ['package_id' => $package->id, 'amount' => $part->amount, 'currency' => $package->currency ?? Dialect::currency(), 'instalment_id' => $part->id, 'instalment_sequence' => $part->sequence];
    }

    /** The price is the package's; it is never taken from the request. @return array<string, mixed> */
    private function forPackage(Student $student, string $packageId, bool $inInstalments, string $month): array
    {
        $package = Package::where('status', 'active')->findOrFail($packageId);
        $paid = PaymentRequest::where('student_id', $student->id)->where('package_id', $package->id)->whereNull('instalment_id');

        if ((clone $paid)->where('status', 'pending')->where('period_month', $month)->exists()) {
            throw new DomainException('PAYMENT_ALREADY_PENDING');
        }
        // A custom-length package renews from the end of the running one; the others would only be charged twice.
        $sameAgain = (clone $paid)->where('status', 'approved')
            ->when($package->billing_cycle !== 'one_time', fn ($q) => $q->where('period_month', $month));
        if ($package->billing_cycle !== Package::CYCLE_CUSTOM && $sameAgain->exists()) {
            throw new DomainException('PAYMENT_ALREADY_MADE');
        }

        $runsOn = in_array($package->billing_cycle, ['yearly', 'term'], true)
            && Subscription::where('student_id', $student->id)->where('package_id', $package->id)->where('status', 'active')->where('ends_at', '>', now())->exists();
        if ($runsOn) {
            throw new DomainException('PAYMENT_ALREADY_MADE');
        }

        $amount = $inInstalments ? $this->instalments->firstPartAmount($package) : $package->price;
        if ($amount === null) {
            throw new DomainException('INSTALMENTS_NOT_OFFERED');
        }

        return ['package_id' => $package->id, 'amount' => $amount, 'currency' => $package->currency ?? Dialect::currency(), 'instalment_sequence' => $inInstalments ? 1 : null];
    }
}
