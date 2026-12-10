<?php

namespace App\Domain\Communication\FanOut;

use App\Domain\Communication\NotificationCatalog;
use App\Models\Student;
use App\Models\TenantUser;
use Illuminate\Support\Collection;

/**
 * Turns one batch of ids into deliveries, with a fixed number of queries per batch (ADR-012).
 * Runs inside the tenant of the job, so it can only ever see that tenant's people.
 */
class AudienceResolver
{
    /** Deep link a parent gets for a student event (same as NotificationService::sendToStudent). */
    public const PARENT_URL = '/parent/dashboard';

    /**
     * @param  array<int, string>  $ids
     * @param  array<string, scalar|null>  $params
     * @return Collection<int, Delivery>
     */
    public function resolve(AudienceType $type, array $ids, string $event, array $params, ?string $url, string $dedupeKey): Collection
    {
        return match ($type) {
            AudienceType::Users => $this->users($ids, $params, $url, $dedupeKey),
            AudienceType::Students => $this->students($ids, $event, $params, $url, $dedupeKey),
        };
    }

    /**
     * @param  array<int, string>  $ids
     * @param  array<string, scalar|null>  $params
     * @return Collection<int, Delivery>
     */
    private function users(array $ids, array $params, ?string $url, string $dedupeKey): Collection
    {
        return TenantUser::query()->whereIn('id', $ids)->get()
            ->map(fn (TenantUser $user) => new Delivery($user, $params, $url, $dedupeKey))
            ->values();
    }

    /**
     * OD-33 routing per student: the student (with `$url`) and/or the parents (with the parent dashboard), the
     * student's name in the text. The dedupe key is per student, so a parent of two targeted children still gets
     * one notification per child, as before.
     *
     * @param  array<int, string>  $ids
     * @param  array<string, scalar|null>  $params
     * @return Collection<int, Delivery>
     */
    private function students(array $ids, string $event, array $params, ?string $url, string $dedupeKey): Collection
    {
        $routing = NotificationCatalog::recipients($event);
        $toStudent = $routing === 'student' || $routing === 'both';
        $toParents = $routing === 'parent' || $routing === 'both';

        $deliveries = collect();
        foreach (Student::with('user', 'parents.user')->whereIn('id', $ids)->get() as $student) {
            $studentParams = $params + ['student' => $student->user?->name ?? 'الطالب'];
            $key = $dedupeKey.':'.$student->id;

            if ($toStudent && $student->user) {
                $deliveries->push(new Delivery($student->user, $studentParams, $url, $key));
            }
            if ($toParents) {
                foreach ($student->parents as $parent) {
                    if ($parent->user) {
                        $deliveries->push(new Delivery($parent->user, $studentParams, self::PARENT_URL, $key));
                    }
                }
            }
        }

        return $deliveries->unique(fn (Delivery $d) => $d->ledgerKey())->values();
    }
}
