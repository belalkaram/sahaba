<?php

namespace App\Domain\Communication\FanOut;

use App\Domain\Communication\NotificationCatalog;
use App\Models\TenantUser;

/**
 * One notification for one person: who, with which template parameters, which deep link and which dedupe key.
 */
final class Delivery
{
    /**
     * @param  array<string, scalar|null>  $params
     */
    public function __construct(
        public readonly TenantUser $user,
        public readonly array $params,
        public readonly ?string $url,
        public readonly ?string $dedupeKey,
    ) {}

    /** @param  array<string, mixed>  $template */
    public function title(array $template): string
    {
        return NotificationCatalog::render($template['title'], $this->params);
    }

    /** @param  array<string, mixed>  $template */
    public function message(array $template): string
    {
        return NotificationCatalog::render($template['message'], $this->params);
    }

    /** Identity used for deduplication: the same key never reaches the same person twice. */
    public function ledgerKey(): ?string
    {
        return $this->dedupeKey === null ? null : $this->user->id.'|'.$this->dedupeKey;
    }
}
