<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Models\OrganizationApplication;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * GET /public/organization-applications/status?slug=&code= — the applicant follows the platform review.
 * The code is the secret returned once at sign-up (only its hash is stored); a wrong pair is a plain 404,
 * so nothing reveals whether a slug has an application.
 */
class OrganizationApplicationStatusController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $data = $request->validate(['slug' => 'required|string|max:40', 'code' => 'required|string|max:100']);

        $application = OrganizationApplication::with('tenant:id,slug')
            ->where('slug', $data['slug'])
            ->where('tracking_hash', OrganizationApplication::hashTrackingCode($data['code']))
            ->latest()
            ->first();

        if (! $application) {
            return ApiResponse::error('NOT_FOUND', 'Application not found.', Response::HTTP_NOT_FOUND);
        }

        return ApiResponse::success([
            'name' => $application->name,
            'status' => $application->status,
            'decision_note' => $application->status === 'rejected' ? $application->decision_note : null,
            'tenant_slug' => $application->status === 'approved' ? $application->tenant?->slug : null,
        ]);
    }
}
