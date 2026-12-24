<?php

namespace App\Domain\Authorization\Services;

use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * A teacher lets an assistant do a job of the teacher's: a staff assignment of the job's type that points at the
 * teacher's staff id. The assistant's role must hold the permission too; this only opens it.
 */
class AssistantDelegation
{
    /** PAY-REV-2 */
    public const PAYMENTS = 'payment_reviews';

    /** OD-62: the academy's registration requests */
    public const REGISTRATIONS = 'registration_reviews';

    private const AUDIT = [self::PAYMENTS => 'payments.payment_reviewer', self::REGISTRATIONS => 'registrations.reviewer'];

    /**
     * Assistants the teacher allowed, and the other active assistants.
     *
     * @return array{allowed: Collection<int, array{staff_id: string, name: string}>, candidates: Collection<int, array{staff_id: string, name: string}>}
     */
    public function delegates(string $job, Staff $teacher): array
    {
        $allowedIds = $this->query($job, $teacher)->pluck('staff_id');
        $present = fn (Staff $staff) => ['staff_id' => $staff->id, 'name' => (string) ($staff->user?->name ?? '')];
        $assistants = fn () => Staff::with('user')->where('staff_type', 'assistant');

        return [
            'allowed' => $assistants()->whereIn('id', $allowedIds)->get()->map($present)->sortBy('name')->values(),
            'candidates' => $assistants()->where('status', 'active')->whereNotIn('id', $allowedIds)
                ->whereHas('user', fn ($q) => $q->where('status', 'active'))->get()->map($present)->sortBy('name')->values(),
        ];
    }

    /** Returns false when already allowed. */
    public function allow(string $job, Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        $assistant = Staff::with('user')->find($assistantStaffId);
        if (! $assistant || ! $assistant->isAssistant()) {
            throw ValidationException::withMessages(['staff_id' => ['تقدر تختار مساعدين بس، وهذا الموظف مو مساعد.']]);
        }
        if ($assistant->status !== 'active' || $assistant->user?->status !== 'active') {
            throw ValidationException::withMessages(['staff_id' => ['حساب هذا المساعد موقوف.']]);
        }
        if ($this->query($job, $teacher)->where('staff_id', $assistant->id)->exists()) {
            return false;
        }

        StaffAssignment::create(['staff_id' => $assistant->id, 'assignable_type' => $job, 'assignable_id' => $teacher->id, 'role_context' => 'assistant']);
        $this->audit($job, 'allowed', $teacher, $assistant->id, $actor);

        return true;
    }

    /** Returns false when that assistant was not allowed. */
    public function revoke(string $job, Staff $teacher, string $assistantStaffId, TenantUser $actor): bool
    {
        if ($this->query($job, $teacher)->where('staff_id', $assistantStaffId)->delete() === 0) {
            return false;
        }
        $this->audit($job, 'revoked', $teacher, $assistantStaffId, $actor);

        return true;
    }

    /** @return list<string> active teachers who gave this job to the assistant */
    public function teachersOf(string $job, ?Staff $assistant): array
    {
        if (! $assistant || $assistant->status !== 'active' || ! $assistant->isAssistant()) {
            return [];
        }

        return StaffAssignment::query()->where('assignable_type', $job)->where('staff_id', $assistant->id)
            ->whereIn('assignable_id', Staff::where('status', 'active')->select('id'))
            ->pluck('assignable_id')->all();
    }

    private function query(string $job, Staff $teacher): Builder
    {
        return StaffAssignment::query()->where('assignable_type', $job)->where('assignable_id', $teacher->id);
    }

    private function audit(string $job, string $event, Staff $teacher, string $assistantId, TenantUser $actor): void
    {
        AuditLogger::log(
            action: self::AUDIT[$job].'_'.$event,
            entityType: 'Staff',
            entityId: $teacher->id,
            payload: ['assistant_staff_id' => $assistantId],
            actorType: 'tenant_user',
            actorId: $actor->id,
        );
    }
}
