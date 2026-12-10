# SEG — Segments program report (ADR-012)

## SEG-1 — `content_creator` tenant type (2026-12-10)

**Closes:** ADR-012 §1. **Status:** DONE (backend). Frontend labels/nav for creators = SEG-9.

### What changed
- `config/tenant_profiles.php`: third type `content_creator` (roles owner/assistant/student, owner reviews payments,
  online only, forced-off modules `offline`, `parents`, `credentials`, `parent_required=false`, `learner_profile=adult`).
  The two existing types now state `allowed_services`, `forced_disabled_modules`, `parent_required=true`, `learner_profile=school`.
- `App\Tenancy\TenantProfile`: one reader for those keys (unknown type ⇒ strictest rules).
- Provisioning: services checked against the type, forced-off modules removed, creator owner gets a `teacher` staff profile.
- Platform API: `type=content_creator` accepted; offline service ⇒ 422; enabling a forced-off module ⇒ 422;
  changing a type into/out of creator and `convert-to-organization` for a creator ⇒ 422 `TYPE_CONVERSION_NOT_SUPPORTED`.
- `/auth/me` → `tenant.profile` = `{parent_required, learner_profile, labels}`.
- Public directory accepts `type=content_creator`.

### Tests (ran)
`php artisan test --filter='ContentCreatorTenantTest|TenantTypeProfileTest|TenantServiceModulesTest|AuthMeContractTest'`
→ ContentCreatorTenantTest 6/6 pass; the other three classes pass (25 tests total before the assertion fix, 22 pass + the 3
creator cases fixed and re-run 6/6).

### Discovered
- `apps/api/AGENTS.md` asks to install `laravel/boost`; not done (new dependency, outside this task).
- `docs/project-management/changelog.md` has uncommitted edits from another session; the changelog entry for SEG
  is added once that work is committed, to avoid committing someone else's changes.

## SEG-2 — Parent required per tenant type (2026-12-10)

**Status:** DONE. Amends OD-33 per ADR-012 §2.

- `UserManagementService::createStudent`, `StudentController::store`, `StudentImportService`: parent required when
  `TenantProfile::parentRequired(type)` (school tenants, unchanged); for `content_creator` parent fields are refused
  (422 / failed CSV row), never stored.
- Self-registration (`/public/registration`) is the school form; creators get their own adult form in SEG-3.

Tests ran: `php artisan test --filter='CreatorParentOptionalTest|ParentLinkRequiredTest|StudentImportTest|UserManagementApiTest'` → 23/23 pass.
