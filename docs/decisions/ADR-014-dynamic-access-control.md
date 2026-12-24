# ADR-014 — Dynamic Control of Modules, Pages and Staff Permissions

**Status:** Accepted (owner, 2026-12-24)
**Date:** 2026-12-24
**Related:** extends ADR-001; ADR-002b (tenant types); OD-57..OD-61; amends OD-24 and OD-36; plan `docs/plans/2026-12-24-dynamic-access-control-plan.md`

## Context
ADR-001 gives four checks: plane, module, permission, scope. Modules can be switched per tenant and roles can be
customised. Missing: closing a single page, knowing what depends on it, separate add / edit / delete permissions,
an exception for one staff member, and platform-managed role templates that survive a deploy. The owner wants to
control all of this from the super admin console, for every portal, with no added load.

## Decision
1. **Definition in code, state in the database.** Pages, their API routes, permissions and dependencies live in one
   registry file, `config/access_registry.php`; the web's TypeScript copy is generated from it. The database stores only
   state: open or closed, label, order, message, and who has what. A database row can never create a permission.
2. **Decision order; the first refusal ends the check:** identity and active tenant → module allowed for the tenant type →
   module on → page open → permission within the tenant's ceiling → page not hidden from this user → permission
   (roles plus personal override) → scope. A platform-wide closure wins over everything; otherwise the most specific of
   tenant type and tenant applies. A personal denial wins over any role.
3. **Routes belong to pages.** A write follows the page that owns it. A shared read stays available while at least one
   page that uses it is open to the user. An unmapped route fails CI.
4. **Dependencies are explicit:** `requires` (cannot work without) and `enhances` (loses a part). Every change goes
   through preview → apply with a version check (409 on conflict), is audited with a reason, and can be reverted.
5. **Some pages can never be closed:** sign-in, each portal's home, own profile, legal pages, the owner's roles screen and
   the control console itself. A server-only command resets a tenant's policy in an emergency.
6. **Storage.** Control DB: `tenant_features` (unchanged, the only source of module state), `access_policies`,
   `access_policy_changes`, `platform_role_templates`, `platform_roles.permissions`. Tenant DB: `roles.hidden_pages`,
   `tenant_users.access_override`. Only exceptions to the default are stored.
7. **No extra queries.** Policies and overrides are read inside the two existing `PostgresFastPath` queries. The decision
   is not cached, so a withdrawn permission stops at the next request. Responses carry `X-Access-Version`; the web
   reloads `/auth/me` once when it changes.
8. **Built-in roles are read-only for tenants** (copy, then edit). The super admin edits their templates, and
   `lms:sync-roles` reads the templates, so a deploy no longer resets them.
9. **Rollout** through `ACCESS_GATE_MODE=off|report|enforce`; report mode first.

## Alternatives considered
- **Page definitions in the database** — a changed row could grant access; pages need code anyway.
- **Caching decisions in Redis** — stale permissions after a withdrawal, and production does not require Redis yet.
- **A role per exception** — roles multiply and become unreadable.
- **Hiding pages in the web only** — not a security boundary.

## Consequences
- **Migration / data:** new tables and one new column. Splitting broad permissions gives each holder every permission
  derived from the old one, so nobody gains or loses access.
- **Security:** the related items of the security plan must be closed before the console (DAC-5) and the staff screen
  (DAC-7) go live.
- **Frontend:** one page guard for all portals; name-based rules leave `navigation-registry.ts`.
- **Limit:** a brand-new page still needs a developer.
- **Tests:** route coverage, unchanged query count, dependency cycles, link check, privilege escalation, tenant isolation,
  effective permissions identical before and after the split.

## Changes made while building (2026-12-24)
- Personal exceptions are one JSON column on `tenant_users`, not a table: they are read with the user row, so they cost no
  query and no join. An owner has none, and they can expire.
- Platform permissions are defined in `config/platform_authorization.php`, with an optional list per role in
  `platform_roles.permissions`. A table would have let a database row define a permission, against point 1.
- A role template stores only its differences from the code (`name => scope | null`), so a permission added in code later
  still reaches a customised role.
- `student.grades` needs one of `assessment` or `offline` (`any_module`), because results come from either.
- The console needs a named platform account; saving also needs the password typed in the last 15 minutes.

- One place for modules (OD-68): the modules window of `/platform/tenants` and its routes `PUT /tenants/{id}/modules` and
  `GET /platform/modules` were removed. The window saved without a preview, reason, password or history, and showed a
  module as on while the platform or the account type closed it. `/platform/access?tenant=<id>` opens one academy.
  Choosing the services of a new academy is unchanged, and stored settings were not touched.

## Implementation tasks
DAC-0 to DAC-9 in `prompts/recovery/03-PROGRESS-TRACKER.md`.
