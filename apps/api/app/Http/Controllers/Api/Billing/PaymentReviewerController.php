<?php

namespace App\Http\Controllers\Api\Billing;

use App\Domain\Authorization\Services\AssistantDelegation;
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
    protected const JOB = AssistantDelegation::PAYMENTS;

    public function __construct(private readonly AssistantDelegation $delegation) {}

    /** GET /me/payment-reviewers */
    public function index(Request $request): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }

        return ApiResponse::success($this->delegation->delegates(static::JOB, $teacher));
    }

    /** POST /me/payment-reviewers {staff_id} */
    public function store(Request $request): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }
        $validated = $request->validate(['staff_id' => 'required|uuid']);

        $created = $this->delegation->allow(static::JOB, $teacher, $validated['staff_id'], $request->user());

        return ApiResponse::success($this->delegation->delegates(static::JOB, $teacher), $created ? Response::HTTP_CREATED : Response::HTTP_OK);
    }

    /** DELETE /me/payment-reviewers/{staffId} */
    public function destroy(Request $request, string $staffId): JsonResponse
    {
        $teacher = $this->teacher($request);
        if (! $teacher) {
            return $this->notTeacher();
        }
        if (! $this->delegation->revoke(static::JOB, $teacher, $staffId, $request->user())) {
            return ApiResponse::error('RESOURCE_NOT_FOUND', 'هذا المساعد مو مضاف عندك.', Response::HTTP_NOT_FOUND);
        }

        return ApiResponse::success($this->delegation->delegates(static::JOB, $teacher));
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
        return ApiResponse::error('FORBIDDEN', 'المدرس بس يختار مين يساعده في هذي المهمة.', Response::HTTP_FORBIDDEN);
    }
}
