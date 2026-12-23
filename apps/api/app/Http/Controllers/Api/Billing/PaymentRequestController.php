<?php

namespace App\Http\Controllers\Api\Billing;

use App\Domain\Billing\Services\InstalmentService;
use App\Domain\Billing\Services\PaymentReviewScope;
use App\Domain\Billing\Services\PaymentReviewService;
use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Http\Controllers\Controller;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\PlatformPricing;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class PaymentRequestController extends Controller
{
    /**
     * List payment requests.
     */
    public function index(Request $request, PaymentReviewScope $reviewScope): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        $query = PaymentRequest::with(['student.user', 'package', 'reviewer']);

        if ($user->hasPermissionTo('payments.view')) {
            // PAY-REV-2: a teacher sees their packages' payments, an assistant those delegated to them.
            $reviewScope->restrict($query, $user);
        } elseif ($user->student) {
            $query->where('student_id', $user->student->id);
        } else {
            return ApiResponse::success(['payment_requests' => []]);
        }

        $requests = $query->orderBy('submitted_at', 'desc')->get();

        return ApiResponse::success(['payment_requests' => $requests]);
    }

    /**
     * Student submits a payment request with optional multipart proof file.
     */
    public function store(Request $request, TenantContext $tenantContext): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $user->student) {
            return ApiResponse::error(
                'NOT_A_STUDENT',
                'Only authenticated students can submit payment requests.',
                Response::HTTP_FORBIDDEN
            );
        }

        $validated = $request->validate([
            // OD-39 / PLAT-FEE-1: students no longer pay the platform a monthly fee; a payment is always for an academy package.
            'package_id' => 'required_without:instalment_id|uuid|exists:tenant.packages,id',
            // ADR-012 §7: pay part 1 of the package's instalment plan, or a later part of an existing schedule.
            'pay_in_instalments' => 'nullable|boolean',
            'instalment_id' => 'nullable|uuid',
            'period_month' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'amount' => 'nullable|numeric|min:0',
            'payment_method' => 'required|string|in:instapay,cash,bank_transfer',
            'sender_phone' => 'nullable|string|max:30',
            'reference_code' => 'nullable|string|max:100',
            'proof' => 'nullable|file|mimes:jpeg,jpg,png,pdf|max:5120',
            'proof_url' => 'nullable|string|max:500',
        ]);

        // PAY-SET-1: only methods the academy accepts; nothing is accepted until it configures them.
        if (! PaymentSettingsController::accepts($validated['payment_method'])) {
            return ApiResponse::error(
                'PAYMENT_METHOD_NOT_ACCEPTED',
                'وسيلة الدفع هذه غير مفعّلة في أكاديميتك.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        $tenant = $tenantContext->getTenant();
        $pricing = PlatformPricing::getForTenant($tenant?->id);

        $instalment = null;
        $instalmentSequence = null;
        if (! empty($validated['instalment_id'])) {
            // A later part: only the learner's own, unpaid part (another student's id is a 404).
            $instalment = Instalment::where('student_id', $user->student->id)->where('status', 'pending')
                ->findOrFail($validated['instalment_id']);
            $package = Package::findOrFail($instalment->package_id);
            $amount = (float) $instalment->amount;
            $instalmentSequence = $instalment->sequence;
        } else {
            // A student can only pay for a package the academy is offering.
            $package = Package::where('status', 'active')->findOrFail($validated['package_id']);
            // The student pays the package price; the amount is never taken from the request (owner decision
            // 2026-12-01: for the student a package is a fixed amount — instalments are set up by the teacher).
            $amount = (float) $package->price;
            if ($request->boolean('pay_in_instalments')) {
                $first = app(InstalmentService::class)->firstPartAmount($package);
                if ($first === null) {
                    return ApiResponse::error('INSTALMENTS_NOT_OFFERED', 'هذه الباقة لا تُتيح الدفع بالتقسيط.', Response::HTTP_UNPROCESSABLE_ENTITY);
                }
                $amount = (float) $first;
                $instalmentSequence = 1;
            }
        }
        $currency = $package->currency ?? $pricing->currency ?? 'SAR';
        $periodMonth = $validated['period_month'] ?? now()->format('Y-m');

        $studentId = $user->student->id;

        // Fast non-locking pre-check so duplicate submits do not upload orphan proofs to Google Drive.
        $alreadyPending = PaymentRequest::where('student_id', $studentId)
            ->where('status', 'pending')
            ->when(
                $instalment,
                fn ($q) => $q->where('instalment_id', $instalment->id),
                fn ($q) => $q->where('package_id', $package->id)->where('period_month', $periodMonth)->whereNull('instalment_id'),
            )
            ->exists();
        if ($alreadyPending) {
            return ApiResponse::error(
                'PAYMENT_ALREADY_PENDING',
                'عندك طلب دفع لنفس الباقة ونفس الشهر قيد المراجعة.',
                Response::HTTP_CONFLICT
            );
        }

        $files = app(TenantFileStorage::class);
        $tenantModel = $tenantContext->getTenantOrFail();
        $proofPath = null;
        if ($request->hasFile('proof')) {
            $proofPath = $files->uploadFile(
                $request->file('proof'),
                $tenantModel,
                'proofs',
                legacyDisk: 'local',
                legacyDir: 'tenants/'.$tenantModel->slug.'/proofs',
            );
        }

        // One open request per student, package and month: re-checked under a lock on the student row so two
        // concurrent submits cannot both pass. The Drive upload happened outside this DB transaction.
        try {
            $paymentRequest = DB::connection('tenant')->transaction(function () use ($validated, $package, $amount, $currency, $periodMonth, $studentId, $instalment, $instalmentSequence, $proofPath) {
                Student::whereKey($studentId)->lockForUpdate()->first();

                // One open request per instalment part, otherwise per package and month.
                $pending = PaymentRequest::where('student_id', $studentId)
                    ->where('status', 'pending')
                    ->when(
                        $instalment,
                        fn ($q) => $q->where('instalment_id', $instalment->id),
                        fn ($q) => $q->where('package_id', $package->id)->where('period_month', $periodMonth)->whereNull('instalment_id'),
                    )
                    ->exists();
                if ($pending) {
                    return null;
                }

                return PaymentRequest::create([
                    'student_id' => $studentId,
                    'package_id' => $package->id,
                    'period_month' => $periodMonth,
                    'amount' => $amount,
                    'currency' => $currency,
                    'payment_method' => $validated['payment_method'],
                    'sender_phone' => $validated['sender_phone'] ?? null,
                    'reference_code' => $validated['reference_code'] ?? null,
                    'proof_url' => $validated['proof_url'] ?? null,
                    'proof_path' => $proofPath,
                    'status' => 'pending',
                    'submitted_at' => now(),
                    'instalment_id' => $instalment?->id,
                    'instalment_sequence' => $instalmentSequence,
                ]);
            });
        } catch (\Throwable $e) {
            if ($proofPath !== null) {
                $files->delete($proofPath, $tenantModel, 'local');
            }
            throw $e;
        }

        if ($paymentRequest === null) {
            if ($proofPath !== null) {
                $files->delete($proofPath, $tenantModel, 'local');
            }

            return ApiResponse::error(
                'PAYMENT_ALREADY_PENDING',
                'عندك طلب دفع لنفس الباقة ونفس الشهر قيد المراجعة.',
                Response::HTTP_CONFLICT
            );
        }

        $notifier = app(NotificationService::class);
        $notifier->send(
            NotificationCatalog::PAYMENT_SUBMITTED,
            $notifier->usersWithPermission('payments.approve'),
            ['student' => $user->name, 'package' => $package?->name ?? 'اشتراك شهر '.$periodMonth],
            '/teacher/payments'
        );
        $notifier->send(
            NotificationCatalog::PAYMENT_RECEIVED,
            [$user],
            ['package' => $package?->name ?? 'اشتراك شهر '.$periodMonth],
            '/student/payments'
        );

        return ApiResponse::success([
            'payment_request' => $paymentRequest->load(['student.user', 'package']),
        ], Response::HTTP_CREATED);
    }

    /**
     * Show payment request details.
     */
    public function show(Request $request, string $id, PaymentReviewScope $reviewScope): JsonResponse
    {
        $paymentRequest = PaymentRequest::with([
            'student.user',
            'package.entitlements',
            'reviewer',
            'reviewLogs.reviewer',
            'subscription.entitlements',
        ])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        $isOwner = $user->student
            && $user->student->id === $paymentRequest->student_id;

        $isStaffReviewer = ($user->staff || $user->type === 'staff')
            && ($reviewScope->canReview($user, $paymentRequest, 'payments.view')
                || $reviewScope->canReview($user, $paymentRequest, 'payments.approve'));

        // A parent (`linked`) sees their own children's payments.
        $isLinkedParent = $user->parentProfile !== null
            && $user->permissionScope('payments.view') === 'linked'
            && $reviewScope->canReview($user, $paymentRequest, 'payments.view');

        if (! $isOwner && ! $isStaffReviewer && ! $isLinkedParent) {
            return ApiResponse::error(
                'FORBIDDEN',
                'You do not have permission to view this payment request.',
                Response::HTTP_FORBIDDEN
            );
        }

        return ApiResponse::success(['payment_request' => $paymentRequest]);
    }

    /**
     * View or download the uploaded proof file for a payment request.
     */
    public function proof(Request $request, string $id, PaymentReviewScope $reviewScope)
    {
        $paymentRequest = PaymentRequest::findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        $isOwner = $user->student
            && $user->student->id === $paymentRequest->student_id;

        $isStaffReviewer = ($user->staff || $user->type === 'staff')
            && ($reviewScope->canReview($user, $paymentRequest, 'payments.view')
                || $reviewScope->canReview($user, $paymentRequest, 'payments.approve'));

        // A parent (`linked`) sees their own children's payments.
        $isLinkedParent = $user->parentProfile !== null
            && $user->permissionScope('payments.view') === 'linked'
            && $reviewScope->canReview($user, $paymentRequest, 'payments.view');

        if (! $isOwner && ! $isStaffReviewer && ! $isLinkedParent) {
            return ApiResponse::error(
                'FORBIDDEN',
                'You do not have permission to view this payment proof.',
                Response::HTTP_FORBIDDEN
            );
        }

        $response = app(TenantFileStorage::class)->streamResponse(
            $paymentRequest->proof_path,
            app(TenantContext::class)->getTenant(),
            legacyDisk: 'local',
        );

        if ($response === null) {
            return ApiResponse::error(
                'PROOF_NOT_FOUND',
                'No payment proof file was uploaded for this request.',
                Response::HTTP_NOT_FOUND
            );
        }

        return $response;
    }

    /**
     * Approve payment request.
     */
    public function approve(Request $request, string $id, PaymentReviewService $reviewService, PaymentReviewScope $reviewScope): JsonResponse
    {
        $paymentRequest = PaymentRequest::with('package.entitlements')->findOrFail($id);

        if (! $reviewScope->canReview($request->user(), $paymentRequest, 'payments.approve')) {
            return ApiResponse::error('FORBIDDEN', 'This payment is not for one of your packages.', Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validate([
            'notes' => 'nullable|string|max:1000',
        ]);

        try {
            $result = $reviewService->approve($paymentRequest, $request->user(), $validated['notes'] ?? null);

            return ApiResponse::success([
                'payment_request' => $result['payment_request'],
                'subscription' => $result['subscription'],
                'entitlements' => $result['entitlements'],
                'enrollments' => $result['enrollments'] ?? [],
                'message' => 'Payment approved, subscription activated, and entitlements granted successfully.',
            ]);
        } catch (\DomainException $e) {
            return ApiResponse::error(
                'ALREADY_PROCESSED',
                $e->getMessage(),
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }
    }

    /**
     * Reject payment request.
     */
    public function reject(Request $request, string $id, PaymentReviewService $reviewService, PaymentReviewScope $reviewScope): JsonResponse
    {
        $paymentRequest = PaymentRequest::with('package.entitlements')->findOrFail($id);

        if (! $reviewScope->canReview($request->user(), $paymentRequest, 'payments.reject')) {
            return ApiResponse::error('FORBIDDEN', 'This payment is not for one of your packages.', Response::HTTP_FORBIDDEN);
        }

        $validated = $request->validate([
            'reason' => 'required|string|max:1000',
        ]);

        try {
            $rejected = $reviewService->reject($paymentRequest, $request->user(), $validated['reason']);

            return ApiResponse::success([
                'payment_request' => $rejected,
                'message' => 'Payment request rejected.',
            ]);
        } catch (\DomainException $e) {
            return ApiResponse::error(
                'ALREADY_PROCESSED',
                $e->getMessage(),
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }
    }

    /**
     * Get active pricing & payment transfer details for this tenant (OD-27).
     */
    public function pricing(TenantContext $tenantContext): JsonResponse
    {
        $tenant = $tenantContext->getTenant();
        $pricing = PlatformPricing::getForTenant($tenant?->id);

        return ApiResponse::success([
            'currency' => $pricing->currency,
            'receiving_account_type' => $pricing->receiving_account_type,
            'bank_name' => $pricing->bank_name,
            'account_holder_name' => $pricing->account_holder_name,
            'iban' => $pricing->iban,
            'transfer_instructions' => $pricing->transfer_instructions,
        ]);
    }
}
