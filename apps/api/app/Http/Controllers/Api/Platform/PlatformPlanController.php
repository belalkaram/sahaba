<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Domain\Platform\Billing\TenantPlanService;
use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\Tenant;
use App\Models\TenantPlan;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-012 §5 (SEG-6): the super admin sets what each tenant pays (monthly or one-time/lifetime) and reviews invoices.
 */
class PlatformPlanController extends Controller
{
    public function __construct(private readonly TenantPlanService $plans) {}

    /** GET /platform/plans — every tenant with its plan (null = not billed) and open invoices. */
    public function index(Request $request): JsonResponse
    {
        $query = Tenant::query()->orderBy('name');
        if ($request->filled('search')) {
            $term = '%'.$request->input('search').'%';
            $query->where(fn ($q) => $q->where('name', 'like', $term)->orWhere('slug', 'like', $term));
        }
        if ($request->filled('type')) {
            $query->where('type', $request->input('type'));
        }
        $page = $query->paginate(min(50, max(1, (int) $request->input('per_page', 20))));
        $ids = collect($page->items())->pluck('id');
        $plans = TenantPlan::whereIn('tenant_id', $ids)->get()->keyBy('tenant_id');
        $open = PlatformInvoice::whereIn('tenant_id', $ids)->whereIn('status', ['pending', 'submitted'])
            ->selectRaw('tenant_id, count(*) as c')->groupBy('tenant_id')->pluck('c', 'tenant_id');

        $rows = collect($page->items())->map(fn (Tenant $t) => [
            'id' => $t->id,
            'name' => $t->name,
            'slug' => $t->slug,
            'type' => $t->type,
            'status' => $t->status,
            'seat_quota' => $t->seat_quota,
            'plan' => $plans->get($t->id),
            'open_invoices' => (int) ($open[$t->id] ?? 0),
        ]);

        return ApiResponse::success(
            ['tenants' => $rows->all()],
            Response::HTTP_OK,
            ['pagination' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'last_page' => $page->lastPage()]],
        );
    }

    /** PUT /platform/tenants/{id}/plan */
    public function setPlan(Request $request, string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);
        $validated = $request->validate([
            'billing_cycle' => ['required', Rule::in([TenantPlan::MONTHLY, TenantPlan::LIFETIME])],
            'amount' => 'required|numeric|min:0|max:10000000',
            'currency' => 'nullable|string|size:3',
            'grace_days' => 'nullable|integer|min:0|max:90',
            'starts_at' => 'nullable|date',
            'notes' => 'nullable|string|max:1000',
        ]);

        $plan = $this->plans->setPlan($tenant, $validated, $this->actor($request));

        return ApiResponse::success(['plan' => $plan, 'invoices' => $this->invoicesOf($tenant->id)]);
    }

    /** GET /platform/invoices?status=&tenant_id= */
    public function invoices(Request $request): JsonResponse
    {
        $request->validate([
            'status' => ['nullable', Rule::in(['pending', 'submitted', 'paid', 'void'])],
            'tenant_id' => 'nullable|uuid',
        ]);
        $query = PlatformInvoice::with('tenant:id,name,slug,type')->latest('due_at');
        foreach (['status', 'tenant_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->input($filter));
            }
        }
        $page = $query->paginate(min(50, max(1, (int) $request->input('per_page', 20))));

        return ApiResponse::success(
            ['invoices' => $page->items()],
            Response::HTTP_OK,
            ['pagination' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'last_page' => $page->lastPage()]],
        );
    }

    /** GET /platform/invoices/{id}/proof */
    public function proof(string $id)
    {
        $invoice = PlatformInvoice::findOrFail($id);
        $tenant = Tenant::find($invoice->tenant_id);
        $response = app(TenantFileStorage::class)->streamResponse(
            $invoice->proof_path,
            $tenant,
            legacyDisk: 'local',
        );

        if ($response === null) {
            return ApiResponse::error('PROOF_NOT_FOUND', 'No proof document for this invoice.', Response::HTTP_NOT_FOUND);
        }

        return $response;
    }

    /** POST /platform/invoices/{id}/mark-paid {note?} */
    public function markPaid(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate(['note' => 'nullable|string|max:1000']);

        return $this->decide($request, $id, true, $validated['note'] ?? null);
    }

    /** POST /platform/invoices/{id}/return {reason} — proof not accepted; back to pending. */
    public function returnInvoice(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate(['reason' => 'required|string|max:1000']);

        return $this->decide($request, $id, false, $validated['reason']);
    }

    private function decide(Request $request, string $id, bool $paid, ?string $note): JsonResponse
    {
        $invoice = PlatformInvoice::findOrFail($id);
        try {
            $invoice = $this->plans->review($invoice, $paid, $note, $this->actor($request));
        } catch (\DomainException $e) {
            return ApiResponse::error($e->getMessage(), 'This invoice has already been decided.', Response::HTTP_CONFLICT);
        }

        return ApiResponse::success([
            'invoice' => $invoice,
            'plan' => TenantPlan::where('tenant_id', $invoice->tenant_id)->first(),
        ]);
    }

    private function invoicesOf(string $tenantId)
    {
        return PlatformInvoice::where('tenant_id', $tenantId)->latest('due_at')->limit(24)->get();
    }

    private function actor(Request $request): string
    {
        return (string) ($request->attributes->get('platform_actor_id') ?? 'platform_admin');
    }
}
