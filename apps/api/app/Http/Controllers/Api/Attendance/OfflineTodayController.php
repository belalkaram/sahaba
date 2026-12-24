<?php

namespace App\Http\Controllers\Api\Attendance;

use App\Domain\Attendance\Services\SessionRoster;
use App\Http\Controllers\Controller;
use App\Models\ClassSession;
use App\Models\TenantUser;
use App\Support\AcademyTime;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The working screen of the centre: one day's sessions, and who is still missing in each. */
class OfflineTodayController extends Controller
{
    public function __invoke(Request $request, SessionRoster $roster): JsonResponse
    {
        $validated = $request->validate(['date' => 'nullable|date_format:Y-m-d']);
        [$from, $to] = AcademyTime::dayRange($validated['date'] ?? null);

        $sessions = ScopeResolver::scopeSessions(ClassSession::with(SessionRoster::RELATIONS), $request->user(), $this->permission($request->user()))
            ->whereBetween('starts_at', [$from, $to])
            ->orderBy('starts_at')
            ->get();

        return ApiResponse::success([
            'date' => AcademyTime::local($from)->toDateString(),
            'sessions' => $sessions->map(fn (ClassSession $session) => $roster->describe($session) + [
                'summary' => $roster->summary($session),
                'unrecorded' => $roster->unrecorded($session),
            ]),
        ]);
    }

    /** The first staff permission the user holds: a scanner without sessions.view still sees the sessions they scan. */
    private function permission(TenantUser $user): string
    {
        foreach (['sessions.view', 'attendance.record', 'attendance.scan'] as $permission) {
            $scope = $user->permissionScope($permission);
            if ($scope !== null && ! ScopeResolver::isLearnerScope($scope)) {
                return $permission;
            }
        }

        throw new AuthorizationException('حصص اليوم متاحة لفريق العمل فقط.');
    }
}
