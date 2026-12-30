<?php

namespace App\Support\Audit;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Classroom;
use App\Models\Course;
use App\Models\Package;
use App\Models\ParentProfile;
use App\Models\PaymentRequest;
use App\Models\PlatformUser;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\StudentRegistrationRequest;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Tenancy\TenantRunner;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Turns audit rows into what a person reads: who, did what, to whom, with the changed values. The stored row stays in
 * the response untouched. Names are looked up in a few queries per page.
 */
class AuditPresenter
{
    /**
     * @param  list<AuditLog>  $logs
     * @param  bool  $inTenant  a tenant database is selected, so people and things in it can be named
     * @return list<array<string, mixed>>
     */
    public function present(array $logs, bool $inTenant): array
    {
        $rows = collect($logs);
        $actors = $this->actorNames($rows, $inTenant);
        $entities = $inTenant ? $this->entityNames($rows) : [];
        $tenants = $inTenant ? [] : Tenant::whereIn('id', $rows->pluck('tenant_id')->filter(fn ($id) => Str::isUuid((string) $id))->unique())->pluck('name', 'id')->all();

        return $rows->map(fn (AuditLog $log) => [
            ...$log->toArray(),
            'action_label' => AuditCatalog::label($log->action),
            'group' => $group = AuditCatalog::group($log->action),
            'group_label' => $group ? AuditCatalog::GROUPS[$group] : null,
            'actor_name' => $actors[(string) $log->actor_id] ?? null,
            'entity_name' => $entities[(string) $log->entity_id] ?? $log->payload['name'] ?? $log->payload['title'] ?? $tenants[(string) $log->tenant_id] ?? null,
            'details' => AuditCatalog::details($log->payload),
        ])->all();
    }

    /** Applies the filters both audit pages share. */
    public function filter(Builder $query, array $filters): Builder
    {
        return $query
            ->when($filters['group'] ?? null, fn (Builder $q, string $group) => $q->whereIn('action', AuditCatalog::actionsIn($group)))
            ->when($filters['from'] ?? null, fn (Builder $q, string $from) => $q->where('created_at', '>=', $this->day($from)->startOfDay()->utc()))
            ->when($filters['to'] ?? null, fn (Builder $q, string $to) => $q->where('created_at', '<=', $this->day($to)->endOfDay()->utc()));
    }

    private function day(string $date): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('Y-m-d', $date, 'Asia/Riyadh');
    }

    /** @return array<string, string> */
    private function actorNames(Collection $rows, bool $inTenant): array
    {
        $ids = $rows->pluck('actor_id')->filter()->map(fn ($id) => (string) $id)->unique();
        $uuids = $ids->filter(fn (string $id) => Str::isUuid($id))->values();
        $names = [];
        if ($inTenant && $uuids->isNotEmpty()) {
            $names = TenantUser::whereIn('id', $uuids)->pluck('name', 'id')->all();
        } elseif (! $inTenant) {
            $names = $this->academyActors($rows);
        }

        // Platform ids may be numeric or UUIDs depending on the actor: compare as text.
        return $names + PlatformUser::whereIn(PlatformUser::query()->raw('id::text'), $ids->values())->pluck('name', 'id')->all();
    }

    /**
     * The platform's log holds what people did inside their academies, whose accounts live in each academy's own schema.
     * Staff are named; a student or parent is only said to be from the academy. Somebody who is in neither was deleted.
     *
     * @return array<string, string>
     */
    private function academyActors(Collection $rows): array
    {
        $byTenant = $rows->filter(fn (AuditLog $log) => $log->tenant_id && Str::isUuid((string) $log->actor_id))->groupBy('tenant_id');
        $names = [];
        foreach (Tenant::whereIn('id', $byTenant->keys())->get() as $tenant) {
            $ids = $byTenant[$tenant->id]->pluck('actor_id')->unique()->values();
            // An academy whose schema is not ready leaves its people unnamed instead of failing the page.
            $names += rescue(fn () => app(TenantRunner::class)->run($tenant, fn () => TenantUser::whereIn('id', $ids)->get(['id', 'name', 'type'])
                ->mapWithKeys(fn (TenantUser $user) => [$user->id => $user->type === 'staff' ? $user->name : 'مستخدم من المؤسسة'])->all()), [], false);
        }

        return $names;
    }

    /** @return array<string, string|null> entity id => its name */
    private function entityNames(Collection $rows): array
    {
        $viaUser = fn (string $model) => fn (Collection $ids) => $model::with('user')->whereIn('id', $ids)->get()->mapWithKeys(fn ($m) => [$m->id => $m->user?->name]);
        $column = fn (string $model, string $name) => fn (Collection $ids) => $model::whereIn('id', $ids)->pluck($name, 'id');
        $resolvers = [
            'Student' => $viaUser(Student::class),
            'Staff' => $viaUser(Staff::class),
            'ParentProfile' => $viaUser(ParentProfile::class),
            'TenantUser' => $column(TenantUser::class, 'name'),
            'Package' => $column(Package::class, 'name'),
            'Course' => $column(Course::class, 'title'),
            'SchoolClass' => $column(SchoolClass::class, 'name'),
            'Branch' => $column(Branch::class, 'name'),
            'Classroom' => $column(Classroom::class, 'name'),
            'StudentRegistrationRequest' => $column(StudentRegistrationRequest::class, 'full_name'),
            'PaymentRequest' => fn (Collection $ids) => PaymentRequest::with('student.user')->whereIn('id', $ids)->get()->mapWithKeys(fn ($p) => [$p->id => $p->student?->user?->name]),
        ];

        $names = [];
        foreach ($rows->groupBy('entity_type') as $type => $group) {
            $ids = $group->pluck('entity_id')->filter(fn ($id) => Str::isUuid((string) $id))->unique()->values();
            if (isset($resolvers[$type]) && $ids->isNotEmpty()) {
                $names += $resolvers[$type]($ids)->all();
            }
        }

        return $names;
    }
}
