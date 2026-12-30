<?php

namespace App\Domain\Platform\Services;

use App\Models\Tenant;
use App\Models\TenantLandingSettings;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * ADR-007 (TL-1): Landing page customisation for a tenant.
 *
 * Invariants:
 * - Only the control DB is touched here (TenantLandingSettings lives in the control DB).
 * - The primary and secondary colours are one choice, shared by the settings page and the public page:
 *   publish writes them to the tenant, and saving them in the settings writes them here (OD-42, OD-73).
 * - Preview tokens are stored as SHA-256 hashes; the raw token is returned once and never persisted.
 * - A missing published record means the tenant uses the platform default (template=oasis, platform palette with the
 *   tenant's own colours when it has any).
 */
class TenantLandingService
{
    private const HEX = '/^#[0-9a-fA-F]{6}$/';

    /** The five allowed template IDs. */
    public const TEMPLATES = ['oasis', 'beacon', 'breeze', 'atlas', 'horizon'];

    /** Default schema version for new settings documents. */
    public const SCHEMA_VERSION = 1;

    /** Default landing settings when no record exists. */
    public static function defaults(): array
    {
        return [
            'schema' => self::SCHEMA_VERSION,
            'template' => 'oasis',
            'palette' => [
                'primary' => '#0C7F6D',
                'secondary' => '#0B6659',
                'accent' => '#9C6B36',
                'surface' => '#F8F8F6',
            ],
            'sections' => [
                'stats' => true,
                'courses' => true,
                'teachers' => true,
                'about' => false,
                'contact' => false,
                'faq' => false,
            ],
            'content' => [
                'cover_path' => null,
                'about' => ['text' => '', 'highlights' => []],
                'contact' => [
                    'phone' => null,
                    'whatsapp' => null,
                    'email' => null,
                    'address' => null,
                    'map_url' => null,
                    'social' => [],
                ],
                'faq' => [],
            ],
        ];
    }

    /** The defaults in the tenant's own colours: a page that was never published still follows the settings. */
    private static function defaultsFor(Tenant $tenant): array
    {
        $settings = self::defaults();
        $primary = self::hex($tenant->primary_color);
        $secondary = self::hex($tenant->secondary_color) ?? $primary;
        $settings['palette'] = array_filter(['primary' => $primary, 'secondary' => $secondary]) + $settings['palette'];

        return $settings;
    }

    private static function hex(mixed $value): ?string
    {
        return is_string($value) && preg_match(self::HEX, $value) ? $value : null;
    }

    /**
     * The colours visitors see now. The settings page shows these, so it never disagrees with the public page.
     *
     * @return array{primary: string, secondary: string}
     */
    public function brandColors(Tenant $tenant): array
    {
        $published = TenantLandingSettings::where('tenant_id', $tenant->id)->first()?->published;
        $palette = ($published ?? self::defaultsFor($tenant))['palette'];

        return ['primary' => $palette['primary'], 'secondary' => $palette['secondary']];
    }

    /**
     * OD-73: colours saved in the settings reach the public page at once. A colour that did not change
     * is left alone, so saving the name does not undo a colour waiting in an unpublished draft.
     */
    public function applyBrandColors(Tenant $tenant, ?string $primary, ?string $secondary): void
    {
        $current = $this->brandColors($tenant);
        $changed = array_filter(
            ['primary' => self::hex($primary), 'secondary' => self::hex($secondary)],
            fn (?string $colour, string $key) => $colour !== null && strcasecmp($colour, $current[$key]) !== 0,
            ARRAY_FILTER_USE_BOTH,
        );

        DB::transaction(function () use ($tenant, $current, $changed) {
            $colours = $changed + $current;
            $tenant->update(['primary_color' => $colours['primary'], 'secondary_color' => $colours['secondary']]);

            $row = $changed === [] ? null : TenantLandingSettings::where('tenant_id', $tenant->id)->lockForUpdate()->first();
            foreach (['published', 'draft'] as $copy) {
                if ($row?->{$copy}) {
                    $settings = $row->{$copy};
                    $settings['palette'] = $changed + $settings['palette'];
                    $row->{$copy} = $settings;
                }
            }
            $row?->save();
        });
    }

    /**
     * OD-74: the contact details as visitors see them, for the platform's account screen.
     *
     * @return array<string, string|bool|null>
     */
    public function platformContact(Tenant $tenant): array
    {
        $settings = TenantLandingSettings::where('tenant_id', $tenant->id)->first()?->published ?? self::defaultsFor($tenant);
        $contact = $settings['content']['contact'] ?? [];
        $shown = ! empty($settings['sections']['contact']);

        $result = [];
        foreach (['phone', 'whatsapp', 'email'] as $field) {
            $result[$field] = $contact[$field] ?? null;
            $result["{$field}_published"] = $shown && ! empty($contact["{$field}_published"]);
        }

        return $result;
    }

    /**
     * OD-74: the platform sets an account's phone, WhatsApp and email. They reach the public page at once,
     * and a waiting draft too, so publishing it later does not undo them.
     *
     * @param  array<string, mixed>  $fields  any of phone, whatsapp, email and their `_published` flags
     */
    public function setContact(Tenant $tenant, array $fields): void
    {
        DB::transaction(function () use ($tenant, $fields) {
            $row = TenantLandingSettings::where('tenant_id', $tenant->id)->lockForUpdate()->first()
                ?? new TenantLandingSettings(['tenant_id' => $tenant->id]);

            $row->published = self::withContact($row->published ?? self::defaultsFor($tenant), $fields);
            if ($row->draft) {
                $row->draft = self::withContact($row->draft, $fields);
            }
            $row->save();

            $contact = $row->published['content']['contact'];
            $tenant->update(['contact_phone' => ($contact['phone'] ?? null) ?: ($contact['whatsapp'] ?? null)]);
        });

        $this->revalidatePublicPages($tenant->slug);
    }

    private static function withContact(array $settings, array $fields): array
    {
        $contact = array_merge($settings['content']['contact'] ?? [], $fields);
        $settings['content']['contact'] = $contact;

        foreach (['phone', 'whatsapp', 'email'] as $field) {
            if (! empty($contact[$field]) && ! empty($contact["{$field}_published"])) {
                $settings['sections']['contact'] = true;
            }
        }

        return $settings;
    }

    /**
     * Get the current state: published record (or defaults) + draft (or null) + available templates + presets.
     */
    public function getState(Tenant $tenant): array
    {
        $row = TenantLandingSettings::where('tenant_id', $tenant->id)->first();

        return [
            'published' => $row?->published ?? self::defaultsFor($tenant),
            'draft' => $row?->draft,
            'version' => $row?->version ?? 0,
            'published_at' => $row?->published_at?->toIso8601String(),
            'templates' => $this->templateList(),
            'presets' => $this->palettePresets(),
        ];
    }

    /**
     * Save a draft (full replacement, idempotent).
     * Content is already validated by LandingSettingsRequest before it arrives here.
     */
    public function saveDraft(Tenant $tenant, array $validated): TenantLandingSettings
    {
        return TenantLandingSettings::updateOrCreate(
            ['tenant_id' => $tenant->id],
            ['draft' => $validated]
        );
    }

    /**
     * Publish the current draft.
     * - If no draft exists, publishes the defaults.
     * - Copies palette.primary and palette.secondary to the tenant (OD-42, OD-73: keeps the workspace consistent).
     * - Writes an audit entry.
     *
     * @throws \DomainException if no draft exists and no previous record exists
     */
    public function publish(Tenant $tenant, string $actorId): TenantLandingSettings
    {
        $row = TenantLandingSettings::where('tenant_id', $tenant->id)->first();

        if (! $row) {
            throw new \DomainException('لا توجد مسودة للنشر. احفظ مسودة أولاً.');
        }

        $draft = $row->draft;
        if (! $draft) {
            throw new \DomainException('لا توجد مسودة للنشر. احفظ مسودة أولاً.');
        }

        $published = DB::transaction(function () use ($tenant, $row, $draft, $actorId) {
            $row->update([
                'published' => $draft,
                'draft' => null,
                'version' => $row->version + 1,
                'published_at' => now(),
                'published_by' => $actorId,
                // Invalidate any pending preview token on publish
                'preview_token_hash' => null,
                'preview_expires_at' => null,
            ]);

            // OD-42, OD-73: sync the colours back to the tenant record so the workspace and settings match.
            $tenant->update(array_filter([
                'primary_color' => self::hex($draft['palette']['primary'] ?? null),
                'secondary_color' => self::hex($draft['palette']['secondary'] ?? null),
            ]));

            AuditLogger::log(
                action: 'tenant.landing.published',
                tenantId: $tenant->id,
                entityType: 'TenantLandingSettings',
                entityId: $row->id,
                payload: [
                    'template' => $draft['template'] ?? null,
                    'palette' => $draft['palette'] ?? null,
                    'version' => $row->version,
                ],
                actorId: $actorId,
            );

            return $row->fresh();
        });

        $this->revalidatePublicPages($tenant->slug);

        return $published;
    }

    /**
     * ADR-007 §8: ask the web app to drop the cached public pages of this academy right after a publish or a
     * change to the name, colours or logo.
     * Best effort: a failure is logged and the pages still refresh within PUBLIC_REVALIDATE_SECONDS.
     */
    public function revalidatePublicPages(string $slug): void
    {
        $url = config('services.web_revalidate.url');
        $secret = config('services.web_revalidate.secret');

        if (! $url || ! $secret) {
            Log::warning('Tenant landing: web revalidation not configured; public pages refresh on their own timer.', ['slug' => $slug]);

            return;
        }

        try {
            $response = Http::timeout(5)
                ->acceptJson()
                ->withHeaders(['X-Revalidate-Secret' => $secret])
                ->post($url, ['tag' => 'tenant-landing-'.$slug]);

            if (! $response->successful()) {
                Log::warning('Tenant landing: web revalidation rejected.', ['slug' => $slug, 'status' => $response->status()]);
            }
        } catch (\Throwable $e) {
            Log::warning('Tenant landing: web revalidation failed.', ['slug' => $slug, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Discard the current draft (revert to published).
     */
    public function discardDraft(Tenant $tenant): void
    {
        TenantLandingSettings::where('tenant_id', $tenant->id)->update(['draft' => null]);
    }

    /**
     * Issue a 15-minute preview token for the current draft.
     * Returns the raw (unhashed) token to send to the client.
     */
    public function issuePreviewToken(Tenant $tenant): string
    {
        $raw = Str::random(40);
        $hash = hash('sha256', $raw);

        TenantLandingSettings::updateOrCreate(
            ['tenant_id' => $tenant->id],
            [
                'preview_token_hash' => $hash,
                'preview_expires_at' => now()->addMinutes(15),
            ]
        );

        return $raw;
    }

    /**
     * Resolve the public landing data for a tenant:
     * - ?preview=<token>: returns draft if valid, otherwise published (no error — security: don't reveal).
     * - Otherwise: returns published (or defaults).
     * - Strips contact fields that have published=false.
     */
    public function resolvePublic(Tenant $tenant, ?string $previewToken = null): array
    {
        $row = TenantLandingSettings::where('tenant_id', $tenant->id)->first();

        // Try draft via preview token
        if ($previewToken && $row && $row->isPreviewTokenValid($previewToken) && $row->draft) {
            return $this->stripUnpublishedContact($row->draft);
        }

        $data = $row?->published ?? self::defaultsFor($tenant);

        return $this->stripUnpublishedContact($data);
    }

    // ─────────────────────────────────────────────────────────────────────
    // Private helpers
    // ─────────────────────────────────────────────────────────────────────

    /**
     * Remove contact sub-fields that the tenant has not opted into publishing.
     * The sections.contact toggle gates the whole section; individual field-level
     * publish controls (TL-6) will extend this later.
     */
    private function stripUnpublishedContact(array $data): array
    {
        if (empty($data['sections']['contact'])) {
            $data['content']['contact'] = null;

            return $data;
        }

        // OD-43: each contact field is opt-in. Only fields whose `<field>_published` flag is true
        // leave the server; the flags themselves are not exposed.
        $contact = $data['content']['contact'] ?? [];
        $public = [];
        foreach (['phone', 'whatsapp', 'email', 'address', 'map_url'] as $field) {
            if (! empty($contact[$field]) && ! empty($contact["{$field}_published"])) {
                $public[$field] = $contact[$field];
            }
        }
        $data['content']['contact'] = $public === [] ? null : $public;

        return $data;
    }

    private function templateList(): array
    {
        return [
            ['id' => 'oasis',   'name_ar' => 'الواحة',   'audience' => 'الافتراضي لكل أكاديمية'],
            ['id' => 'beacon',  'name_ar' => 'المنارة',  'audience' => 'الأكاديميات والمعاهد الكبيرة'],
            ['id' => 'breeze',  'name_ar' => 'النسيم',   'audience' => 'المدارس والمراحل الابتدائية والمعلم الخاص'],
            ['id' => 'atlas',   'name_ar' => 'الأطلس',   'audience' => 'المراكز متعددة الفروع'],
            ['id' => 'horizon', 'name_ar' => 'الأفق',    'audience' => 'المعلم المستقل'],
        ];
    }

    private function palettePresets(): array
    {
        return [
            ['name_ar' => 'الواحة (افتراضي)',   'primary' => '#0C7F6D', 'secondary' => '#0B6659', 'accent' => '#9C6B36', 'surface' => '#F8F8F6'],
            ['name_ar' => 'الصحراء',             'primary' => '#92400E', 'secondary' => '#78350F', 'accent' => '#B45309', 'surface' => '#FFF8F0'],
            ['name_ar' => 'البحر',               'primary' => '#0369A1', 'secondary' => '#075985', 'accent' => '#0891B2', 'surface' => '#F0F8FF'],
            ['name_ar' => 'الليل',               'primary' => '#B45309', 'secondary' => '#92400E', 'accent' => '#D97706', 'surface' => '#0B1110'],
            ['name_ar' => 'الربيع',              'primary' => '#15803D', 'secondary' => '#166534', 'accent' => '#BE185D', 'surface' => '#F0FFF4'],
            ['name_ar' => 'الحبر',               'primary' => '#1E3A5F', 'secondary' => '#1E3A5F', 'accent' => '#6B7280', 'surface' => '#FAFAFA'],
        ];
    }

    /** OD-72: the platform's home page and directory show the account, or stop showing it. */
    public function setListed(Tenant $tenant, bool $listed, string $actorId): void
    {
        if ((bool) $tenant->is_listed === $listed) {
            return;
        }
        // A hidden academy keeps no featured place, as when the platform hides it.
        $tenant->update(['is_listed' => $listed] + ($listed ? [] : ['is_featured' => false]));
        Cache::forget('public.stats');
        AuditLogger::log(action: $listed ? 'tenant.landing.listed' : 'tenant.landing.unlisted', tenantId: $tenant->id, entityType: 'Tenant', entityId: $tenant->id, actorType: 'staff', actorId: $actorId);
    }
}
