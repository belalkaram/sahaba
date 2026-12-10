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

## SEG-3 — Adult learner profile and sign-up (2026-12-10)

**Status:** DONE (backend). Sign-up page = SEG-9.

- `App\Support\Phone\InternationalPhone`: E.164 (`+` and 8–15 digits), Arabic digits and `00` prefix accepted.
- Tenant migration `2026_12_10_000001`: `students.country` (ISO alpha-2, nullable).
- `POST /public/learners/signup` (`LearnerSignupController` + `LearnerSignupService`): only for tenants whose type has
  `learner_profile=adult`, active and accepting registrations; tenant from host/header; throttled 10/min; no review step;
  goes through `createStudent` (unique email/phone, seat quota, parent refused); returns a token. The account has no
  content until a purchase (SEG-5).
- `createStudent` accepts a null actor (self sign-up, audited as `self_signup`).

Tests ran: `LearnerSignupTest` 7/7; `OpenApiCoverageTest`, `UserManagementApiTest`, `StudentRegistrationTest` 21/21.

## SEG-4 — Device limit chosen by the creator (2026-12-10)

**Status:** DONE (backend). Frontend must send a stable `device_id` on login/sign-up for creator tenants (SEG-9).

- Tenant migration `2026_12_10_000002`: `learner_devices` (user, device_id, user agent, first/last seen; unique per user+device).
- `LearnerDeviceGuard` (limit 1–5 from `TenantSetting::LEARNER_DEVICE_LIMIT`, default 2; row lock on the user so two
  new devices cannot both pass) and `LearnerDeviceCheck` (HTTP step) used by password login and learner sign-up.
  Applies only to students of tenants with `learner_profile=adult`; school tenants keep codes (OD-38) untouched.
- `GET/PUT /tenant/learner-access` (`tenant.settings`, 422 `NOT_APPLICABLE` for school tenants, audited).
- `GET/DELETE /students/{id}/devices` (`students.view` / `students.update` in scope, audited). **Security fix during the
  task:** the student role has `students.update` at `self` scope, so the first version let a learner reset their own
  devices (defeats the limit); now refused with 403, covered by `test_learner_cannot_read_or_reset_devices`.

Tests ran: `LearnerDeviceLimitTest|LearnerSignupTest|AuthMeContractTest|CredentialLoginTest|LoginTest` → 19/19; `OpenApiCoverageTest` 1/1.
