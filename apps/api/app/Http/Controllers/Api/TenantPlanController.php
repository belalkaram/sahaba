<?php

namespace App\Http\Controllers\Api;

use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Domain\Platform\Billing\TenantPlanService;
use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\TenantPlan;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-012 §5 (SEG-6): the tenant sees what it pays the platform and uploads transfer proofs.
 * The tenant comes from the resolved context; an invoice of another tenant is a 404.
 */
class TenantPlanController extends Controller
{
    public function __construct(
        private readonly TenantContext $context,
        private readonly TenantPlanService $plans,
        private readonly TenantFileStorage $files,
    ) {}

    /** GET /tenant/plan */
    public function show(): JsonResponse
    {
        $tenantId = (string) $this->context->getTenantId();

        return ApiResponse::success([
            'plan' => TenantPlan::where('tenant_id', $tenantId)->first(),
            'invoices' => PlatformInvoice::where('tenant_id', $tenantId)->latest('due_at')->limit(24)->get(),
        ]);
    }

    /** POST /tenant/plan/invoices/{id}/proof {proof, reference?} */
    public function submitProof(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'proof' => 'required|file|mimes:jpg,jpeg,png,webp,pdf|max:5120',
            'reference' => 'nullable|string|max:100',
        ]);

        $tenantId = (string) $this->context->getTenantId();
        $invoice = PlatformInvoice::where('tenant_id', $tenantId)->findOrFail($id);
        if (! $invoice->isOpen()) {
            return ApiResponse::error('INVOICE_NOT_OPEN', 'هذه الفاتورة مسددة أو ملغاة.', Response::HTTP_CONFLICT);
        }

        /** @var TenantUser $user */
        $user = $request->user();
        $tenant = $this->context->getTenantOrFail();
        $previous = $invoice->proof_path;
        $file = $validated['proof'];
        $path = $this->files->uploadFile(
            $file,
            $tenant,
            'invoice-proofs',
            legacyDisk: 'local',
            legacyDir: 'platform-invoice-proofs/'.$tenant->id,
            legacyFilename: Str::uuid7().'.'.$file->extension(),
        );

        try {
            $updated = $this->plans->submitProof($invoice, $path, $validated['reference'] ?? null, $user->id);
        } catch (\Throwable $e) {
            $this->files->delete($path, $tenant, 'local');
            throw $e;
        }

        if ($previous && $previous !== $path) {
            $this->files->delete($previous, $tenant, 'local');
        }

        return ApiResponse::success([
            'invoice' => $updated,
        ]);
    }
}
