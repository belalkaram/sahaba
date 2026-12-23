<?php

namespace App\Domain\Communication\FanOut;

use App\Domain\Integrations\Waapi\WaapiSettingsService;
use App\Jobs\SendNotificationEmail;
use App\Jobs\SendWhatsAppMessage;
use App\Models\TenantSetting;
use App\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Queues the out-of-app channels (email, WhatsApp) for a batch of deliveries, with the same rules as before
 * ADR-012: mail per preference/template and never to support users; WhatsApp only when the event has a template,
 * the tenant enabled it (and allows the event), the person did not turn it off, has a phone and, for parents,
 * opted in (OD-33). Tenant settings and parent profiles are read once per batch.
 */
class ChannelDispatcher
{
    public function __construct(private readonly TenantContext $context) {}

    /**
     * @param  Collection<int, Delivery>  $mail
     * @param  Collection<int, Delivery>  $whatsApp  candidates (preference allows WhatsApp)
     * @param  array<string, mixed>  $template
     */
    public function dispatch(string $event, array $template, Collection $mail, Collection $whatsApp): void
    {
        $this->dispatchMail($event, $template, $mail);
        $this->dispatchWhatsApp($event, $template, $whatsApp);
    }

    /**
     * @param  Collection<int, Delivery>  $deliveries
     * @param  array<string, mixed>  $template
     */
    private function dispatchMail(string $event, array $template, Collection $deliveries): void
    {
        $deliveries = $deliveries->filter(fn (Delivery $d) => $d->user->email && $d->user->type !== 'support');
        if ($deliveries->isEmpty()) {
            return;
        }

        $tenant = $this->context->getTenant();
        foreach ($deliveries as $d) {
            $this->guarded($event, $d, fn () => SendNotificationEmail::dispatch(
                $d->user->email,
                (string) $d->user->name,
                (string) ($tenant?->name ?? config('app.name')),
                $d->title($template),
                $d->message($template),
                $tenant?->primary_color,
                actionLabel: $d->url && $tenant ? 'افتح المنصة' : null,
                actionUrl: $d->url && $tenant
                    ? config('platform.web_url').'/login?tenant='.urlencode($tenant->slug).'&redirect='.urlencode($d->url)
                    : null,
            ));
        }
    }

    /**
     * @param  Collection<int, Delivery>  $deliveries
     * @param  array<string, mixed>  $template
     */
    private function dispatchWhatsApp(string $event, array $template, Collection $deliveries): void
    {
        $waapiEnabled = app(WaapiSettingsService::class)->isEnabled();
        $whatsAppTemplate = $waapiEnabled
            ? ($template['whatsapp_template'] ?? $event)
            : ($template['whatsapp_template'] ?? null);
        $deliveries = $deliveries->filter(fn (Delivery $d) => ! empty($d->user->phone));
        if (! $whatsAppTemplate || $deliveries->isEmpty() || ! $this->whatsAppAllowed($event, $waapiEnabled)) {
            return;
        }

        (new EloquentCollection($deliveries->map(fn (Delivery $d) => $d->user)->unique('id')->values()->all()))
            ->loadMissing('parentProfile');

        foreach ($deliveries as $d) {
            $user = $d->user;
            $optedIn = ! $user->parentProfile || $user->parentProfile->whatsapp_opt_in;
            $tenantId = $this->context->getTenantId() ?? (string) $user->tenant_id;
            if (! $optedIn || ! $tenantId) {
                continue;
            }

            $renderedMessage = trim($d->title($template)."\n".$d->message($template));

            $this->guarded($event, $d, fn () => SendWhatsAppMessage::dispatch(
                $tenantId,
                (string) $user->phone,
                $whatsAppTemplate,
                $d->params,
                $user->id,
                $event,
                $renderedMessage,
            ));
        }
    }

    /** Both WhatsApp switches, in one query (WAAPI credentials enable WhatsApp without Meta settings). */
    private function whatsAppAllowed(string $event, bool $waapiEnabled): bool
    {
        $settings = TenantSetting::query()
            ->whereIn('key', [TenantSetting::WHATSAPP_ENABLED, TenantSetting::WHATSAPP_EVENTS])
            ->get()
            ->keyBy('key');

        $metaEnabled = (bool) ($settings->get(TenantSetting::WHATSAPP_ENABLED)?->value['v'] ?? config('services.whatsapp.enabled', false));
        $enabled = $waapiEnabled || $metaEnabled;
        $events = $settings->get(TenantSetting::WHATSAPP_EVENTS)?->value['v'] ?? null;

        return $enabled && (empty($events) || (is_array($events) && in_array($event, $events, true)));
    }

    /** One person's channel failure never stops the others (and never logs the address or phone). */
    private function guarded(string $event, Delivery $delivery, callable $send): void
    {
        try {
            $send();
        } catch (Throwable $e) {
            Log::warning('Notification channel dispatch failed', [
                'event' => $event,
                'user_id' => $delivery->user->id,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
