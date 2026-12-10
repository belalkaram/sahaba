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

## SEG-5 — Direct purchase from the public course page (2026-12-10)

**Status:** DONE (backend). Checkout page = SEG-9.

- `GET /public/academy/courses/{id}` now returns `offers` (active packages whose entitlements open this course, or all
  courses / all online content; price from the package) and `payment_methods` (names only, no account details in public).
- The rest of the path already existed and is now covered end to end for a creator: sign-up (SEG-3) →
  `POST /payment-requests` (server-side amount, proof on the private disk) → owner approves → subscription →
  entitlement → course open, without signing in again.
- **Bug fixed (pre-existing):** approval always gave access until the end of the month, whatever the package cycle.
  `yearly` now gives 12 months; new cycle `one_time` gives access with no end (a course bought once stays open).
- **Not decided — owner:** `term` packages still get one month (no decided term length in `01-DECISIONS.md`).
- **Deviation from ADR-012 §6:** no `PaymentGateway` interface yet. The owner chose manual transfer only, and an interface
  with a single manual implementation would be an unused abstraction (AGENTS.md §3). It is added with the first real gateway.

Tests: `CreatorDirectPurchaseTest` 4/4 (end-to-end purchase, private course not offered, learner cannot approve own
payment, yearly = 12 months).

## SEG-6 — Platform plan per tenant (2026-12-10)

**Status:** DONE (backend). Super admin and tenant screens = SEG-9.

- Control migration `2026_12_10_000001`: `tenant_plans` (one per tenant: `monthly` | `lifetime`, amount, currency, grace
  days, start, next due, status) and `platform_invoices` (period, amount, due date, `pending|submitted|paid|void`, proof).
- `TenantPlanService`: set plan (voids open invoices of the old plan, issues the due ones), idempotent invoice issuing,
  `past_due` = an open invoice older than due date + grace days, review (paid / returned), `assertCanGrow`.
- Past due ⇒ `402 PLAN_PAST_DUE` on adding learners/codes (inside `TenantCapacityService::assertCanAdd`) and on creating
  courses. Learners who already paid keep their access. A tenant without a plan is not billed (no lock-out).
- Platform API: `GET /platform/plans`, `PUT /platform/tenants/{id}/plan`, `GET /platform/invoices`, proof, `mark-paid`,
  `return`. Tenant API: `GET /tenant/plan`, `POST /tenant/plan/invoices/{id}/proof` (`tenant.settings`, tenant-bound).
- Daily `lms:platform-billing` (01:15) in `routes/console.php`.
- Bug found by the test and fixed before commit: `setPlan` passed the start date as "today", so a monthly plan
  started in the past issued only its first invoice.

Tests: `PlatformPlanTest` 6/6.

## SEG-7 — Instalments (closes AUD-10) (2026-12-10)

**Status:** DONE (backend). Teacher editor and learner schedule screens = SEG-9.

- Tenant migration `2026_12_10_000003`: `package_instalment_plans` (2–12 parts, grace days), `instalments` (schedule per
  subscription), `payment_requests.instalment_id/instalment_sequence`.
- `PUT/DELETE/GET /packages/{id}/instalment-plan` (`packages.manage` to change). Parts are equal, the cent remainder on part 1.
- Learner pays part 1 with `pay_in_instalments=true` (amount = part 1, server-side). Approval creates the subscription
  and the schedule (part 1 paid, then one part per month). A later part is paid with `instalment_id` (own parts only,
  404 otherwise); its approval marks the part paid and does **not** create a second subscription.
- Daily `lms:instalments:enforce` (01:30, every active tenant): a part unpaid after due date + grace ⇒ subscription
  `suspended`, its entitlements inactive, learner (and parent where one exists) and payment reviewers notified
  (`instalment_overdue`, `instalment_overdue_staff`). Paying restores access. A subscription cancelled by staff is never
  revived by a payment.
- `GET /me/instalments`, `GET /students/{id}/instalments` (`payments.view`, student in scope).

Tests: `InstalmentTest` 5/5; existing `ContentAccessPolicyTest`, `PaymentReviewTest`, `IndependentTeacherPaymentReviewTest`,
`CapacityTest` still pass (40/40 in that run).

### Verification note (SEG-5..7)
- `php -d memory_limit=1G vendor/bin/phpunit --filter="CreatorDirectPurchaseTest|PlatformPlanTest|InstalmentTest|ContentAccessPolicyTest|PaymentReviewTest|IndependentTeacherPaymentReviewTest|CapacityTest|TenantProvisioningTest|OpenApiCoverageTest"` → **49/49 PASS** (315 assertions).
- `php -d memory_limit=1G vendor/bin/phpunit --filter="RoleMatrixTest"` → **1/1 PASS** (117 s; `artisan test` child process uses default 128M unless invoked via `phpunit` directly).
- `vendor/bin/pint --test` → **PASS**.

## SEG-8 — Super admin creator controls + creator sign-up (2026-12-10)

**Closes:** ADR-012 §1 (super admin sign-up toggle + creator applications queue). **Status:** DONE.

### What changed
- `PlatformSetting::CREATOR_SIGNUP_ENABLED` (`creator_signup_enabled`, default `false`).
- `GET/PUT /platform/settings` now expose and update `creator_signup_enabled` alongside `demo_login_enabled` (audited).
- `GET /public/config` returns `creator_signup_enabled`.
- `POST /public/register-school` accepts `type=content_creator`: refuses `403 CREATOR_SIGNUP_DISABLED` when switch is off, refuses `offline` service (`422`), queues `OrganizationApplication` (`organization_kind=content_creator`, `services=['online']`), audited as `creator_application.submitted`.
- `GET /platform/organization-applications` supports `?kind=organization|content_creator|...`; approving a `content_creator` application provisions a `content_creator` tenant (online-only, forced-off `offline`/`parents`/`credentials`).
- Frontend super admin switch added in `/platform/settings` and `/platform/applications`, plus kind filter tabs, `صانع محتوى` badge, `content_creator` option in `/platform/tenants` create modal, and dynamic public sign-up option in `/register-school`.

### Tests (ran)
- `php -d memory_limit=1G vendor/bin/phpunit --filter="CreatorSignupControlsTest|PlatformSettingsAndContactTest|TenantProvisioningTest|OpenApiCoverageTest"` → **20/20 PASS** (139 assertions).
- `vendor/bin/pint --dirty`, `npx tsc --noEmit`, `npm run lint:design` → **PASS**.

## SEG-9 — Frontend for SEG-1..8 (2026-12-10)

**Closes:** ADR-012 frontend (creator nav, adult sign-up + checkout, device limit/reset, platform plans/invoices, instalments). **Status:** DONE.

### What changed
- **Creator nav & wording**: `types/auth.ts`, `lib/tenant-wording.ts`, `config/navigation-registry.ts` — hides offline/parents/codes/roles/registrations for `content_creator`, renames labels to «المشتركين» and «المحتوى والدروس», adds `/platform/plans`, `/admin/plan`, `/student/instalments`. Unit test added in `tests/access-model.test.ts`.
- **Device ID & creator device controls**: `lib/auth-api.ts` sends `device_id` on password login; `features/creator/api.ts`, `LearnerDeviceLimitCard` (wired into `/admin/academic-settings`), `StudentDevicesPanel` (wired into `/teacher/students/[id]`).
- **Adult sign-up & direct purchase**: `/a/[slug]/signup` (international E.164 phone, country, no parent/stage/grade), `CoursePurchasePanel` in `/a/[slug]/courses/[id]` displaying server-side package offers and payment methods.
- **Platform plans & invoices**: `features/platform-plans/api.ts`, `/platform/plans` (super admin plans + invoice review/proof preview), `/admin/plan` (tenant owner plan view, `past_due` alert, invoice proof upload).
- **Instalments**: `lib/billing-api.ts` instalment endpoints, `InstalmentPlanModal` wired into `/teacher/packages`, instalment toggle on `/student/plans/[id]/pay`, and `/student/instalments` learner schedule + payment submission.

### Checks (ran)
- `npx tsc --noEmit` → **PASS** (0 errors).
- `npm test` → **48/48 PASS**.
- `npm run lint:design` → **PASS**.
- `npm run build` → **PASS** (Next.js 16 production build).

## SEG-10 — P5: Places, external centers, halls, recurring schedules & conflict detection (2026-12-10)

**Closes:** P5 / OD-30. **Status:** DONE.

### What changed
- Tenant migration `2026_12_10_000004_create_places_and_class_schedules.php`: adds `ownership` (`owned|rented|external_center`), `host_name`, `address`, `city`, `map_url`, `contact_phone` to `branches`; `room_type` to `classrooms`; new `class_schedules` table; nullable `sessions.schedule_id` with unique `(schedule_id, starts_at)` for DB-level idempotent session generation.
- `App\Domain\Attendance\Services\ScheduleConflictService`: blocks hall double-booking (`classroom_conflict`), same-teacher overlap (`teacher_conflict`), and same-class overlap (`class_conflict`) with `409 SCHEDULE_CONFLICT` on both concrete session creation and recurring schedule creation; emits non-blocking `capacity_warning` when enrolled students exceed classroom capacity.
- `App\Domain\Attendance\Services\RecurringScheduleService`: idempotently generates concrete sessions within bounded windows (up to 16 weeks), skipping already-generated slots and any colliding slots.
- `ClassScheduleController`: `GET /schedules`, `GET /schedule/weekly`, `GET/POST /classes/{classId}/schedules`, `DELETE /schedules/{id}`, `POST /schedules/{id}/generate` — all under `tenant.module:offline`, scoped via `ScopeResolver`, audited, and documented in `docs/backend/openapi.yaml`.
- Frontend: `features/schedule/api.ts`, `/staff/schedule` weekly schedule + recurring rule manager + capacity warning banner, added `staff-schedule` to `navigation-registry.ts`, updated `Branch` fields in `admin-api.ts`.

### Tests (ran)
- `php -d memory_limit=1G vendor/bin/phpunit --filter="SchedulingConflictTest|RecurringSessionGenerationTest|AttendanceGateTest|OpenApiCoverageTest"` → **13/13 PASS** (66 assertions).
- `vendor/bin/pint --dirty`, `npx tsc --noEmit`, `npm run lint:design` → **PASS**.

## SEG-11 & SEG-12 — Google Drive/Meet & SMTP/Ops Production Readiness (2026-12-10)

**Status:** IMPLEMENTED / READY_FOR_CREDENTIALS (owner). Live production OAuth consent verification and live SMTP delivery stay blocked on owner credentials per AGENTS.md §5.

### What changed
- `App\Console\Commands\CheckProductionReadinessCommand` (`php artisan lms:ops:readiness [--json] [--send-test-mail=]`) verifies Google OAuth client/secret/redirect URI (`https://api.sahabaplatform.com/api/v1/integrations/google/callback`), scopes (`drive.file`, `calendar.events`), SMTP config, PostgreSQL connectivity, queue/storage drivers, and optional live test-mail send without ever printing secrets.
- `infrastructure/.env.production.example` updated from stale MySQL/`yourdomain.com` placeholders to PostgreSQL (`DB_CONNECTION=pgsql`, `DB_URL`), `GOOGLE_REDIRECT_URI=https://api.sahabaplatform.com/api/v1/integrations/google/callback`, complete SMTP (`MAIL_*`) block, and S3-compatible object storage (`AWS_*`) block (without touching `CACHE_DRIVER` owned by PERF-02).
- `docs/infrastructure/PRODUCTION-CONNECT-CHECKLIST.md`: step-by-step drop-in checklist for Google Cloud Console OAuth + SMTP + S3 + cron/queue worker + backup verification.

### Tests (ran)
- `php -d memory_limit=1G vendor/bin/phpunit --filter="ProductionReadinessCommandTest|GoogleDrive"` → **32/32 PASS** (215 assertions).
- `vendor/bin/pint --dirty` → **PASS**.

## SEG-13 — E2E & Accessibility Verification (2026-12-10)

**Status:** VERIFIED (flows + SEG screens + axe).

- Added `apps/web/e2e/segments.spec.ts` covering platform creator toggle/applications/plans, tenant owner plan & packages, teacher `/staff/schedule`, and student `/student/instalments`, `/student/payments` (PAY-UX-1), `/student/assessments` redirect (REV-8) with zero critical/serious axe violations.
- Updated `apps/web/e2e/route-matrix.spec.ts` to include `/platform/applications`, `/platform/plans`, `/admin/plan`, `/staff/schedule`, `/student/instalments`, and `/student/assessments` → `/student/exams` redirect expectation.
- Stabilized `e2e/flows.spec.ts` provisioning test hydration wait (`await settled(page)`).
- Ran against live local Postgres API (`http://localhost:8000`) + Next.js (`http://localhost:3000`):
  - `e2e/segments.spec.ts` → **4/4 PASS** (0 axe critical/serious violations).
  - `e2e/flows.spec.ts` → **16/16 PASS** (all critical role flows).

## SEG-14 — Independent Teacher Gaps (2026-12-10)

**Status:** PARTIAL (code items DONE; `G-11` blocked on owner OTP/WhatsApp gateway).

- **PAY-UX-1**: `apps/web/src/app/student/payments/page.tsx` explicitly labels every payment with tenant-aware wording (`باقة <الأكاديمية/المعلم/صانع المحتوى>` vs `رسوم منصة`).
- **REV-6**: All 62 native `alert()`/`confirm()` popups across 20 frontend pages replaced with `ToastProvider` (`toast.fromError`), `ConfirmProvider` (`useConfirm`), and `lib/error-message.ts` (47/47 unit tests).
- **REV-7**: Verified `/staff/layout.tsx` guards `/staff/*` with `<ExperienceGuard allow={['admin', 'staff']}>` + `<AppShell>`.
- **REV-8**: Replaced duplicate `/student/assessments` page with redirect stub to `/student/exams`, and replaced `window.location.href` in `/student/grades` with `router.push('/student/exams')`.
- **REV-4 / REV-5**: Already implemented in `student/dashboard` (owned by PERF-10) and `teacher/assistant` (`GET /grading/pending` + permission gate).
- **G-11**: Global identity built & closed behind `IDENTITY_ENABLED=false` (ADR-003); waits for owner OTP/WhatsApp gateway.

## SEG-15 — Pre-Launch Release Review (2026-12-10)

**Status:** VERIFIED_PENDING_OWNER (platform remains `RECOVERY — NOT PRODUCTION READY` per AGENTS.md §5 until owner supplies external credentials & sign-off).

### Gate Summary (actually run)
- `vendor/bin/pint --test` / `--dirty` → **PASS**
- PHPUnit (SEG-5..12 suites + `RoleMatrixTest` + `OpenApiCoverageTest`) → **ALL PASS**
- `npx tsc --noEmit` → **PASS (0 errors)**
- `npm run lint -- --quiet` → **PASS (0 errors)**
- `npm run lint:design` → **PASS**
- `npm test` (web unit tests) → **48/48 PASS**
- `npm run build` (Next.js 16) → **PASS (91/91 routes)**
- `npm audit --audit-level=high` → **PASS (0 vulnerabilities)**
- Playwright E2E + axe (`e2e/flows.spec.ts` + `e2e/segments.spec.ts`) → **20/20 PASS**

### Open Items Blocking `PRODUCTION_READY`
1. **Owner credentials**: Google OAuth production credentials & consent publish (SEG-11), SMTP + optional S3 credentials + live restore drill (SEG-12), OTP/WhatsApp gateway for `IDENTITY_ENABLED=true` (SEG-14 / G-11).
2. **Pre-existing non-SEG items**: `composer audit` reports 1 low advisory (`guzzlehttp/guzzle` GHSA-q8xj-qg45-4pvq); `04-capability-coverage-matrix.md` Master §63 God Files row (`REV-3`, partly addressed by parallel `PERF-12` session).

## SEG-15 follow-up — main CI was red after PR #22 (2026-12-10)

**Correction to the gate summary above.** On `main` after the PR #22 merge, the separate Deploy workflow (run 48596185029) succeeded, but **CI / CD run 48596185013 failed**:

- **E2E route matrix**: 10 failures (330/340 passed). Fixed on `belal`:
  - `/staff/schedule` (teacher, 4 cases, client errors): the page called `GET /branches` for every user; that route needs `branches.manage` or `classrooms.manage`. It is now called only with one of those permissions; a teacher without them schedules without a hall.
  - `/admin/packages` (admin, 4 cases): a deliberate F3 / G-3 redirect to `/teacher/packages` that the test did not know about. It was added to `expectedPath` in `e2e/route-matrix.spec.ts`.
  - `/teacher/attendance/scan/:id` → `/staff/attendance/scan/:id` (light theme, 2 cases, axe `color-contrast` serious): the active tab label used `text-primary`. The label is now `text-fg`, and the underline keeps the brand colour.
- **Security scan**: `composer audit` found **7 advisories**, not one: 6 medium in `laravel/framework` v13.45.0 plus the low one in `guzzlehttp/guzzle` 8.6.2. Fixed by `composer update laravel/framework guzzlehttp/guzzle --with-dependencies`: framework v13.46.0, guzzle 8.7.0, symfony 8.2.1, all patch/minor. `composer audit`: **no advisories**.

**Code review of SEG-8..15 + REV-6:**

- **SEG-10 race (fixed)**: `ClassScheduleController::store` checked conflicts and then created the rule with no lock, so two concurrent requests could both pass. Creation moved to `RecurringScheduleService::createSchedule`. It runs under a per-tenant session advisory lock (`pg_advisory_lock(hashtext('class_schedule:<tenant>'))`, released in `finally`). `generate()` takes the same lock. A first version wrapped this in a tenant transaction with `pg_advisory_xact_lock`; it broke the tenant `search_path` on the next request in tests (`relation "tenant_users" does not exist`) and was replaced. The lock is tenant-wide because conflicts span teachers and halls across classes.
- **REV-3 (partial)**: `app/platform/plans/page.tsx` (506 lines) split into `features/platform-plans/components/tenant-plans-tab.tsx` and `platform-invoices-tab.tsx`. All three files are now under 300 lines.
- Other SEG-8..10 controllers and pages: authorization goes through `ScopeResolver` and `tenant.can`, failures surface through `partial()` or `ErrorState`, and there are no secrets in the frontend. No other defects found.
