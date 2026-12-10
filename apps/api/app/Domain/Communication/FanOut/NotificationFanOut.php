<?php

namespace App\Domain\Communication\FanOut;

use App\Jobs\DeliverNotificationBatch;
use App\Tenancy\TenantContext;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * ADR-012: the request-side half of a notification fan-out. It does no database work at all: it splits the ids
 * into batches and queues one DeliverNotificationBatch per batch, after the surrounding transaction commits.
 * The business action is already saved; delivery happens on the queue worker.
 */
class NotificationFanOut
{
    public const BATCH_SIZE = 500;

    public function __construct(private readonly TenantContext $context) {}

    /**
     * Same text and link for every user (e.g. a bell announcement).
     *
     * @param  iterable<string>  $userIds
     * @param  array<string, scalar|null>  $params
     * @return string The fan-out's dedupe key
     */
    public function toUsers(string $event, iterable $userIds, array $params = [], ?string $url = null, ?string $dedupeKey = null): string
    {
        return $this->queue(AudienceType::Users, $event, $userIds, $params, $url, $dedupeKey);
    }

    /**
     * Each student routed to the student and/or their parents per the catalog (OD-33).
     *
     * @param  iterable<string>  $studentIds
     * @param  array<string, scalar|null>  $params
     * @return string The fan-out's dedupe key
     */
    public function toStudents(string $event, iterable $studentIds, array $params = [], ?string $url = null, ?string $dedupeKey = null): string
    {
        return $this->queue(AudienceType::Students, $event, $studentIds, $params, $url, $dedupeKey);
    }

    /**
     * @param  iterable<string>  $ids
     * @param  array<string, scalar|null>  $params
     */
    private function queue(AudienceType $type, string $event, iterable $ids, array $params, ?string $url, ?string $dedupeKey): string
    {
        // Without a business key, the fan-out gets its own: retries of its batches then never double-deliver.
        $dedupeKey ??= $event.':'.Str::uuid7();
        $tenantId = $this->context->getTenantId();
        if (! $tenantId) {
            Log::warning('Notification fan-out without tenant context', ['event' => $event]);

            return $dedupeKey;
        }

        $batches = collect($ids)->map(fn ($id) => (string) $id)->filter()->unique()->values()->chunk(self::BATCH_SIZE);
        foreach ($batches as $batch) {
            DeliverNotificationBatch::dispatch($tenantId, $event, $type, $batch->values()->all(), $params, $url, $dedupeKey);
        }

        return $dedupeKey;
    }
}
