<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Domain\Platform\PlatformMetricsService;
use App\Domain\Platform\Services\TenantLandingService;
use App\Domain\Platform\Services\TenantModuleService;
use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\SupportAccessLog;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use App\Tenancy\TenantProfile;
use App\Tenancy\TenantProvisioningService;
use App\Tenancy\TenantSlug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class TenantController extends Controller
{
    public const ALLOWED_TYPES = [
        'individual_teacher',
        'organization',
        TenantProfile::CONTENT_CREATOR,
        'center',
        'academy',
        'school',
        'institute',
        'educational_center',
        'university',
    ];

    /** The same shape the public page asks for (ADR-007): + and the country code. */
    private const PHONE = '/^\+[1-9]\d{6,14}$/';

    private const PHONE_MESSAGE = 'اكتب الرقم بمفتاح الدولة، مثل ‎+201001234567.';

    public const ALLOWED_ORGANIZATION_KINDS = [
        'center',
        'academy',
        'school',
        'institute',
    ];

    /**
     * List all tenants on the platform.
     */
    public function index(): JsonResponse
    {
        $tenants = Tenant::with(['domains', 'databaseConfig', 'features'])->get();

        return ApiResponse::success(['tenants' => $tenants]);
    }

    /**
     * Show a specific tenant.
     */
    public function show(string $id): JsonResponse
    {
        $tenant = Tenant::with(['domains', 'databaseConfig', 'features'])->findOrFail($id);

        return ApiResponse::success(['tenant' => $tenant]);
    }

    /**
     * Provision a new tenant using the atomic provisioning service.
     */
    public function store(Request $request, TenantProvisioningService $provisioningService): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => TenantSlug::rules(max: 50),
            'domain' => 'nullable|string|max:255|unique:tenant_domains,domain',
            'type' => ['required', 'string', Rule::in(self::ALLOWED_TYPES)],
            'organization_kind' => ['nullable', 'string', Rule::in(self::ALLOWED_ORGANIZATION_KINDS)],
            'city' => 'nullable|string|max:100',
            'contact_phone' => ['nullable', 'string', 'regex:'.self::PHONE],
            'services' => 'nullable|array',
            'services.*' => 'string|in:online,offline',
            'auth_mode' => 'nullable|string|in:password,coupon,hybrid',
            'logo_url' => 'nullable|string|max:500',
            'primary_color' => 'nullable|string|max:30',
            'secondary_color' => 'nullable|string|max:30',
            'brand_tagline' => 'nullable|string|max:255',
            'brand_settings' => 'nullable|array',
            'modules' => 'nullable|array',
            'modules.*' => 'string',
            'owner' => 'nullable|array',
            'owner.name' => 'required_with:owner|string|max:255',
            'owner.email' => 'required_with:owner|email|max:255',
            'owner.phone' => 'nullable|string|max:30',
            'owner.password' => 'required_with:owner|string|min:8',
        ], [
            'name.required' => 'اكتب اسم الحساب.',
            'slug.*' => TenantSlug::FORMAT_MESSAGE,
            'contact_phone.regex' => self::PHONE_MESSAGE,
            'domain.unique' => 'هذا الدومين مربوط بحساب آخر.',
            'owner.name.*' => 'اكتب اسم صاحب الحساب.',
            'owner.email.*' => 'اكتب بريد صاحب الحساب بشكل صحيح.',
            'owner.password.*' => 'كلمة المرور لا تقل عن ٨ أحرف.',
        ]);
        TenantSlug::assertAvailable($validated['slug']);

        // ADR-012: a content creator is online only.
        if (! empty($validated['services']) && array_diff($validated['services'], TenantProfile::allowedServices($validated['type']))) {
            throw ValidationException::withMessages(['services' => ['هذه الخدمة غير متاحة لهذا النوع من الحسابات.']]);
        }

        // On a remote database this can pass PHP's 30 s limit, and a fatal timeout or a closed tab would skip
        // the cleanup and leave an account without its data. Only a finite limit is raised (CLI has none).
        $timeLimit = (int) ini_get('max_execution_time');
        if ($timeLimit > 0 && $timeLimit < 300) {
            @set_time_limit(300);
        }
        ignore_user_abort(true);

        try {
            $tenant = $provisioningService->provision(
                $validated,
                actorType: 'platform_admin',
                actorId: (string) ($request->attributes->get('platform_user')?->id ?? 'admin')
            );

            return ApiResponse::success(['tenant' => $tenant], Response::HTTP_CREATED);
        } catch (ValidationException $e) {
            throw $e;
        } catch (Throwable $e) {
            Log::error('Tenant provisioning failed', [
                'slug' => $validated['slug'] ?? null,
                'exception' => $e::class,
                'message' => $e->getMessage(),
            ]);

            return ApiResponse::error(
                'TENANT_PROVISIONING_FAILED',
                'لم يتم إنشاء الحساب، ولم يُحفظ أي جزء منه. حاول مرة أخرى.',
                Response::HTTP_INTERNAL_SERVER_ERROR
            );
        }
    }

    /**
     * Update tenant metadata or white-label branding.
     */
    public function update(Request $request, string $id, TenantModuleService $modules, TenantLandingService $landing): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|string|max:255',
            'type' => ['sometimes', 'string', Rule::in(self::ALLOWED_TYPES)],
            'organization_kind' => ['nullable', 'string', Rule::in(self::ALLOWED_ORGANIZATION_KINDS)],
            'auth_mode' => 'sometimes|string|in:password,coupon,hybrid',
            'status' => 'sometimes|string|in:active,suspended,provisioning,archived',
            'logo_url' => 'nullable|string|max:500',
            'primary_color' => 'nullable|string|max:30',
            'secondary_color' => 'nullable|string|max:30',
            'brand_tagline' => 'nullable|string|max:255',
            'city' => 'nullable|string|max:100',
            'contact_phone' => 'nullable|string|max:50',
            'brand_settings' => 'nullable|array',
            // Public hero labels (kind · city · online · offline); set here by the platform, not by the school.
            'public_labels' => 'nullable|array',
            'public_labels.kind' => 'nullable|string|max:40',
            'public_labels.city' => 'nullable|string|max:40',
            'public_labels.online' => 'nullable|string|max:40',
            'public_labels.offline' => 'nullable|string|max:40',
            // OD-74: the contact shown on the account's public page.
            'contact' => 'sometimes|array',
            'contact.phone' => ['nullable', 'string', 'regex:'.self::PHONE],
            'contact.whatsapp' => ['nullable', 'string', 'regex:'.self::PHONE],
            'contact.email' => 'nullable|email|max:255',
            'contact.phone_published' => 'sometimes|boolean',
            'contact.whatsapp_published' => 'sometimes|boolean',
            'contact.email_published' => 'sometimes|boolean',
        ], [
            'contact.phone.regex' => self::PHONE_MESSAGE,
            'contact.whatsapp.regex' => self::PHONE_MESSAGE,
            'contact.email.email' => 'اكتب البريد بشكل صحيح.',
        ]);

        if (array_key_exists('public_labels', $validated)) {
            $validated['public_labels'] = Tenant::normalizePublicLabels($validated['public_labels']);
        }

        // ADR-012: moving into or out of `content_creator` changes roles, modules and the learner
        // profile; a plain metadata update must not do it.
        if (isset($validated['type']) && $validated['type'] !== $tenant->type
            && (TenantProfile::isCreator($validated['type']) || TenantProfile::isCreator($tenant->type))) {
            return ApiResponse::error('TYPE_CONVERSION_NOT_SUPPORTED', 'لا يمكن تغيير نوع حساب صانع المحتوى.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if (! $modules->allowsAuthMode($tenant, $validated['auth_mode'] ?? null)) {
            return ApiResponse::error(TenantModuleService::REQUIRED_BY_AUTH_MODE, TenantModuleService::COUPON_NEEDS_CREDENTIALS_MESSAGE, Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $tenant->update(Arr::except($validated, 'contact'));
        if (isset($validated['contact'])) {
            $landing->setContact($tenant, $validated['contact']);
        }
        $tenant->load(['domains', 'databaseConfig', 'features']);

        AuditLogger::log(
            action: 'tenant.updated',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: $validated,
            actorType: 'platform_admin'
        );

        return ApiResponse::success([
            'tenant' => $tenant,
            'message' => 'Tenant branding and details updated successfully',
        ]);
    }

    /**
     * Suspend a tenant.
     */
    public function suspend(Request $request, string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);
        $tenant->update(['status' => 'suspended']);

        AuditLogger::log(
            action: 'tenant.suspended',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: ['status' => 'suspended'],
            actorType: 'platform_admin'
        );

        return ApiResponse::success([
            'tenant' => $tenant->fresh(['domains', 'databaseConfig', 'features']),
            'message' => 'Tenant suspended successfully.',
        ]);
    }

    /**
     * Activate a tenant.
     */
    public function activate(Request $request, string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);
        $tenant->update(['status' => 'active']);

        AuditLogger::log(
            action: 'tenant.activated',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: ['status' => 'active'],
            actorType: 'platform_admin'
        );

        return ApiResponse::success([
            'tenant' => $tenant->fresh(['domains', 'databaseConfig', 'features']),
            'message' => 'Tenant activated successfully.',
        ]);
    }

    /**
     * Convert an independent teacher to a full organization without data loss (P1 / OD-23).
     */
    public function convertToOrganization(Request $request, string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);

        $validated = $request->validate([
            'organization_kind' => ['required', 'string', Rule::in(self::ALLOWED_ORGANIZATION_KINDS)],
        ]);

        // ADR-012: a creator's learners are adults without parents or school profile; converting
        // would put them under school rules. Not supported.
        if (TenantProfile::isCreator($tenant->type)) {
            return ApiResponse::error('TYPE_CONVERSION_NOT_SUPPORTED', 'لا يمكن تحويل حساب صانع محتوى إلى مؤسسة.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $tenant->update([
            'type' => 'organization',
            'organization_kind' => $validated['organization_kind'],
        ]);

        // Synchronize full organizational roles (OD-24)
        $dbManager = app(TenantDatabaseManager::class);
        $dbManager->configureConnection($tenant);
        app(TenantContext::class)->setTenant($tenant);
        app(RoleSynchronizer::class)->sync(config('tenant_profiles.types.organization.roles'), 'organization');

        // G-2: the independent teacher keeps teaching. As an organization owner they lose the
        // individual-teacher payment override, so they also get the `teacher` role and keep reviewing
        // the payments of their own courses (OD-34 / PAY-REV-2).
        $teacherRole = Role::where('name', 'teacher')->first();
        if ($teacherRole) {
            TenantUser::whereHas('roles', fn ($q) => $q->where('name', 'owner'))
                ->whereHas('staff', fn ($q) => $q->where('staff_type', 'teacher'))
                ->get()
                ->each(fn (TenantUser $owner) => $owner->roles()->syncWithoutDetaching([$teacherRole->id]));
        }

        AuditLogger::log(
            action: 'tenant.converted_to_organization',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: ['organization_kind' => $validated['organization_kind']],
            actorType: 'platform_admin'
        );

        return ApiResponse::success([
            'tenant' => $tenant->fresh(['domains', 'databaseConfig', 'features']),
            'message' => 'تمت ترقية المشترك إلى مؤسسة بنجاح.',
        ]);
    }

    /**
     * Aggregate metrics across the platform (Master §51: counts only, no raw tenant data).
     */
    public function metrics(PlatformMetricsService $metrics): JsonResponse
    {
        return ApiResponse::success($metrics->summary());
    }

    /**
     * POST /platform/metrics/refresh — recompute now instead of waiting for the hourly job.
     */
    public function refreshMetrics(PlatformMetricsService $metrics): JsonResponse
    {
        $metrics->refreshAll();

        return ApiResponse::success($metrics->summary());
    }

    /**
     * List all platform support sessions.
     */
    public function supportSessions(): JsonResponse
    {
        $sessions = SupportAccessLog::with(['tenant', 'user'])
            ->orderBy('created_at', 'desc')
            ->limit(100)
            ->get()
            // Nothing runs when two hours pass, so a session that ran out still says `active` in its row.
            ->each(fn (SupportAccessLog $log) => $log->status === 'active' && ! $log->isActive() ? $log->status = 'expired' : null);

        return ApiResponse::success(['support_sessions' => $sessions]);
    }
}
