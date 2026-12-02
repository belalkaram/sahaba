<?php

namespace App\Http\Controllers\Api\Billing;

use App\Domain\Billing\Services\PaymentReviewScope;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * PAY-REV-2: a teacher chooses which assistants may review the teacher's package payments.
 * Only an active teacher manages their own list; nobody manages another teacher's.
 */
class PaymentReviewerController extends Controller
{
    public function __construct(private readonly PaymentReviewScope $scope) {}

    /** GET /me/payment-reviewers */
    public function index(Request $request): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }

        return ApiResponse::success($this->scope->delegates($teacher));
    }

    /** POST /me/payment-reviewers {staff_id} */
    public function store(Request $request): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }
        $validated = $request->validate(['staff_id' => 'required|uuid']);

        $created = $this->scope->allow($teacher, $validated['staff_id'], $request->user());

        return ApiResponse::success($this->scope->delegates($teacher), $created ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    /** DELETE /me/payment-reviewers/{staffId} */
    public function destroy(Request $request, string $staffId): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }
        if (! $this->scope->revoke($teacher, $staffId, $request->user())) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'This assistant does not review your payments.', Response::HTTP_NOT_FOUND);
        }

        return ApiResponse::success($this->scope->delegates($teacher));
    }

    private function teacher(Request $request): ?Staff
    {
        /** @var TenantUser $user */
        $user = $request->user();
        $staff = $user->staff;

        return $staff && $staff->isTeacher() && $staff->status === 'active' ? $staff : null;
    }

    private function notTeacher(): JsonResponse
    {
        return ApiResponse::error('FORBIDDEN', 'Only a teacher chooses who reviews their payments.', Response::HTTP_FORBIDDEN);
    }
}
