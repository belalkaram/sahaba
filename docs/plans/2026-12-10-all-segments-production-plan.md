# Plan — every segment production ready (2026-12-10)

Owner request (2026-12-10): serve three segments fully — **organizations** (centers/academies whose students are
school students), **independent teachers** (separate simple portal), and a NEW **content creator / freelancer**
portal (adults, no parent, no attendance) controlled from the super admin console. Decision record: ADR-012.

Owner answers: no online gateway now (manual transfer + proof, behind an adapter); late instalment = grace days then
access suspended; creator chooses the device limit; domain bought: `sahabaplatform.com`.

Rules: `prompts/recovery/02-OPERATING-RULES.md`. One task per commit on `belal`. Status words per AGENTS.md §5.
Order = tracker order (`SEG-*` rows). Tasks that need owner input are marked **OWNER**.

## Tasks

| ID | Task | Depends on | Owner input |
|---|---|---|---|
| SEG-0 | ADR-012 + this plan + tracker rows | — | — |
| SEG-1 | `content_creator` tenant type: profile config, provisioning, platform create/update, roles, forced-off modules (`offline`, `parents`, `credentials`), integrity test | SEG-0 | — |
| SEG-2 | Parent required per tenant type (create, CSV import, self-registration); refuse parent fields for creators | SEG-1 | — |
| SEG-3 | Adult learner profile: international phone (E.164), country, no stage/grade; adult self-registration endpoint for creator tenants | SEG-1 | — |
| SEG-4 | Device limit set by the creator (1–5) on password login; owner resets devices; audited | SEG-1 | — |
| SEG-5 | Direct purchase from the public course page: `POST /public/checkout`, `PaymentGateway` + `ManualTransferGateway`, proof upload, approval ⇒ entitlement | SEG-3 | — |
| SEG-6 | Platform plan per tenant (monthly / lifetime, amount set by the super admin), invoices, proof upload, review, `past_due` read-only rule | SEG-1 | — |
| SEG-7 | Instalments (AUD-10): package instalment plans, schedule, grace, daily enforce job, notifications, re-activation | SEG-5 | — |
| SEG-8 | Super admin creator controls: creator sign-up switch, applications `kind=content_creator`, public creator sign-up | SEG-1, SEG-6 | — |
| SEG-9 | Frontend for SEG-1..8: creator nav, adult registration + checkout pages, plans/invoices screens, instalment editor and learner status | SEG-1..8 | — |
| SEG-10 | P5: places, external centers, halls, recurring schedule, conflict detection (teacher/hall/class) | — | — |
| SEG-11 | Google Drive + Meet in production on `sahabaplatform.com`: redirect URIs, consent screen publishing, env | — | **OWNER**: add `https://api.sahabaplatform.com/api/v1/integrations/google/callback` to the OAuth client, publish/verify the consent screen, rotate the client secret |
| SEG-12 | Operations (REV-14): deploy config for `sahabaplatform.com`, backups + restore drill, monitoring/alerts, SMTP, Redis queue, S3-compatible storage, PDPL privacy notice | — | **OWNER**: server/hosting access, SMTP credentials, object storage account |
| SEG-13 | Every screen tested: Playwright E2E per role and per tenant type (org, teacher, creator), axe, visual matrix; close the R9-1/R9-4/R9-5 PARTIAL rows | SEG-9 | — |
| SEG-14 | Independent teacher gaps: enable global identity (G-11) once an OTP gateway exists, PAY-UX-1, REV-4/5/7/8 | — | **OWNER**: OTP/WhatsApp gateway |
| SEG-15 | Release gate green on Postgres, docs/status refresh, then owner review for PRODUCTION_READY | all | owner sign-off |

## What "production ready" means here

Per AGENTS.md §5: implementation + verification + security + documentation + observability + release. SEG-11 and
SEG-12 cannot reach VERIFIED without the owner items above; they stay `BLOCKED (owner)` until then, and the platform
stays `RECOVERY — NOT PRODUCTION READY` until SEG-15.
