# Phase Report — PERF-07 Dashboard summary endpoints (admin, teacher)

**Date:** 2026-12-10
**Status:** VERIFIED (PR open, not merged)
**Session scope:** PERF-07 (`docs/audit/2026-12-10-performance/README.md` § PERF-07)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-07 | PERF-07 | VERIFIED | `apps/api/tests/Feature/DashboardSummaryTest.php` (9 tests), `apps/web/tests/dashboard-summary.test.ts` |

## 2. What changed

### Design: one `GET /dashboard/summary` with permission-gated sections

Chosen over role-specific endpoints (`/admin/dashboard`, `/teacher/dashboard`) because:

- Authorization in this system is permission + scope, not role. Custom roles (R-roles editor) and branch managers,
  assistants and finance get the right numbers without new endpoints; a role-named endpoint would need its own
  rules for every new role.
- A section is defined once and reused by every dashboard (students count is the same query for admin and teacher;
  only the scope differs).
- Growth: a new section = one class implementing `DashboardSection` + one line in `DashboardSectionRegistry`. The
  service, controller and route do not change, so no God class forms.
- `?sections=` lets each page ask only for what it renders (teacher does not compute revenue, admin does not
  compute grading). Unknown keys → 422.

### Backend

- `app/Domain/Dashboard/Contracts/DashboardSection.php` — section contract: key, module, permissions (any-of), compute.
- `app/Domain/Dashboard/Support/StaffPermission.php` — same gate as `tenant.can:` (AbacEngine: RBAC + ABAC) plus
  "scope is not a learner scope" (`self`/`linked` never yields staff counts).
- `app/Domain/Dashboard/Services/DashboardSectionRegistry.php` — ordered list of sections.
- `app/Domain/Dashboard/Services/DashboardSummaryService.php` — for each requested section: module enabled? permission
  held? → compute; otherwise omit.
- `app/Domain/Dashboard/Sections/*` — one class per section, SQL aggregates:

| Section | Permission (existing) | Module | Scope (same as) | Fields |
|---|---|---|---|---|
| `students` | `students.view` | core | `ScopeResolver::scopeStudents` (`GET /students`) | total, active |
| `courses` | `courses.view` | online | `ScopeResolver::scopeCourses` (`GET /courses`) | total, published |
| `payments` | `payments.view` | billing | `PaymentReviewScope::restrict` (`GET /payment-requests`, PAY-REV-2) | pending_count/amount, approved_count/amount |
| `packages` | `packages.view` | billing | active packages (`GET /packages`) | active_count, items ≤ 4 (id, name, price, currency, billing_cycle, status) |
| `sessions` | `sessions.view` | offline | `ScopeResolver::scopeSessions` (`GET /sessions`) | total |
| `upcoming_sessions` | `sessions.view` | offline | `ScopeResolver::scopeSessions` | items ≤ 5: in progress, then scheduled from start of today, soonest first (id, title, class_name, classroom_name, starts_at, status) |
| `grading` | `assignments.grade` or `exams.grade` | assessment | `scopeCourses` per permission (`GET /grading/pending`) | pending_count, pending_submissions, pending_attempts |

No new permission was added: every section reuses the permission that already guards its list endpoint.

- `app/Http/Controllers/Api/Dashboard/DashboardSummaryController.php` — thin: validates `sections`, calls the service.
- `routes/api.php` — `GET /dashboard/summary` inside `tenant` + `tenant.auth` (no route-level `tenant.can`; the gate
  is per section).
- `docs/backend/openapi.yaml` — hand-written entry with the full response schema and the per-section permissions.

### Frontend

- `apps/web/src/features/dashboard/api/dashboard-api.ts` — typed client.
- `apps/web/src/features/dashboard/hooks/use-dashboard-summary.ts` — `loading | ready | error` + retry; no `.catch(() => [])`.
- `apps/web/src/features/dashboard/lib/summary-view.ts` — pure helpers (absent section → «—» / «غير متاح لحسابك», never 0; schedule mapping).
- `apps/web/src/features/dashboard/components/{admin-kpi-grid,pending-payments-alert,active-packages-card,dashboard-summary-error}.tsx`.
- `apps/web/src/app/admin/page.tsx` — one summary request + the unchanged audit-log request (403-tolerant `partial` as before). Same cards and texts; page 377 → 258 lines.
- `apps/web/src/app/teacher/dashboard/page.tsx` — one summary request; no client-side `has()` gating (the server decides).
- `apps/web/src/features/teacher-dashboard/components/teacher-kpi-grid.tsx` — takes the summary sections.
- `apps/web/src/features/teacher-dashboard/components/today-sessions-card.tsx` — real fields only (removed the hard-coded «قاعة افتراضية / فعلية» room, the `enrolledCount: 0` and the «مقرر» / class-id fallback that were never real data); unavailable state.

No migrations.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf07 php artisan test --filter='DashboardSummaryTest|OpenApiCoverageTest'  → 10 passed (63 assertions)
apps/api> DB_DATABASE=lms_test_perf07 php artisan test   → see PR body (full suite result)
apps/api> vendor/bin/pint --test <changed files>          → passed
apps/web> npx tsc --noEmit                                → 0 errors
apps/web> npm run lint                                    → 0 errors (187 warnings, none in changed files)
apps/web> npm test                                        → 43 passed (incl. the new dashboard-summary tests)
apps/web> npx next build --webpack                        → success
```

`npm run build` (Turbopack) could not run in this git worktree: `node_modules` is a junction to the main checkout,
outside Turbopack's workspace root. The same build with `--webpack` succeeded. Not a code issue; CI builds normally.

## 4. Behavior verified

- Before: admin dashboard downloaded every student (with user, parents, enrollments), every course with every lesson
  (incl. `content`), every payment request, every session and all packages — 6 requests, size O(tenant). Teacher
  dashboard: 5 parallel full lists + up to 3 sequential `GET /classes/{id}/sessions`; "upcoming sessions" were the
  latest sessions of the first 3 classes, with no date filter.
- After: admin = 2 requests (summary + audit log), teacher = 1 request. Response is a few counters plus ≤ 4 packages and
  ≤ 5 sessions. DB queries per summary are constant w.r.t. row count.
- Tests (`DashboardSummaryTest`, real catalog roles via `RoleSynchronizer`):
  - `test_center_admin_gets_every_section_with_tenant_wide_numbers`
  - `test_teacher_counts_only_their_own_scope_never_another_teachers_data` (teacher B's students, payments, sessions, grading exist and are not counted; teacher B sees exactly the other half)
  - `test_assistant_without_assignments_or_delegation_counts_nothing_but_sees_its_sections`
  - `test_a_role_only_gets_the_sections_its_permissions_cover` (finance: students/payments/packages only; student: learner scopes yield nothing except the active packages list, which the catalog already lets students see)
  - `test_sections_filter_returns_only_the_requested_sections_and_rejects_unknown_keys`
  - `test_a_disabled_module_drops_its_sections`
  - `test_unauthenticated_request_is_rejected` (no token, invalid token → 401)
  - `test_another_tenants_data_is_never_counted_and_its_token_does_not_cross`
  - `test_query_count_does_not_grow_with_the_number_of_rows` (admin and teacher; +15 students, sessions, payments, courses, submissions → identical query count)

## 5. Not done / limitations

- Not verified in a browser against a running API (no dev server run in this session); verified by types, build,
  unit tests and API feature tests.
- `PaymentReviewScope::restrict` (reused unchanged so the scope is identical to the list) loads all packages with
  entitlements and runs one course lookup per course-bound package for `own`/`assigned` scopes: the teacher's payment
  section costs O(packages) queries, not O(payments). Packages are few; left as is.
- Amounts are summed across currencies as stored (same as the old client-side sum).
- "Today" uses the API server's timezone (`now()->startOfDay()`).

## 6. Discovered (new issues, not fixed)

Remaining pages that still call the legacy full-list endpoints without paging (default unchanged by design):

- `GET /students`: `app/teacher/analytics`, `app/teacher/attendance`, `app/teacher/classes/[id]`, `app/teacher/credentials`, `features/reports/staff-reports-page.tsx`.
- `GET /courses` (with every lesson incl. `content`): `app/parent/children/[id]`, `app/student/{assessments,assignments,courses,dashboard,exams}`, `app/teacher/{assistant,courses,grading,media,meetings}`, `features/reports/staff-reports-page.tsx`.
- `GET /payment-requests`: `app/student/payments`, `app/teacher/payments`.
- `GET /sessions` / `GET /classes/{id}/sessions`: `app/teacher/assistant`, `app/teacher/sessions`, `app/teacher/attendance`, `app/student/dashboard` (one request per class).
- `GET /grading/pending` is gated by `exams.grade` only, while the teacher dashboard used it for `assignments.grade` holders too; the summary's `grading` section counts each part under its own permission.
- `PendingTasksCard` renders an empty card body when no task is available (e.g. a custom role with neither payments nor grading).

## 7. Decisions needed

- None blocking. Optional: should the summary also serve the student/parent dashboards (learner scopes are excluded today by design)?

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-07 Status/Evidence only)
- [ ] 04-capability-coverage-matrix.md — not touched (sibling PRs run in parallel; instructions limit doc edits)
- [x] changelog.md (PERF-07 entry)
- [x] openapi.yaml (`GET /dashboard/summary`)
- [ ] ADR — not needed (no architecture change: new domain service inside the existing layering)
