<?php

namespace App\Http\Controllers\Api\Billing;

use App\Http\Controllers\Controller;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\PackageInstalmentPlan;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-012 §7 / AUD-10 (SEG-7): the teacher's instalment plan per package and the learner's schedule.
 */
class InstalmentController extends Controller
{
    /** GET /packages/{id}/instalment-plan — anyone in the academy (learners choose how to pay). */
    public function showPlan(string $id): JsonResponse
    {
        $package = Package::findOrFail($id);

        return ApiResponse::success($this->planPayload($package));
    }

    /** PUT /packages/{id}/instalment-plan {instalment_count 2..12, grace_days 0..60, is_active?} */
    public function upsertPlan(Request $request, string $id): JsonResponse
    {
        $package = Package::findOrFail($id);
        $validated = $request->validate([
            'instalment_count' => 'required|integer|min:2|max:12',
            'grace_days' => 'nullable|integer|min:0|max:60',
            'is_active' => 'nullable|boolean',
        ]);
        if ((float) $package->price <= 0) {
            return ApiResponse::error('PACKAGE_IS_FREE', 'لا يمكن تقسيط باقة مجانية.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        PackageInstalmentPlan::updateOrCreate(['package_id' => $package->id], [
            'instalment_count' => (int) $validated['instalment_count'],
            'grace_days' => (int) ($validated['grace_days'] ?? 7),
            'is_active' => $validated['is_active'] ?? true,
        ]);
        AuditLogger::log(action: 'package.instalment_plan.updated', entityType: 'Package', entityId: $package->id, payload: $validated);

        return ApiResponse::success($this->planPayload($package));
    }

    /** DELETE /packages/{id}/instalment-plan — new buyers pay in full; running schedules continue. */
    public function deletePlan(string $id): JsonResponse
    {
        $package = Package::findOrFail($id);
        PackageInstalmentPlan::where('package_id', $package->id)->delete();
        AuditLogger::log(action: 'package.instalment_plan.deleted', entityType: 'Package', entityId: $package->id);

        return ApiResponse::success($this->planPayload($package));
    }

    /** GET /me/instalments — the learner's own schedule. */
    public function mine(Request $request): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();
        if (! $user->student) {
            return ApiResponse::error('NOT_A_STUDENT', 'Only students have instalments.', Response::HTTP_FORBIDDEN);
        }

        return ApiResponse::success(['instalments' => $this->scheduleOf($user->student->id)]);
    }

    /** GET /students/{studentId}/instalments — staff with payments.view, student in scope. */
    public function forStudent(Request $request, string $studentId): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();
        $student = Student::findOrFail($studentId);
        if (! ScopeResolver::canAccess($user, 'students.view', $student)) {
            throw new AuthorizationException('Forbidden. This student is outside your scope.');
        }

        return ApiResponse::success(['instalments' => $this->scheduleOf($student->id)]);
    }

    private function scheduleOf(string $studentId): array
    {
        return Instalment::with('package:id,name')
            ->where('student_id', $studentId)
            ->orderBy('subscription_id')->orderBy('sequence')
            ->get()
            ->map(fn (Instalment $i) => [
                'id' => $i->id,
                'package' => $i->package?->name,
                'package_id' => $i->package_id,
                'subscription_id' => $i->subscription_id,
                'sequence' => $i->sequence,
                'total' => $i->total,
                'amount' => (float) $i->amount,
                'currency' => $i->currency,
                'due_at' => $i->due_at->toDateString(),
                'grace_days' => $i->grace_days,
                'status' => $i->status,
                'overdue' => $i->isOverdue(),
                'paid_at' => $i->paid_at?->toIso8601String(),
            ])->values()->all();
    }

    private function planPayload(Package $package): array
    {
        $plan = PackageInstalmentPlan::where('package_id', $package->id)->first();

        return [
            'package_id' => $package->id,
            'price' => (float) $package->price,
            'plan' => $plan ? [
                'instalment_count' => $plan->instalment_count,
                'grace_days' => $plan->grace_days,
                'is_active' => $plan->is_active,
                'amounts' => array_map('floatval', $plan->amountsFor($package->price)),
            ] : null,
        ];
    }
}
