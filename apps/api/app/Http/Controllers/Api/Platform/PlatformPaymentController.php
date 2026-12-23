<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Billing\Services\PaymentReviewService;
use App\Domain\Billing\Services\PlatformPaymentListingService;
use App\Domain\Billing\Services\PlatformPaymentReportService;
use App\Domain\Billing\ValueObjects\PlatformPaymentFilters;
use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Http\Controllers\Controller;
use App\Models\PaymentRequest;
use App\Models\PlatformPaymentReview;
use App\Models\PlatformUser;
use App\Models\Tenant;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantRunner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PlatformPaymentController extends Controller
{
    public function __construct(
        private readonly TenantRunner $runner,
        private readonly PaymentReviewService $reviewService,
        private readonly PlatformPaymentListingService $listing,
        private readonly PlatformPaymentReportService $reports,
    ) {}

    /**
     * List payment requests across all tenants with filtering and metrics (OD-27, ADR-004).
     */
    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success($this->listing->list(PlatformPaymentFilters::fromQuery($request->query())));
    }

    /**
     * Show details of a specific payment request across tenant boundary.
     */
    public function show(Request $request, string $tenantId, string $paymentId): JsonResponse
    {
        $tenant = $this->resolveTenant($tenantId);

        return $this->runner->run($tenant, function () use ($tenant, $paymentId) {
            $paymentRequest = PaymentRequest::with([
                'student.user',
                'student.parents.user',
                'package.entitlements',
                'reviewLogs',
                'subscription.entitlements',
            ])->findOrFail($paymentId);

            $data = $paymentRequest->toArray();
            $data['tenant'] = [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
            ];
            $data['proof_url'] = $paymentRequest->proof_path
                ? url('/api/v1/platform/payments/'.$tenant->id.'/'.$paymentRequest->id.'/proof')
                : $paymentRequest->proof_url;

            return ApiResponse::success(['payment_request' => $data]);
        });
    }

    /**
     * View or download uploaded proof file from tenant storage.
     */
    public function proof(Request $request, string $tenantId, string $paymentId)
    {
        $tenant = $this->resolveTenant($tenantId);

        return $this->runner->run($tenant, function () use ($tenant, $paymentId) {
            $paymentRequest = PaymentRequest::findOrFail($paymentId);

            $response = app(TenantFileStorage::class)->streamResponse(
                $paymentRequest->proof_path,
                $tenant,
                legacyDisk: 'local',
            );

            if ($response === null) {
                return ApiResponse::error(
                    'PROOF_NOT_FOUND',
                    'No proof document exists for this payment request.',
                    Response::HTTP_NOT_FOUND
                );
            }

            return $response;
        });
    }

    /**
     * Approve payment request, activate subscription and entitlements (OD-27, ADR-004).
     */
    public function approve(Request $request, string $tenantId, string $paymentId): JsonResponse
    {
        $tenant = $this->resolveTenant($tenantId);
        $notes = $request->input('notes');
        $periodMonth = $request->input('period_month');

        /** @var PlatformUser|string|null $reviewer */
        $reviewer = $request->attributes->get('platform_user') ?? $request->attributes->get('platform_actor_id') ?? 'platform_admin';

        return $this->runner->run($tenant, function () use ($tenant, $paymentId, $reviewer, $notes, $periodMonth, $request) {
            $paymentRequest = PaymentRequest::with(['package.entitlements', 'student.user'])->findOrFail($paymentId);

            // OD-34 (2026-11-12): academy package payments are reviewed by the academy itself, not the platform.
            if ($paymentRequest->package_id !== null) {
                return ApiResponse::error('ACADEMY_REVIEWS_PACKAGES', 'مدفوعات باقات الأكاديمية تراجعها الأكاديمية نفسها.', Response::HTTP_FORBIDDEN);
            }

            if (! $paymentRequest->isPending()) {
                return ApiResponse::error(
                    'ALREADY_PROCESSED',
                    'This payment request has already been processed (current status: '.$paymentRequest->status.').',
                    Response::HTTP_UNPROCESSABLE_ENTITY
                );
            }

            $result = $this->reviewService->approve($paymentRequest, $reviewer, $notes, $periodMonth);

            // Record review in Control DB ledger
            $reviewerId = ($reviewer instanceof PlatformUser) ? (string) $reviewer->id : null;
            $reviewerName = ($reviewer instanceof PlatformUser) ? $reviewer->name : 'Platform Super Admin';

            PlatformPaymentReview::create([
                'tenant_id' => $tenant->id,
                'payment_request_id' => $paymentRequest->id,
                'student_id' => $paymentRequest->student_id,
                'reviewer_id' => $reviewerId,
                'reviewer_name' => $reviewerName,
                'action' => 'approved',
                'period_month' => $result['payment_request']->period_month ?? now()->format('Y-m'),
                'amount' => $result['payment_request']->amount,
                'currency' => $result['payment_request']->currency ?? 'SAR',
                'notes' => $notes,
                'reviewed_at' => now(),
            ]);

            AuditLogger::log(
                action: 'platform.payment.approved',
                entityType: 'PaymentRequest',
                entityId: $paymentRequest->id,
                payload: [
                    'tenant_id' => $tenant->id,
                    'student_id' => $paymentRequest->student_id,
                    'period_month' => $result['payment_request']->period_month,
                    'amount' => $result['payment_request']->amount,
                ],
                actorType: (string) $request->attributes->get('platform_actor_type', 'platform_admin'),
                actorId: (string) $request->attributes->get('platform_actor_id', 'platform_admin')
            );

            return ApiResponse::success([
                'payment_request' => $result['payment_request'],
                'subscription' => $result['subscription'],
                'entitlements' => $result['entitlements'],
                'message' => 'Payment approved and subscription activated for month '.$result['payment_request']->period_month.'.',
            ]);
        });
    }

    /**
     * Reject payment request with reason (OD-27, ADR-004).
     */
    public function reject(Request $request, string $tenantId, string $paymentId): JsonResponse
    {
        $validated = $request->validate([
            'reason' => 'required|string|max:1000',
        ]);

        $tenant = $this->resolveTenant($tenantId);

        /** @var PlatformUser|string|null $reviewer */
        $reviewer = $request->attributes->get('platform_user') ?? $request->attributes->get('platform_actor_id') ?? 'platform_admin';

        return $this->runner->run($tenant, function () use ($tenant, $paymentId, $reviewer, $validated, $request) {
            $paymentRequest = PaymentRequest::with('student.user')->findOrFail($paymentId);

            // OD-34 (2026-11-12): academy package payments are reviewed by the academy itself, not the platform.
            if ($paymentRequest->package_id !== null) {
                return ApiResponse::error('ACADEMY_REVIEWS_PACKAGES', 'مدفوعات باقات الأكاديمية تراجعها الأكاديمية نفسها.', Response::HTTP_FORBIDDEN);
            }

            if (! $paymentRequest->isPending()) {
                return ApiResponse::error(
                    'ALREADY_PROCESSED',
                    'This payment request has already been processed (current status: '.$paymentRequest->status.').',
                    Response::HTTP_UNPROCESSABLE_ENTITY
                );
            }

            $rejected = $this->reviewService->reject($paymentRequest, $reviewer, $validated['reason']);

            $reviewerId = ($reviewer instanceof PlatformUser) ? (string) $reviewer->id : null;
            $reviewerName = ($reviewer instanceof PlatformUser) ? $reviewer->name : 'Platform Super Admin';

            PlatformPaymentReview::create([
                'tenant_id' => $tenant->id,
                'payment_request_id' => $paymentRequest->id,
                'student_id' => $paymentRequest->student_id,
                'reviewer_id' => $reviewerId,
                'reviewer_name' => $reviewerName,
                'action' => 'rejected',
                'period_month' => $paymentRequest->period_month ?? now()->format('Y-m'),
                'amount' => $paymentRequest->amount,
                'currency' => $paymentRequest->currency ?? 'SAR',
                'notes' => $validated['reason'],
                'reviewed_at' => now(),
            ]);

            AuditLogger::log(
                action: 'platform.payment.rejected',
                entityType: 'PaymentRequest',
                entityId: $paymentRequest->id,
                payload: [
                    'tenant_id' => $tenant->id,
                    'student_id' => $paymentRequest->student_id,
                    'reason' => $validated['reason'],
                ],
                actorType: (string) $request->attributes->get('platform_actor_type', 'platform_admin'),
                actorId: (string) $request->attributes->get('platform_actor_id', 'platform_admin')
            );

            return ApiResponse::success([
                'payment_request' => $rejected,
                'message' => 'Payment request rejected.',
            ]);
        });
    }

    /**
     * Reports: monthly revenue, overdue students per tenant, paid students per teacher (P4).
     */
    public function reports(Request $request): JsonResponse
    {
        return ApiResponse::success($this->reports->reports());
    }

    private function resolveTenant(string $tenantId): Tenant
    {
        return Tenant::where('id', $tenantId)->orWhere('slug', $tenantId)->firstOrFail();
    }
}
