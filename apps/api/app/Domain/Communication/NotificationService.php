<?php

namespace App\Domain\Communication;

use App\Domain\Communication\FanOut\Delivery;
use App\Domain\Communication\FanOut\NotificationDeliverer;
use App\Domain\Communication\FanOut\NotificationFanOut;
use App\Jobs\ComputeStudentAnalytics;
use App\Models\Student;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * R8-1: maps an event to its recipients and channels (per user preference).
 * OD-33: Automatic routing to student/parent, WhatsApp adapter channel, and opt-in enforcement.
 * A notification failure never breaks the business action that triggered it.
 */
class NotificationService
{
    public function __construct(
        private readonly TenantContext $context,
        private readonly NotificationDeliverer $deliverer,
        private readonly NotificationFanOut $fanOut,
    ) {}

    /**
     * Synchronous delivery for one-off notifications (a handful of people). Whole audiences go through
     * NotificationFanOut (ADR-012) instead.
     *
     * @param  iterable<TenantUser>  $users
     * @param  array<string, scalar|null>  $params
     * @return int Number of users notified on at least one channel
     */
    public function send(string $event, iterable $users, array $params = [], ?string $url = null, ?string $dedupeKey = null): int
    {
        $deliveries = collect($users)->filter()->unique('id')
            ->map(fn (TenantUser $user) => new Delivery($user, $params, $url, $dedupeKey))
            ->values();
        if ($deliveries->isEmpty()) {
            return 0;
        }

        try {
            return $this->deliverer->deliver($event, $deliveries);
        } catch (Throwable $e) {
            Log::warning('Notification delivery failed', [
                'event' => $event,
                'recipients' => $deliveries->count(),
                'error' => $e->getMessage(),
            ]);

            return 0;
        }
    }

    /**
     * Notify a student (deep link for the student) and/or their parents per OD-33 routing rules.
     *
     * @param  array<string, scalar|null>  $params
     */
    public function sendToStudent(string $event, Student $student, array $params = [], ?string $url = null, ?bool $includeParents = null, ?string $dedupeKey = null): void
    {
        $student->loadMissing('user', 'parents.user');

        $routing = NotificationCatalog::recipients($event);
        $notifyStudent = ($routing === 'student' || $routing === 'both');
        $notifyParents = ($includeParents !== null) ? $includeParents : ($routing === 'parent' || $routing === 'both');

        if (! isset($params['student']) && $student->user) {
            $params['student'] = $student->user->name;
        }

        if ($notifyStudent && $student->user) {
            $this->send($event, [$student->user], $params, $url, $dedupeKey);
        }

        if ($notifyParents) {
            $this->send($event, $this->parentUsers($student), $params, '/parent/dashboard', $dedupeKey);
        }
    }

    /**
     * Notify students (and parents) that a grade was published, then refresh their analytics. Delivery is queued
     * in batches (ADR-012); the request only dispatches.
     *
     * @param  iterable<string>  $studentIds
     */
    public function gradesPublished(iterable $studentIds, string $title): void
    {
        $ids = collect($studentIds)->map(fn ($id) => (string) $id)->filter()->unique()->values();

        $this->fanOut->toStudents(NotificationCatalog::GRADE_PUBLISHED, $ids, ['title' => $title], '/student/grades');

        $tenantId = $this->context->getTenantId();
        if ($tenantId) {
            $ids->each(fn (string $id) => ComputeStudentAnalytics::dispatch($tenantId, $id));
        }
    }

    /**
     * @return Collection<int, TenantUser>
     */
    public function parentUsers(Student $student): Collection
    {
        $student->loadMissing('parents.user');

        return $student->parents->map(fn ($parent) => $parent->user)->filter()->values();
    }

    /**
     * @return Collection<int, TenantUser>
     */
    public function usersWithPermission(string $permission): Collection
    {
        return TenantUser::query()
            ->where('status', 'active')
            ->whereHas('roles.permissions', fn ($q) => $q->where('name', $permission))
            ->get();
    }

    /**
     * @return Collection<int, TenantUser>
     */
    public function usersWithRole(string $role): Collection
    {
        return TenantUser::query()
            ->where('status', 'active')
            ->whereHas('roles', fn ($q) => $q->where('name', $role))
            ->get();
    }
}
