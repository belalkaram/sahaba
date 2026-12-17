<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Identity\Services\ApplicationNotifier;
use App\Http\Controllers\Controller;
use App\Models\OrganizationApplication;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantProvisioningService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * F6 / G-6 (OD-26): the platform super admin reviews organization sign-ups. Approving one creates
 * the tenant with the owner account the applicant asked for; rejecting it keeps the record. Audited.
 */
class OrganizationApplicationController extends Controller
{
    public function __construct(private readonly TenantProvisioningService $provisioning, private readonly ApplicationNotifier $notifier) {}

    /** GET /platform/organization-applications?status=&kind= */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'status' => ['nullable', Rule::in(['pending', 'approved', 'rejected'])],
            'kind' => ['nullable', Rule::in(['organization', 'content_creator', 'center', 'academy', 'school', 'institute'])],
        ]);

        $query = OrganizationApplication::with('tenant:id,name,slug,status')->latest();
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('kind')) {
            $kind = $request->input('kind');
            if ($kind === 'organization') {
                $query->where('organization_kind', '!=', 'content_creator');
            } else {
                $query->where('organization_kind', $kind);
            }
        }
        $page = $query->paginate(min(50, max(1, (int) $request->input('per_page', 20))));

        return ApiResponse::success(
            [
                'applications' => $page->items(),
                'pending_count' => OrganizationApplication::where('status', 'pending')->count(),
            ],
            Response::HTTP_OK,
            ['pagination' => ['page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'last_page' => $page->lastPage()]],
        );
    }

    /** POST /platform/organization-applications/{id}/approve {note?} */
    public function approve(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate(['note' => 'nullable|string|max:1000']);
        $application = OrganizationApplication::findOrFail($id);
        if (! $application->isPending()) {
            return ApiResponse::error('ALREADY_PROCESSED', 'This application has already been reviewed.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        [$actorId, $actorName] = $this->actor($request);

        $isCreator = $application->organization_kind === 'content_creator';

        // Only raise a finite limit: under CLI (0 = unlimited) this would cap the whole process.
        $timeLimit = (int) ini_get('max_execution_time');
        if ($timeLimit > 0 && $timeLimit < 300) {
            @set_time_limit(300);
        }
        ignore_user_abort(true);
        try {
            $tenant = $this->provisioning->provision([
                'name' => $application->name,
                'slug' => $application->slug,
                'type' => $isCreator ? 'content_creator' : 'organization',
                'organization_kind' => $isCreator ? null : $application->organization_kind,
                'services' => $isCreator ? ['online'] : ($application->services ?: ['online', 'offline']),
                'city' => $application->city,
                'contact_phone' => $application->admin_phone,
                'auth_mode' => 'password',
                'onboarding_source' => 'landing',
                'owner' => [
                    'name' => $application->admin_name,
                    'email' => $application->admin_email,
                    'phone' => $application->admin_phone,
                    // Already a hash; the `hashed` cast on the user model keeps it as is.
                    'password' => $application->password_hash,
                ],
            ], actorType: 'platform_admin', actorId: $actorId);
        } catch (ValidationException $e) {
            throw $e; // e.g. the slug was taken meanwhile
        } catch (Throwable $e) {
            Log::error('Organization application approval failed', ['application_id' => $application->id, 'exception' => $e::class, 'message' => $e->getMessage()]);

            return ApiResponse::error('PROVISIONING_FAILED', 'تعذر إنشاء المؤسسة. حاول مرة ثانية.', Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        $application->update([
            'status' => 'approved',
            'tenant_id' => $tenant->id,
            'password_hash' => null,
            'reviewed_by' => $actorId,
            'reviewed_by_name' => $actorName,
            'reviewed_at' => now(),
            'decision_note' => $validated['note'] ?? null,
        ]);
        AuditLogger::log(action: 'platform.organization_application.approved', tenantId: $tenant->id, entityType: 'OrganizationApplication', entityId: $application->id, payload: ['slug' => $tenant->slug, 'type' => $tenant->type], actorType: 'platform_user', actorId: $actorId);

        $this->notifier->approved($application, $tenant->slug);

        return ApiResponse::success(['application' => $application->load('tenant:id,name,slug,status')]);
    }

    /** POST /platform/organization-applications/{id}/reject {reason} */
    public function reject(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate(['reason' => 'required|string|min:3|max:1000']);
        $application = OrganizationApplication::findOrFail($id);
        if (! $application->isPending()) {
            return ApiResponse::error('ALREADY_PROCESSED', 'This application has already been reviewed.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        [$actorId, $actorName] = $this->actor($request);

        $application->update([
            'status' => 'rejected',
            'password_hash' => null,
            'reviewed_by' => $actorId,
            'reviewed_by_name' => $actorName,
            'reviewed_at' => now(),
            'decision_note' => $validated['reason'],
        ]);
        AuditLogger::log(action: 'platform.organization_application.rejected', entityType: 'OrganizationApplication', entityId: $application->id, payload: ['reason' => $validated['reason']], actorType: 'platform_user', actorId: $actorId);

        $this->notifier->rejected($application, $validated['reason']);

        return ApiResponse::success(['application' => $application]);
    }

    /** @return array{0: string, 1: string} */
    private function actor(Request $request): array
    {
        $user = $request->attributes->get('platform_user');

        return [(string) ($request->attributes->get('platform_actor_id') ?? 'platform_admin'), (string) ($user->name ?? 'Platform admin')];
    }
}
