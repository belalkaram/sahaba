# ADR-015 — Egypt and Saudi Arabia, chosen by the visitor's country

- Status: accepted (owner, 2026-12-30)
- Context: the platform spoke Saudi Arabic only, with some Egyptian strings mixed in. The owner wants two markets.

## Decision

- Egypt (`CF-IPCountry: EG`) gets Egyptian Arabic; every other country gets Saudi Arabic. `?dialect=eg|sa`
  forces one for an hour (checking only).
- Saudi Arabic in the source is the single source of text. Egyptian wording lives in a generated catalog
  (`apps/web/src/i18n/eg.json`, `apps/api/resources/dialect/eg.json`), tooling in `apps/web/scripts/dialect`.
- The web switches wording on the rendered page (after hydration), so static pages and server rendering are unchanged.
- A record keeps its own currency; no amount is ever converted. Only defaults and unlabelled amounts follow the
  visitor: EGP for Egypt, SAR otherwise. The legacy platform student fee reads 10 SAR / 15 EGP (still not charged, OD-39).
- Student registration accepts both countries: mobile (05… / 01…), ID (10 digits / Egyptian 14), regions /
  governorates, stage names. An Egyptian registration is known by its `eg_` region key; no migration.

## Rejected

- A translation key per string (`t('…')`) in ~380 files: large rewrite of pages with no behaviour change.
- A second build per country: two servers to deploy and keep in memory.

## Consequences

- New or changed Arabic text needs a catalog entry in the same change: `node scripts/dialect/extract.mjs missing` lists what is missing, `add <file.json>` adds it, and `npm run lint:design` fails until none is left (OD-72).
- Country detection chooses wording and defaults only; it is never an authorization input (VPNs can change it).
- Outside this ADR: academy time zone stays `Asia/Riyadh`; emails and WhatsApp messages sent to other people from
  queued jobs stay Saudi; page titles served to search engines stay Saudi.
