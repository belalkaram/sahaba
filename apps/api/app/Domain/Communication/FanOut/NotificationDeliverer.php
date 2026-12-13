<?php

namespace App\Domain\Communication\FanOut;

use App\Domain\Communication\NotificationCatalog;
use App\Models\NotificationPreference;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

/**
 * Delivers one batch of notifications for one event (ADR-012). Fixed query cost per batch, whatever its size:
 * one dedupe lookup, one preference read, one bulk insert per 500 rows, and (only when WhatsApp can apply) one
 * settings read and one parent-profile read. Email/WhatsApp remain separate queued jobs.
 *
 * Routing rules are unchanged: inactive people are skipped, a missing preference means in-app on, mail per the
 * catalog default, WhatsApp on.
 */
class NotificationDeliverer
{
    public function __construct(
        private readonly NotificationLedger $ledger,
        private readonly ChannelDispatcher $channels,
    ) {}

    /**
     * @param  Collection<int, Delivery>  $deliveries
     * @return int Number of deliveries made on at least one of in-app / mail
     */
    public function deliver(string $event, Collection $deliveries): int
    {
        $template = NotificationCatalog::all()[$event] ?? null;
        if (! $template) {
            Log::warning('Unknown notification event', ['event' => $event]);

            return 0;
        }

        $pending = $this->ledger->withoutDelivered(
            $deliveries->filter(fn (Delivery $d) => $d->user->status === 'active')->values()
        );
        if ($pending->isEmpty()) {
            return 0;
        }

        $preferences = NotificationPreference::where('event_key', $event)
            ->whereIn('user_id', $pending->map(fn (Delivery $d) => $d->user->id)->unique()->values())
            ->get()
            ->keyBy('user_id');

        $inApp = $pending->filter(fn (Delivery $d) => $preferences->get($d->user->id)?->in_app ?? true);
        $mail = $pending->filter(fn (Delivery $d) => $preferences->get($d->user->id)?->mail ?? $template['mail']);
        $whatsApp = $pending->filter(fn (Delivery $d) => $preferences->get($d->user->id)?->whatsapp ?? true);

        // The row is written before the outbound channels are queued: a batch retried after a failure finds the
        // row and does not message the person a second time (at-most-once for email/WhatsApp, see ADR-012).
        $this->ledger->record($event, $template, $inApp);
        $this->channels->dispatch($event, $template, $mail, $whatsApp);

        // filter() keeps the keys of $pending, so the keys identify deliveries.
        // A person reached only on WhatsApp is still a delivery (audit 2026-12-12).
        return $inApp->keys()->merge($mail->keys())->merge($whatsApp->keys())->unique()->count();
    }
}
