<?php

namespace App\Domain\Communication\FanOut;

use App\Notifications\TenantEventNotification;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The in-app notification rows of the current tenant, read and written in batches (ADR-012).
 *
 * The row is also the delivery record: a (person, dedupe key) pair that already has a row is never delivered again.
 * Rows are byte-compatible with Laravel's database channel (`$user->notify()`), so the bell keeps reading them.
 */
class NotificationLedger
{
    private const INSERT_CHUNK = 500;

    /**
     * Drops the deliveries whose (person, dedupe key) already has a row. One indexed query per call.
     *
     * @param  Collection<int, Delivery>  $deliveries
     * @return Collection<int, Delivery>
     */
    public function withoutDelivered(Collection $deliveries): Collection
    {
        $keyed = $deliveries->filter(fn (Delivery $d) => $d->dedupeKey !== null);
        if ($keyed->isEmpty()) {
            return $deliveries->values();
        }

        $delivered = $this->table()
            ->whereIn('notifiable_type', $keyed->map(fn (Delivery $d) => $d->user->getMorphClass())->unique()->values())
            ->whereIn('notifiable_id', $keyed->map(fn (Delivery $d) => $d->user->id)->unique()->values())
            ->whereIn('dedupe_key', $keyed->map(fn (Delivery $d) => $d->dedupeKey)->unique()->values())
            ->get(['notifiable_id', 'dedupe_key'])
            ->mapWithKeys(fn ($row) => [$row->notifiable_id.'|'.$row->dedupe_key => true]);

        return $deliveries
            ->reject(fn (Delivery $d) => $d->dedupeKey !== null && $delivered->has($d->ledgerKey()))
            ->values();
    }

    /**
     * Bulk-inserts one row per delivery. A row that already exists (retried job, concurrent run) is skipped by
     * the partial unique index instead of failing the batch.
     *
     * @param  Collection<int, Delivery>  $deliveries
     * @param  array<string, mixed>  $template
     */
    public function record(string $event, array $template, Collection $deliveries): void
    {
        $now = now();

        foreach ($deliveries->chunk(self::INSERT_CHUNK) as $chunk) {
            $this->table()->insertOrIgnore($chunk->map(function (Delivery $d) use ($event, $template, $now) {
                $notification = new TenantEventNotification($event, $d->title($template), $d->message($template), $d->url, $d->dedupeKey);

                return [
                    'id' => (string) Str::uuid(),
                    'type' => TenantEventNotification::class,
                    'notifiable_type' => $d->user->getMorphClass(),
                    'notifiable_id' => $d->user->id,
                    'data' => json_encode($notification->toDatabase($d->user)),
                    'dedupe_key' => $d->dedupeKey,
                    'read_at' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            })->values()->all());
        }
    }

    private function table(): Builder
    {
        return DB::connection('tenant')->table('notifications');
    }
}
