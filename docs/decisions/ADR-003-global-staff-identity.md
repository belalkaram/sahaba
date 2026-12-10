# ADR-003 — Global Identity and Workspace Switcher (staff, students, parents)

**Status:** Accepted by the owner on 2026-12-02 (answers to the four open questions are in "Owner decisions"). **Implemented 2026-12-02 and CLOSED** (`IDENTITY_ENABLED=false`): every phase is built and tested; nothing is reachable until the owner turns it on and connects the WhatsApp gateway.
**Date:** 2026-12-02
**Related Decisions:** OD-25 (P7), OD-25's security invariants in `AGENTS.md` §7
**Related findings:** G-11 in `docs/system-map/04-gaps.md`
**Why it exists now:** OD-25 and the P7 plan cite "ADR-003" but the file was never written. `AGENTS.md` §6 requires problem → ADR → impact → decision → docs → code.

---

## Problem

A teacher can be an independent teacher (own tenant, `owner`) and also work inside a contracted center (a staff row in another tenant). Today every tenant has its own `tenant_users` row, so this teacher has two accounts, two passwords and two logins, and nothing shows them one schedule.

## Context

See Problem. The platform already runs one control DB and a schema per tenant.

## Constraints (from the approved architecture)

- Schema per tenant; the control DB holds tenants only. Tokens (`TenantToken`) live in the tenant schema and are resolved by tenant slug (`PostgresFastPath`).
- "Global identity does not imply cross-tenant authorization." "Credential is not a permanent session." "Tenant context must exist before tenant data access."
- OD-25: never link by email automatically; link only by invitation plus OTP.

## Options

| Option | Result |
|---|---|
| A. Keep separate accounts (today) | No work, but two logins and no unified schedule. |
| B. Link accounts automatically by email | Rejected by OD-25: an email match is not proof of the same person and would be a cross-tenant leak. |
| C. Global identity, linked by invitation + OTP, one token per tenant | Proposed below. |

## Proposed decision (option C)

1. **Control DB tables** (new):
   - `global_identities` (was `global_staff_identities`): `id`, `phone` (unique, verified), `password_hash` (nullable until first set), `status`. Identifies one person and nothing else.
   - `identity_links`: `identity_id`, `tenant_id`, `tenant_user_id`, `status` (`invited` | `active` | `revoked`), `invited_by`, `accepted_at`. Unique on (`identity_id`, `tenant_id`).
2. **Linking** only by the tenant's invitation: an admin invites a phone number; the invitee proves they hold it with a WhatsApp OTP (decision 2), then accepts. No link without acceptance; a revoked link cuts that tenant off at once and does not touch other tenants.
3. **Sign-in** at the platform level returns the list of active workspaces. Picking one issues a **normal per-tenant token** for that tenant's own `tenant_user`. A token for tenant A is rejected in tenant B (already true; keep a test).
4. **Permissions never cross tenants.** The identity grants nothing; roles stay per tenant.
5. **Workspace switcher** in the top bar calls the platform endpoint for a fresh tenant token; the old token stays valid only for its own tenant.
6. **"My unified schedule"** is read-only: the identity's linked tenants each return their own sessions for that user; nothing is copied between tenants.
7. **Support/audit:** link, accept, revoke and every workspace switch are audited in the control DB. Secrets (OTP, passwords) never enter logs.

## Owner decisions (2026-12-02)

1. **Existing per-tenant passwords keep working.** Linking never disables or replaces a tenant login; nobody is locked out of their account. Users move to the global identity gradually.
2. **OTP goes over WhatsApp only, through an adapter the owner will supply later.** There is no email OTP. The code depends on one interface, `OtpSender::send(string $phone, string $code, array $context): OtpSendResult`, bound in the container by `OTP_DRIVER` (`log` by default; `http` is the slot for the owner's own gateway, configured by `OTP_GATEWAY_URL` / `OTP_GATEWAY_TOKEN`). The platform needs no Meta Business account of its own. Until a gateway is bound, the `log` driver writes the code to the application log **in local/testing only**; in production an unconfigured driver fails closed (no code is issued) and `ProductionConfigCheck` reports it. The existing tenant-level `MessagingChannel` (template messages) is not reused: it is per tenant and built around Meta templates, while this OTP is platform-level.
3. **Visibility: each organization sees only its own link.** No endpoint or screen tells a tenant that the person also belongs to another tenant.
4. **Scope: staff (teachers, assistants, finance, admins), students and parents.** The identity key is therefore the **phone number** (verified by the WhatsApp OTP), not an email. A parent with children in two academies, or a student in two teachers' academies, gets one identity and a workspace list.

### What the wider scope adds

- The linking invitation is addressed to a phone number. Accepting needs the OTP sent to that number; a mismatching number never links.
- Roles stay per tenant. A parent link only exposes the children that tenant's own `parent_students` rows connect to that `tenant_user`; the identity grants nothing.
- AUD-11 (unique phone/email per tenant user) must be resolved first or together: two tenant users with the same phone inside one tenant would make the link ambiguous. Until then a link request for an ambiguous phone is refused.
- The workspace picker and top-bar switcher serve all four experiences; the token issued is the usual per-tenant token for that tenant's own user.

## Phases

1. Control-DB tables and models, `OtpSender` interface with the `log` driver, OTP issue/verify with throttling and expiry (hashed codes, single use).
2. Invitation, acceptance, revoke (tenant side) and audit.
3. Platform sign-in, workspace list, token issue per tenant, switcher UI.
4. Read-only unified schedule (staff).
5. Gateway driver once the owner's service exists.

## Consequences

- New control-DB migrations and a new auth surface (platform sign-in, OTP, workspace token issue). This is a security-sensitive feature and needs its own review, rate limits and tests: cross-tenant token rejection; link without acceptance gives no access; revoke is immediate; OTP brute-force limits.
- No change to existing tenant logins until the owner approves the open questions above.

## Verification required before status moves to Verified

Feature tests for the four security cases above, a `PermissionCatalogIntegrityTest`-style check that the identity routes appear in OpenAPI, and the P7 report.

## Implementation record (2026-12-02)

**Status: IMPLEMENTED + VERIFIED in tests, feature flag closed.** Not production ready until a real OTP gateway is connected and the security review below is done.

| Piece | Where |
|---|---|
| Flag + OTP settings (all empty/closed) | `config/identity.php`, `.env.example` (`IDENTITY_ENABLED=false`, `OTP_DRIVER=log`, `OTP_GATEWAY_URL=`, `OTP_GATEWAY_TOKEN=`) |
| Control-DB tables | `identity_accounts`, `identity_links`, `identity_otps`, `identity_sessions` (migration `2026_12_03_000001`). Named `identity_*` because `global_identities` already exists from M3-001 (students, matched by email/phone). |
| OTP adapter | `OtpSender` (interface), `LogOtpSender` (local/testing only; refuses elsewhere), `HttpOtpSender` (the slot for the owner's gateway; empty = nothing sent). Bound in `AppServiceProvider` by `OTP_DRIVER`. |
| OTP rules | 6 digits, 5 min, 5 guesses, single use, 60 s resend cooldown, keyed-hash storage, throttles `identity-otp` / `identity-verify`. Undeliverable code = 503 and the code is voided. |
| Platform API (no tenant header) | `POST /identity/otp/request`, `/otp/verify`; with an identity session: `GET /identity/invitations`, `POST …/{id}/accept`, `…/decline`, `GET /identity/workspaces`, `POST /identity/workspaces/{linkId}/token`, `GET /identity/schedule`, `POST /identity/logout` |
| Tenant API (own tenant only, `users.update`) | `GET/POST /identity/links`, `DELETE /identity/links/{id}` |
| Middleware | `identity.enabled` (404 while closed), `identity.auth` (identity session only; opens no tenant route) |
| Web | `/workspaces` (sign in, invitations, workspaces, unified schedule), "تبديل المؤسسة" in the user menu, `IdentityLinkPanel` on `/admin/users/[id]`. Both appear only when `GET /public/config` says `identity_enabled`. |
| Tests | `GlobalIdentityWorkspaceTest` (9): closed by default; token A rejected in B; link without acceptance gives no access; revoke is immediate and local; each organization sees only its own links; OTP single use, expiry, guess limit, resend cooldown; unconfigured gateway issues no usable code; ambiguous/missing phone refused; changed phone breaks the link; staff + student schedule merge; student and parent personas. |

**How to turn it on later:** connect the gateway (`OTP_DRIVER=http`, `OTP_GATEWAY_URL`, `OTP_GATEWAY_TOKEN`), adjust `HttpOtpSender` to the service's request format, run `php artisan lms:config:check` (it fails if the flag is on without a gateway), then set `IDENTITY_ENABLED=true`.

**Remaining before PRODUCTION_READY:** a real gateway driver and its tests; AUD-11 as a database constraint (today the invite refuses an ambiguous phone in code); the parent personas' own schedule (only staff and students have one); a security review of the new auth surface.

**Finding G-13 — fixed (owner decision 2026-12-02):** the older M3-001 code linked a student to a `global_identities` row by matching email or phone. That is removed: `UserManagementService` now creates an identity per student without reuse, and `StudentUnifiedOverviewController` only reads links that already exist (it also looks them up by the student id, which is what the service stores). From now on a link between organizations exists only through the invitation + OTP flow above. Links created earlier by matching are left in place; the owner may review or purge them. Test: `UserManagementApiTest::test_creating_a_student_never_links_to_an_identity_that_only_shares_the_phone`.
