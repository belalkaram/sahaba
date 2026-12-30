<?php

namespace App\Http\Controllers\Api;

use App\Domain\Media\Services\ProfileImageService;
use App\Domain\Platform\Services\TenantLandingService;
use App\Domain\Platform\Services\TenantModuleService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Symfony\Component\HttpFoundation\Response;

class TenantCurrentController extends Controller
{
    public function __construct(private readonly TenantLandingService $landing) {}

    /**
     * Return information about the currently resolved tenant.
     */
    public function show(TenantContext $context): JsonResponse
    {
        $tenant = $context->getTenantOrFail();
        $colours = $this->landing->brandColors($tenant);

        return ApiResponse::success([
            'id' => $tenant->id,
            'name' => $tenant->name,
            'slug' => $tenant->slug,
            'type' => $tenant->type,
            'organization_kind' => $tenant->organization_kind,
            'city' => $tenant->city,
            'contact_phone' => $tenant->contact_phone,
            'services' => $tenant->services(),
            'auth_mode' => $tenant->auth_mode ?? 'hybrid',
            'status' => $tenant->status,
            'logo_url' => $tenant->logo_url,
            'primary_color' => $colours['primary'],
            'secondary_color' => $colours['secondary'],
            'brand_tagline' => $tenant->brand_tagline,
            'accepts_registrations' => (bool) $tenant->accepts_registrations,
            'brand_settings' => $tenant->brand_settings ?? [],
            'domains' => $tenant->domains->pluck('domain')->values()->all(),
            'features' => $tenant->features->where('enabled', true)->pluck('feature_key')->values()->all(),
        ]);
    }

    public function __invoke(TenantContext $context): JsonResponse
    {
        return $this->show($context);
    }

    /**
     * Update tenant branding and settings (Tenant Admin).
     */
    public function update(Request $request, TenantContext $context, TenantModuleService $modules): JsonResponse
    {
        $tenant = $context->getTenantOrFail();

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'logo_url' => 'nullable|string|max:500',
            'primary_color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'secondary_color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'brand_tagline' => 'nullable|string|max:255',
            'city' => 'nullable|string|max:100',
            'contact_phone' => 'nullable|string|max:50',
            'brand_settings' => 'nullable|array',
            'auth_mode' => 'nullable|string|in:password,coupon,hybrid',
            'accepts_registrations' => 'sometimes|boolean',
        ], [
            'primary_color.regex' => 'اللون الأساسي يجب أن يكون بصيغة #RRGGBB.',
            'secondary_color.regex' => 'اللون المساند يجب أن يكون بصيغة #RRGGBB.',
        ]);

        if (! $modules->allowsAuthMode($tenant, $validated['auth_mode'] ?? null)) {
            return ApiResponse::error(TenantModuleService::REQUIRED_BY_AUTH_MODE, TenantModuleService::COUPON_NEEDS_CREDENTIALS_MESSAGE, Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // The uploaded logo changes only through its own upload and delete routes.
        $logoPath = $tenant->brand_settings['logo_path'] ?? null;
        if ($logoPath) {
            unset($validated['logo_url']);
        }
        if (array_key_exists('brand_settings', $validated)) {
            $validated['brand_settings'] = array_filter(['logo_path' => $logoPath]) + Arr::except($validated['brand_settings'] ?? [], 'logo_path');
        }

        $tenant->update(Arr::except($validated, ['primary_color', 'secondary_color']));
        $this->landing->applyBrandColors($tenant, $validated['primary_color'] ?? null, $validated['secondary_color'] ?? null);
        $this->landing->revalidatePublicPages($tenant->slug);

        AuditLogger::log(
            action: 'tenant.settings.updated',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: $validated
        );

        return ApiResponse::success([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'type' => $tenant->type,
                'organization_kind' => $tenant->organization_kind,
                'city' => $tenant->city,
                'contact_phone' => $tenant->contact_phone,
                'services' => $tenant->services(),
                'auth_mode' => $tenant->auth_mode,
                'status' => $tenant->status,
                'logo_url' => $tenant->logo_url,
                'primary_color' => $tenant->primary_color,
                'secondary_color' => $tenant->secondary_color,
                'brand_tagline' => $tenant->brand_tagline,
                'accepts_registrations' => (bool) $tenant->accepts_registrations,
                'brand_settings' => $tenant->brand_settings ?? [],
                'domains' => $tenant->domains->pluck('domain')->values()->all(),
                'features' => $tenant->features->where('enabled', true)->pluck('feature_key')->values()->all(),
            ],
            'message' => 'تم تحديث إعدادات المؤسسة بنجاح',
        ]);
    }

    /**
     * Upload and store tenant branding logo.
     */
    public function storeLogo(Request $request, TenantContext $context, ProfileImageService $images): JsonResponse
    {
        $tenant = $context->getTenantOrFail();

        $request->validate([
            'image' => 'required|file|image|mimes:'.ProfileImageService::MIMES.'|max:'.ProfileImageService::MAX_KB,
        ]);

        $previous = $tenant->brand_settings['logo_path'] ?? null;
        $path = $images->store($request->file('image'), $tenant->slug, 'logo', $previous);

        $brandSettings = $tenant->brand_settings ?? [];
        $brandSettings['logo_path'] = $path;

        $tenant->update([
            'logo_url' => null, // The model builds the address from the stored file.
            'brand_settings' => $brandSettings,
        ]);
        $this->landing->revalidatePublicPages($tenant->slug);

        AuditLogger::log(
            action: 'tenant.logo.updated',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id
        );

        return ApiResponse::success([
            'tenant' => $tenant->fresh(),
            'logo_url' => $tenant->logo_url,
            'message' => 'تم رفع وتحديث شعار المؤسسة بنجاح',
        ]);
    }

    /**
     * Delete stored tenant branding logo.
     */
    public function destroyLogo(Request $request, TenantContext $context, ProfileImageService $images): JsonResponse
    {
        $tenant = $context->getTenantOrFail();

        $previous = $tenant->brand_settings['logo_path'] ?? null;
        if ($previous) {
            $images->delete($previous, $tenant->slug);
        }

        $brandSettings = $tenant->brand_settings ?? [];
        unset($brandSettings['logo_path']);

        $tenant->update([
            'logo_url' => null,
            'brand_settings' => $brandSettings,
        ]);
        $this->landing->revalidatePublicPages($tenant->slug);

        AuditLogger::log(
            action: 'tenant.logo.removed',
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id
        );

        return ApiResponse::success([
            'tenant' => $tenant->fresh(),
            'message' => 'تم حذف شعار المؤسسة بنجاح',
        ]);
    }
}
