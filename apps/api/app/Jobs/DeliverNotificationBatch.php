<?php

namespace App\Jobs;

use App\Domain\Communication\FanOut\AudienceResolver;
use App\Domain\Communication\FanOut\AudienceType;
use App\Domain\Communication\FanOut\NotificationDeliverer;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * ADR-012: delivers one batch (at most NotificationFanOut::BATCH_SIZE ids) of a notification fan-out.
 *
 * Carries ids only, never models or contact details. Runs inside its own tenant via TenantRunner, so it can only
 * read and write that tenant's schema. Safe to retry: the dedupe key makes a second run skip everyone the first
 * run already reached.
 */
class DeliverNotificationBatch implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [30, 120];

    public int $timeout = 300;

    /**
     * @param  array<int, string>  $ids
     * @param  array<string, scalar|null>  $params
     */
    public function __construct(
        public readonly string $tenantId,
        public readonly string $event,
        public readonly AudienceType $audience,
        public readonly array $ids,
        public readonly array $params,
        public readonly ?string $url,
        public readonly string $dedupeKey,
    ) {
        $this->afterCommit();
    }

    public function handle(TenantRunner $runner, AudienceResolver $resolver, NotificationDeliverer $deliverer): void
    {
        $tenant = Tenant::find($this->tenantId);
        if (! $tenant) {
            return;
        }

        $runner->run($tenant, function () use ($resolver, $deliverer) {
            $deliverer->deliver(
                $this->event,
                $resolver->resolve($this->audience, $this->ids, $this->event, $this->params, $this->url, $this->dedupeKey),
            );
        });
    }

    /** Identifiers and sizes only: no names, emails, phones or message text. */
    public function failed(Throwable $e): void
    {
        Log::error('Notification batch failed', [
            'tenant_id' => $this->tenantId,
            'event' => $this->event,
            'audience' => $this->audience->value,
            'recipients' => count($this->ids),
            'dedupe_key' => $this->dedupeKey,
            'error' => $e->getMessage(),
        ]);
    }
}
