<?php

namespace App\Http\Controllers\Api\Billing;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Package;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\AbacEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PackageController extends Controller
{
    private function canManage(Request $request): bool
    {
        $user = $request->user();

        return $user instanceof TenantUser && app(AbacEngine::class)->authorize($user, 'packages.manage');
    }

    /**
     * List packages.
     */
    public function index(Request $request): JsonResponse
    {
        // Only staff who manage packages may see draft/archived ones; everyone else sees active only.
        $status = $this->canManage($request) ? $request->query('status', 'active') : 'active';
        $query = Package::with('entitlements');

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $packages = $query->get();

        return ApiResponse::success(['packages' => $packages]);
    }

    /**
     * GET /packages/course-options — the courses a package can unlock, for whoever builds packages.
     *
     * F3 / G-3: finance holds packages.create/manage but not courses.view, so `GET /courses` gave it an
     * empty list and a package could not be tied to any course. This returns titles only, no content
     * and no access to lessons.
     */
    public function courseOptions(Request $request): JsonResponse
    {
        $user = $request->user();
        $engine = app(AbacEngine::class);
        if (! $user instanceof TenantUser || (! $engine->authorize($user, 'packages.create') && ! $engine->authorize($user, 'packages.manage'))) {
            return ApiResponse::error('FORBIDDEN', 'Only staff who build packages can list course options.', Response::HTTP_FORBIDDEN);
        }

        $courses = Course::query()
            ->whereIn('status', ['draft', 'published'])
            ->orderBy('title')
            ->get(['id', 'code', 'title', 'status']);

        return ApiResponse::success(['courses' => $courses]);
    }

    /**
     * Create a package.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'price' => 'required|numeric|min:0',
            'currency' => 'nullable|string|max:10',
            'billing_cycle' => 'nullable|string|in:monthly,term,yearly,one_time',
            'entitlements' => 'nullable|array',
            'entitlements.*' => 'string',
        ]);

        $package = Package::create([
            'name' => $validated['name'],
            'code' => $validated['code'] ?? null,
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'],
            'currency' => $validated['currency'] ?? 'EGP',
            'billing_cycle' => $validated['billing_cycle'] ?? 'monthly',
            'status' => 'active',
        ]);

        if (! empty($validated['entitlements'])) {
            foreach ($validated['entitlements'] as $key) {
                $package->entitlements()->create([
                    'entitlement_key' => $key,
                    'value' => 'enabled',
                ]);
            }
        }

        AuditLogger::log(
            action: 'package.created',
            entityType: 'Package',
            entityId: $package->id,
            payload: ['name' => $package->name, 'price' => $package->price]
        );

        return ApiResponse::success(['package' => $package->load('entitlements')], Response::HTTP_CREATED);
    }

    /**
     * Show a package.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $query = Package::with('entitlements');
        if (! $this->canManage($request)) {
            $query->where('status', 'active');
        }
        $package = $query->findOrFail($id);

        return ApiResponse::success(['package' => $package]);
    }

    /**
     * Update an existing package and its entitlements (R3-4).
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $package = Package::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'code' => 'nullable|string|max:50',
            'description' => 'nullable|string',
            'price' => 'sometimes|required|numeric|min:0',
            'currency' => 'nullable|string|max:10',
            'billing_cycle' => 'nullable|string|in:monthly,term,yearly,one_time',
            'status' => 'nullable|string|in:active,archived',
            'entitlements' => 'nullable|array',
            'entitlements.*' => 'string',
        ]);

        $package->update(array_filter([
            'name' => $validated['name'] ?? null,
            'code' => $validated['code'] ?? null,
            'description' => $validated['description'] ?? null,
            'price' => $validated['price'] ?? null,
            'currency' => $validated['currency'] ?? null,
            'billing_cycle' => $validated['billing_cycle'] ?? null,
            'status' => $validated['status'] ?? null,
        ], fn ($val) => $val !== null));

        if (array_key_exists('entitlements', $validated)) {
            $package->entitlements()->delete();
            if (! empty($validated['entitlements'])) {
                foreach ($validated['entitlements'] as $key) {
                    $package->entitlements()->create([
                        'entitlement_key' => $key,
                        'value' => 'enabled',
                    ]);
                }
            }
        }

        AuditLogger::log(
            action: 'package.updated',
            entityType: 'Package',
            entityId: $package->id,
            payload: $validated
        );

        return ApiResponse::success(['package' => $package->fresh()->load('entitlements')]);
    }

    /**
     * Archive a package (R3-4).
     */
    public function archive(string $id): JsonResponse
    {
        $package = Package::findOrFail($id);
        $package->update(['status' => 'archived']);

        AuditLogger::log(
            action: 'package.archived',
            entityType: 'Package',
            entityId: $package->id
        );

        return ApiResponse::success([
            'message' => 'Package archived successfully.',
            'package' => $package->fresh(),
        ]);
    }
}
