<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;

/**
 * Sends one branded email: the platform logo, a title, a text, and optionally a code, detail rows and a button.
 * Carries rendered text only, so it needs no tenant database. Delivery depends on MAIL_MAILER.
 */
class SendNotificationEmail implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public int $backoff = 60;

    // Plain properties with defaults, not promoted: jobs queued before these existed still unserialize.
    public ?string $actionLabel = null;

    public ?string $actionUrl = null;

    /** @var list<array{0: string, 1: string}> */
    public array $details = [];

    public ?string $code = null;

    /** @param  list<array{0: string, 1: string}>  $details */
    public function __construct(
        public readonly string $email,
        public readonly string $recipientName,
        public readonly string $tenantName,
        public readonly string $title,
        public readonly string $body,
        public readonly ?string $brandColor = null,
        ?string $actionLabel = null,
        ?string $actionUrl = null,
        array $details = [],
        ?string $code = null,
    ) {
        $this->actionLabel = $actionLabel;
        $this->actionUrl = $actionUrl;
        $this->details = $details;
        $this->code = $code;
    }

    public function handle(): void
    {
        $brand = preg_match('/^#[0-9a-fA-F]{6}$/', (string) $this->brandColor) ? $this->brandColor : '#037161';

        Mail::send(['emails.notification', 'emails.notification-text'], [
            'recipientName' => $this->recipientName,
            'tenantName' => $this->tenantName,
            'title' => $this->title,
            'body' => $this->body,
            'brandColor' => $brand,
            'actionLabel' => $this->actionLabel,
            'actionUrl' => $this->actionUrl,
            'details' => $this->details,
            'code' => $this->code,
            'siteUrl' => config('platform.web_url'),
        ], function ($message) {
            $message->to($this->email, $this->recipientName !== '' ? $this->recipientName : null)
                ->subject("{$this->title} — {$this->tenantName}");
        });
    }
}
