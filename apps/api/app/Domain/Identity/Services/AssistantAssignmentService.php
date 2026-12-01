<?php

namespace App\Domain\Identity\Services;

use App\Models\Course;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\StaffAssignment;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

/**
 * AUD-9: a teacher assigns their own assistants to the classes and courses they own.
 *
 * The controller proves the actor may manage the class/course (`ScopeResolver::authorize` with
 * `classes.update` / `courses.update`). This service only accepts active staff of type `assistant`,
 * keeps one assignment per assistant and resource, and writes an audit entry for every change.
 */
class AssistantAssignmentService
{
    /**
     * Assistants assigned to the class/course.
     *
     * @return Collection<int, array{staff_id: string, name: string, email: ?string, assigned_at: ?string}>
     */
    public function assigned(Model $resource): Collection
    {
        $assignedAt = $this->assignmentQuery($resource)
            ->selectRaw('staff_id, min(created_at) as assigned_at')
            ->groupBy('staff_id')
            ->pluck('assigned_at', 'staff_id');

        return Staff::with('user')
            ->whereIn('id', $assignedAt->keys())
            ->where('staff_type', 'assistant')
            ->get()
            ->map(fn (Staff $staff) => $this->present($staff, $assignedAt->get($staff->id)))
            ->sortBy('name')
            ->values();
    }

    /**
     * Active assistants of the academy not yet assigned to the class/course (the picker list).
     *
     * @return Collection<int, array{staff_id: string, name: string, email: ?string, assigned_at: null}>
     */
    public function candidates(Model $resource): Collection
    {
        return Staff::with('user')
            ->where('staff_type', 'assistant')
            ->where('status', 'active')
            ->whereNotIn('id', $this->assignmentQuery($resource)->select('staff_id'))
            ->whereHas('user', fn ($q) => $q->where('status', 'active'))
            ->get()
            ->map(fn (Staff $staff) => $this->present($staff, null))
            ->sortBy('name')
            ->values();
    }

    /**
     * Assign an assistant. Returns true when a new assignment was created, false when it already existed.
     *
     * @throws ValidationException when the staff member is not an active assistant
     */
    public function assign(Model $resource, string $staffId, TenantUser $actor): bool
    {
        $staff = Staff::with('user')->find($staffId);

        if (! $staff || ! $staff->isAssistant()) {
            throw ValidationException::withMessages(['staff_id' => ['تقدر تضيف مساعدين بس، وهذا الموظف مو مساعد.']]);
        }
        if ($staff->status !== 'active' || $staff->user?->status !== 'active') {
            throw ValidationException::withMessages(['staff_id' => ['حساب هذا المساعد موقوف.']]);
        }

        $created = DB::connection('tenant')->transaction(function () use ($resource, $staff) {
            // Lock the class/course row so two concurrent requests cannot both insert the same assignment.
            $resource->newQuery()->whereKey($resource->getKey())->lockForUpdate()->first();

            if ($this->assignmentQuery($resource)->where('staff_id', $staff->id)->exists()) {
                return false;
            }

            StaffAssignment::create([
                'staff_id' => $staff->id,
                'assignable_type' => $this->type($resource),
                'assignable_id' => $resource->getKey(),
                'role_context' => 'assistant',
            ]);

            return true;
        });

        if ($created) {
            $this->audit('assistant_assigned', $resource, $staff, $actor);
        }

        return $created;
    }

    /**
     * Remove an assistant from the class/course. Returns false when that assistant was not assigned.
     */
    public function unassign(Model $resource, string $staffId, TenantUser $actor): bool
    {
        $staff = Staff::where('staff_type', 'assistant')->find($staffId);
        if (! $staff) {
            return false;
        }

        if ($this->assignmentQuery($resource)->where('staff_id', $staff->id)->delete() === 0) {
            return false;
        }

        $this->audit('assistant_unassigned', $resource, $staff, $actor);

        return true;
    }

    private function assignmentQuery(Model $resource): Builder
    {
        return StaffAssignment::query()
            ->where('assignable_type', $this->type($resource))
            ->where('assignable_id', $resource->getKey());
    }

    private function type(Model $resource): string
    {
        return match (true) {
            $resource instanceof SchoolClass => 'class',
            $resource instanceof Course => 'course',
            default => throw new InvalidArgumentException('Assistants can only be assigned to classes or courses.'),
        };
    }

    /**
     * @return array{staff_id: string, name: string, email: ?string, assigned_at: ?string}
     */
    private function present(Staff $staff, mixed $assignedAt): array
    {
        return [
            'staff_id' => $staff->id,
            'name' => (string) ($staff->user?->name ?? ''),
            'email' => $staff->user?->email,
            'assigned_at' => $assignedAt !== null ? (string) $assignedAt : null,
        ];
    }

    private function audit(string $event, Model $resource, Staff $staff, TenantUser $actor): void
    {
        AuditLogger::log(
            action: $this->type($resource).'.'.$event,
            entityType: $resource instanceof SchoolClass ? 'SchoolClass' : 'Course',
            entityId: $resource->getKey(),
            payload: ['assistant_staff_id' => $staff->id],
            actorType: 'tenant_user',
            actorId: $actor->id,
        );
    }
}
