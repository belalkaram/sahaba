# ADR-012 — Content-creator tenant type, platform plans per tenant, direct purchase and instalments

**Status:** Accepted (owner, 2026-12-10)
**Date:** 2026-12-10
**Related:** ADR-002 (tenant types), ADR-004/ADR-006 (platform money, seats), OD-23, OD-24, OD-33, OD-34, OD-38, OD-39, AUD-10
**Plan:** `docs/plans/2026-12-10-all-segments-production-plan.md` — tracker rows `SEG-*`

## Context

The owner's target market (2026-12-10):

1. **Organizations** (centers, academies) whose students are school students who attend those centers.
2. **Independent teachers** (a different, simpler portal — ADR-002 / OD-24).
3. **NEW: content creators / freelancers** who sell videos and files to **adults**: no parent, no attendance,
   no classes, no school stage or grade, buyers from any country.

What the code does today blocks (3):

| Blocker | Where |
|---|---|
| Parent is mandatory for every student | `UserManagementService::createStudent` (OD-33), `StudentController` store validation |
| Self-registration needs national ID, Saudi region, school stage/grade, guardian, `05…` mobile | `PublicRegistrationController::store` |
| Only two tenant types | `config/tenant_profiles.php`, `TenantController::ALLOWED_TYPES`, provisioning |
| No direct purchase from the public course page | billing flow = registration request → approval → package → payment request |
| A student = a code = one device (OD-38) | credentials module always on |

The owner also wants the **platform's own pricing per tenant** decided by the super admin: a tenant is either a
**monthly** customer (the super admin sets the monthly amount) or a **one-time / lifetime** customer (the super admin
sets the one-time amount), and **instalments** for package payments with a grace period.

Owner answers (2026-12-10): online payment gateway **not now — manual transfer + proof** (adapter kept so a gateway
can be added later); late instalment = **grace days, then access suspended until paid**; creator buyers log in with
email/mobile + password and the **creator chooses the device limit**.

## Decision

### 1. Third tenant type `content_creator` (OD-51)

`config/tenant_profiles.php` gains:

| Key | Value |
|---|---|
| `roles` | `owner` (the creator), `assistant`, `student` |
| `role_overrides` | owner gets `payments.approve/reject` at tenant scope (same as G-2) |
| `default_services` | `online` only; `offline` is **not allowed** for this type |
| `forced_disabled_modules` | `offline`, `parents`, `credentials` (cannot be enabled, not even by the super admin) |
| `learner_profile` | `adult` (see §3) |
| `parent_required` | `false` |
| `labels` | `students` → «المشتركين», `courses` → «المحتوى» |

- Provisioned by the super admin (`POST /platform/tenants`, `type=content_creator`) and by public sign-up when the
  super admin has the creator sign-up switch on (`platform_settings.creator_signup_enabled`, default **off**).
  Creator sign-ups go through the same review queue as organizations (`organization_applications`, `kind=content_creator`).
- The super admin controls the portal: on/off switch for new creator sign-ups, per-tenant suspend/modules (existing),
  per-tenant plan (§5).
- Experience: the creator is `owner` ⇒ `admin` experience (same rule as OD-36), navigation filtered by modules, so
  attendance, classes, branches, codes, parents never appear.

### 2. Parent requirement per tenant type (amends OD-33)

`parent_required` comes from the tenant profile: `true` for `individual_teacher` and `organization` (unchanged),
`false` for `content_creator`. Enforced in the backend (`UserManagementService::createStudent`, `StudentController`,
CSV import, self-registration). For a creator tenant, parent fields are **refused** (not stored).

### 3. Learner profile `adult`

For `content_creator`: name, email and/or mobile in **international format (E.164, any country)**, country (ISO-3166
alpha-2), password. No national ID, region, stage, grade or guardian. `students.education_stage` / `grade` stay
nullable. School profile (`school`) stays as is for the other two types.

### 4. Device limit chosen by the creator

`tenant settings.device_limit` (1–5, default 2) applies to password logins of students in `content_creator` tenants:
a new device over the limit is refused with `403 DEVICE_LIMIT_REACHED`; the owner can reset a learner's devices
(audited). Codes (credentials module) stay off for this type.

### 5. Platform plan per tenant (amends ADR-006 money part)

Control DB `tenant_plans` (one current row per tenant, history kept):

| Column | Meaning |
|---|---|
| `billing_cycle` | `monthly` \| `lifetime` |
| `amount`, `currency` | set by the super admin per tenant |
| `seat_quota` | still `tenants.seat_quota` (ADR-006), the super admin edits both together |
| `starts_at`, `next_due_at` | `next_due_at` null for lifetime |
| `status` | `active` \| `past_due` \| `cancelled` |
| `grace_days` | default from `platform_settings.plan_grace_days` |

`platform_invoices` per period (monthly) or once (lifetime): amount, due date, status `pending|paid|void`, transfer proof
upload by the tenant, review by the super admin (same shape as capacity requests). A monthly tenant past
`due + grace_days` becomes `past_due`; while `past_due` the tenant is **read-only for new students/content** (no
lock-out of learners who already paid — they are not the platform's customer). All writes audited, super admin only.

### 6. Direct purchase from the public course page

`/a/{slug}/courses/{id}` → "اشترك الآن" → `POST /public/checkout` (tenant resolved by host/slug, never by body):
creates or signs in the learner (adult profile for creators; for the other types the existing registration
request path is kept), creates a `payment_request` for the course's package **with a server-side amount**, returns
the transfer instructions and an upload step for the proof. The owner approves ⇒ subscription ⇒ entitlement ⇒ access
(existing approval side effects, R3-7). Behind `PaymentGateway` interface with `ManualTransferGateway` as the only
implementation now; an online gateway is a later adapter, not a redesign.

### 7. Instalments (closes AUD-10)

A package may define an instalment plan (`package_instalment_plans`: count 2–12, interval days or monthly, first
payment at purchase, `grace_days`, default 7). Approving the first instalment grants the entitlement with
`paid_until` = next due date + grace. A scheduled job (`lms:instalments:enforce`, daily) suspends the entitlement of
a learner whose instalment is unpaid after the grace period and notifies learner (and parent where one exists) and the
owner; approving the late instalment re-activates it. Payment ≠ entitlement stays true: the job only changes the
entitlement state, it never deletes payments.

### Implementation notes (2026-12-10)

- §6: packages gain `billing_cycle=one_time` (access with no end); `yearly` gives 12 months (it gave one month before,
  a bug). `term` keeps one month until the owner decides a term length.
- §6: the `PaymentGateway` interface is added with the first real gateway; with manual transfer only it would be an
  unused abstraction. The manual path is the existing payment request + proof + review.
- §1: creators get their device limit and adult sign-up (§3, §4) as built; the type is fixed once created (no conversion
  to or from `content_creator`).

## Alternatives considered

- **Creator as a flag on `individual_teacher`** — rejected: the teacher type carries parents, attendance and the
  school learner profile; a flag would spread `if` checks through every domain.
- **Online gateway now** — owner chose manual for now; adapter keeps the door open.
- **Platform plan replacing seats** — rejected: seats are still the growth control; the plan is the price.

## Consequences

- Migrations: `tenant_plans`, `platform_invoices`, `package_instalment_plans`, `instalments`, nullable stage/grade,
  `country`, `user_devices` (if not present). No data deleted; existing tenants get a `monthly` plan with amount 0
  (`status=active`) so nobody is locked out.
- Security: every new endpoint authenticated + permission + tenant boundary + module check; checkout is public but
  rate-limited and amount is server-side; proofs on the private disk.
- Frontend: creator navigation, adult registration/checkout pages, super admin plans/invoices screens, package
  instalment editor, learner instalment status.
- Tests: profile integrity (creator modules), parent optional only for creators, adult registration validation,
  device limit, checkout amount tamper, plan/invoice review, instalment suspend/re-activate, cross-tenant denial.

## Implementation tasks

SEG-1 … SEG-8 in `prompts/recovery/03-PROGRESS-TRACKER.md`.
