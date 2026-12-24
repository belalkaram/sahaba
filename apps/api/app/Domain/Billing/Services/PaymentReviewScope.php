<?php

namespace App\Domain\Billing\Services;

use App\Domain\Authorization\Services\AssistantDelegation;
use App\Models\Course;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\Staff;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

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
    public const ASSIGNABLE_TYPE = AssistantDelegation::PAYMENTS;

    public function __construct(private readonly AssistantDelegation $delegation) {}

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

    /** @return array{allowed: Collection<int, array{staff_id: string, name: string}>, candidates: Collection<int, array{staff_id: string, name: string}>} */
    public function delegates(Staff $teacher): array
    {
        return $this->delegation->delegates(self::ASSIGNABLE_TYPE, $teacher);
    }

    public function allow(Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        return $this->delegation->allow(self::ASSIGNABLE_TYPE, $teacher, $assistantStaffId, $actor);
    }

    public function revoke(Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        return $this->delegation->revoke(self::ASSIGNABLE_TYPE, $teacher, $assistantStaffId, $actor);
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
        if ($scope === 'assigned') {
            return $this->delegation->teachersOf(self::ASSIGNABLE_TYPE, $staff);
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
}
