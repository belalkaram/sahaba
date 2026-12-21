<?php

namespace App\Domain\Billing\Services;

use App\Models\Course;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * PAY-REV-2 (owner decision 2026-12-02): package payments are reviewed by the teacher, or by the
 * teacher's assistants when the teacher allows them.
 *
 * - A `tenant`-scoped reviewer (a custom role) reviews every payment.
 * - A teacher (`own`) reviews payments for packages that cover one of the teacher's courses,
 *   plus academy-wide packages that name no course.
 * - An assistant (`assigned`) reviews what the teachers who delegated payment review to them review.
 *   Delegation is a staff assignment of type `payment_reviews` pointing at the teacher's staff id.
 */
class PaymentReviewScope
{
    public const ASSIGNABLE_TYPE = 'payment_reviews';

    /** Can this user approve/reject (or, with `payments.view`, see) this payment request? */
    public function canReview(TenantUser $user, PaymentRequest $payment, string $permission = 'payments.approve'): bool
    {
        $scope = $user->permissionScope($permission);
        if ($scope === null) {
            return false;
        }
        if (in_array($scope, ['tenant', 'branch'], true)) {
            return true;
        }
        // A student sees their own payments, a parent their children's; learners never approve.
        if (ScopeResolver::isLearnerScope($scope)) {
            return $permission === 'payments.view' && ScopeResolver::canAccess($user, $permission, $payment);
        }

        $teacherIds = $this->teacherIdsFor($user, $scope);
        if ($teacherIds === []) {
            return false;
        }

        $payment->loadMissing('package.entitlements');

        return $this->packageBelongsTo($payment->package, $teacherIds);
    }

    /** Does the user review any payments at all? An assistant needs a teacher's delegation first. */
    public function canReviewAny(TenantUser $user): bool
    {
        $scope = $user->permissionScope('payments.approve');

        return in_array($scope, ['tenant', 'branch'], true)
            || ($scope !== null && ! ScopeResolver::isLearnerScope($scope) && $this->teacherIdsFor($user, $scope) !== []);
    }

    /** Limits a payment-request query to what the user may review. */
    public function restrict(Builder $query, TenantUser $user, string $permission = 'payments.view'): Builder
    {
        $scope = $user->permissionScope($permission);
        if (in_array($scope, ['tenant', 'branch'], true)) {
            return $query;
        }
        if (ScopeResolver::isLearnerScope($scope)) {
            return ScopeResolver::scopePaymentRequests($query, $user, $permission);
        }

        $teacherIds = $scope ? $this->teacherIdsFor($user, $scope) : [];
        if ($teacherIds === []) {
            return $query->whereRaw('1 = 0');
        }

        $packageIds = Package::with('entitlements')->get()
            ->filter(fn (Package $package) => $this->packageBelongsTo($package, $teacherIds))
            ->pluck('id');

        return $query->whereIn('package_id', $packageIds);
    }

    /**
     * Assistants the teacher has allowed to review payments, and the other active assistants.
     *
     * @return array{allowed: Collection<int, array{staff_id: string, name: string}>, candidates: Collection<int, array{staff_id: string, name: string}>}
     */
    public function delegates(Staff $teacher): array
    {
        $allowedIds = $this->delegationQuery($teacher)->pluck('staff_id');

        $present = fn (Staff $staff) => ['staff_id' => $staff->id, 'name' => (string) ($staff->user?->name ?? '')];

        $allowed = Staff::with('user')->whereIn('id', $allowedIds)->where('staff_type', 'assistant')->get()
            ->map($present)->sortBy('name')->values();

        $candidates = Staff::with('user')
            ->where('staff_type', 'assistant')
            ->where('status', 'active')
            ->whereNotIn('id', $allowedIds)
            ->whereHas('user', fn ($q) => $q->where('status', 'active'))
            ->get()->map($present)->sortBy('name')->values();

        return ['allowed' => $allowed, 'candidates' => $candidates];
    }

    /** Allow an assistant to review this teacher's payments. Returns false when already allowed. */
    public function allow(Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        $assistant = Staff::with('user')->find($assistantStaffId);
        if (! $assistant || ! $assistant->isAssistant()) {
            throw ValidationException::withMessages(['staff_id' => ['تقدر تختار مساعدين بس، وهذا الموظف مو مساعد.']]);
        }
        if ($assistant->status !== 'active' || $assistant->user?->status !== 'active') {
            throw ValidationException::withMessages(['staff_id' => ['حساب هذا المساعد موقوف.']]);
        }
        if ($this->delegationQuery($teacher)->where('staff_id', $assistant->id)->exists()) {
            return false;
        }

        StaffAssignment::create([
            'staff_id' => $assistant->id,
            'assignable_type' => self::ASSIGNABLE_TYPE,
            'assignable_id' => $teacher->id,
            'role_context' => 'assistant',
        ]);
        $this->audit('payment_reviewer_allowed', $teacher, $assistant->id, $actor);

        return true;
    }

    /** Take the permission back. Returns false when that assistant was not allowed. */
    public function revoke(Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        if ($this->delegationQuery($teacher)->where('staff_id', $assistantStaffId)->delete() === 0) {
            return false;
        }
        $this->audit('payment_reviewer_revoked', $teacher, $assistantStaffId, $actor);

        return true;
    }

    /** @return list<string> teacher staff ids whose payments this user reviews */
    private function teacherIdsFor(TenantUser $user, string $scope): array
    {
        $staff = $user->staff;
        if (! $staff || $staff->status !== 'active') {
            return [];
        }
        if ($scope === 'own' && $staff->isTeacher()) {
            return [$staff->id];
        }
        if ($scope === 'assigned' && $staff->isAssistant()) {
            return StaffAssignment::query()
                ->where('assignable_type', self::ASSIGNABLE_TYPE)
                ->where('staff_id', $staff->id)
                ->pluck('assignable_id')
                ->all();
        }

        return [];
    }

    /** @param list<string> $teacherIds */
    private function packageBelongsTo(?Package $package, array $teacherIds): bool
    {
        if (! $package) {
            return false;
        }

        $courseIds = $package->entitlements
            ->pluck('entitlement_key')
            ->filter(fn ($key) => is_string($key) && str_starts_with($key, 'course:'))
            ->map(fn (string $key) => substr($key, strlen('course:')))
            ->values();

        // An academy-wide package (no specific course) can be reviewed by any teacher.
        if ($courseIds->isEmpty()) {
            return true;
        }

        return Course::whereIn('id', $courseIds)->whereIn('teacher_staff_id', $teacherIds)->exists();
    }

    private function delegationQuery(Staff $teacher): Builder
    {
        return StaffAssignment::query()
            ->where('assignable_type', self::ASSIGNABLE_TYPE)
            ->where('assignable_id', $teacher->id);
    }

    private function audit(string $event, Staff $teacher, string $assistantId, TenantUser $actor): void
    {
        AuditLogger::log(
            action: 'payments.'.$event,
            entityType: 'Staff',
            entityId: $teacher->id,
            payload: ['assistant_staff_id' => $assistantId],
            actorType: 'tenant_user',
            actorId: $actor->id,
        );
    }
}
