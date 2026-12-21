<?php

namespace App\Http\Controllers\Api\FollowUp;

use App\Domain\FollowUp\Services\StudentFollowUpService;
use App\Http\Controllers\Controller;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** OD-52: the assistant's work page. Staff only; the data scope is enforced by the service. */
class StudentFollowUpController extends Controller
{
    public function __construct(private readonly StudentFollowUpService $followUp) {}

    /** GET /follow-up/summary */
    public function summary(Request $request): JsonResponse
    {
        return ApiResponse::success($this->followUp->summary($this->staff($request)));
    }

    /** GET /follow-up/grades */
    public function grades(Request $request): JsonResponse
    {
        $user = $this->staff($request);
        $filters = $request->validate([
            'search' => 'nullable|string|max:120',
            'type' => 'nullable|string|in:exam,assignment,paper',
            'page' => 'nullable|integer|min:1',
        ]);

        return ApiResponse::paginated($this->followUp->grades($user, $filters));
    }

    /** GET /follow-up/needs-contact */
    public function needsContact(Request $request): JsonResponse
    {
        return ApiResponse::success($this->followUp->needsContact($this->staff($request)));
    }

    /** GET /follow-up/dues */
    public function dues(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'due_soon_days' => StudentFollowUpService::DUE_SOON_DAYS,
            'overdue_window_days' => StudentFollowUpService::OVERDUE_WINDOW_DAYS,
            'dues' => $this->followUp->dues($this->staff($request)),
        ]);
    }

    /** `grades.view` is also held by students (self) and parents (linked): they never get this page. */
    private function staff(Request $request): TenantUser
    {
        /** @var TenantUser $user */
        $user = $request->user();
        if (ScopeResolver::isLearnerScope($user->permissionScope('grades.view'))) {
            throw new AuthorizationException('Staff only.');
        }

        return $user;
    }
}
