# Progress Tracker — Recovery Program

> Claude Code updates this file after every task. Status values: `TODO`, `IN_PROGRESS`, `DONE`, `PARTIAL`, `BLOCKED (<reason>)`, `DEFERRED (<ADR/OD>)`, `ALREADY_FIXED`.
> Evidence = path to report section, test name, or commit.
> **Next task = first row that is not DONE / DEFERRED / ALREADY_FIXED, in order.**

| Phase | Task | Title | Closes | Status | Evidence |
|---|---|---|---|---|---|
| R0 | R0-1 | Protect platform endpoints | T-SEC-01, T-QA-02 | DONE | `SecurityContainmentR0Test::test_platform_list_tenants_returns_401_without_token`, `PlatformTenantApiTest` |
| R0 | R0-2 | Stop leaking exam answers | T-SEC-04 | DONE | `SecurityContainmentR0Test::test_student_exam_list_does_not_expose_correct_answer` |
| R0 | R0-3 | Payment request IDOR | T-SEC-05 | DONE | `SecurityContainmentR0Test::test_student_cannot_view_another_students_payment_request` |
| R0 | R0-4 | Tenant audit log permission | T-SEC-06 | DONE | `SecurityContainmentR0Test::test_student_cannot_view_audit_logs`, `tenant.can:audit.view` |
| R0 | R0-5 | Support token via one-time code | T-SEC-03 | DONE | `SecurityContainmentR0Test::test_support_exchange_code_can_only_be_redeemed_once`, `SupportAccessGateTest` |
| R0 | R0-6 | Device replacement fix | T-SEC-12 | DONE | `CredentialLifecycleService::unbindDevice()`, `CredentialController::replaceDevice()` unbind mode |
| R0 | R0-7 | Honest platform health | T-FEAT-27b | DONE | `platform/dashboard/page.tsx` + `platform-api.ts` error handling (no fallback) |
| R0 | R0-8 | Blocking CI audits | T-SEC-14 | DONE | `.github/workflows/ci.yml` (removed `\|\| true`), Composer & npm audit exit 0 |
| R0 | R0-9 | Secret hygiene | T-SEC-16 | DONE | Verified no client secrets in web/src, gitignore covers sqlite databases |
| R1A | R1-A1 | ADR access model | C-01..C-06 | DONE | `docs/decisions/ADR-001-access-model.md` |
| R1A | R1-A2 | Permission catalog + integrity test | T-RBAC-01, 13, T-QA-01 | DONE | `config/authorization.php`, `PermissionCatalogIntegrityTest` (4 tests, 796 assertions PASS) |
| R1A | R1-A3 | System roles + synchronizer | T-RBAC-02, 03, 11 | DONE | `RoleSynchronizer`, `lms:sync-roles`, 8 roles synced, seeder + tenant provisioning updated |
| R1A | R1-A4 | Scopes everywhere | T-SEC-08, 09, T-RBAC-08 | DONE | `ScopeResolver`, `TenantUser::permissionScope`, `ScopeEnforcementTest` (3 tests, 9 assertions PASS) |
| R1A | R1-A5 | Module middleware | T-RBAC-12 | DONE | `TenantModuleMiddleware`, routes grouped, `ModuleEnforcementTest` (4 tests, 8 assertions PASS) |
| R1A | R1-A6 | `/auth/me` contract | T-RBAC-06 | DONE | `AuthPayloadBuilder`, `MeController`, `LoginController`, `AuthMeContractTest` (6 tests, 66 assertions PASS) |
| R1A | R1-A7 | Roles management API | T-RBAC-10 | DONE | `RoleController` (/permissions, /roles, /users/{id}/roles), `RoleManagementApiTest` (7 tests, 21 assertions PASS) |
| R1A | R1-A8 | "My" endpoints | T-RBAC-09 | DONE | `MyResourceController` (/me/children, /me/courses, /me/classes, /me/students, /me/sessions), `MyEndpointsTest` (3 tests, 16 assertions PASS) |
| R1A | R1-A9 | Platform identity + support sessions | C-03, T-SEC-02 | DONE | `PlatformUser`, `PlatformToken`, `PlatformAuthenticate`, `PlatformAuthController`, `PlatformIdentityTest` (6 tests, 23 assertions PASS) |
| R1B | R1-B1 | Types from contract | C-10 | DONE | `src/types/auth.ts` canonical types |
| R1B | R1-B2 | Auth context rewrite | T-RBAC-04, T-SEC-15 | DONE | `src/context/auth-context.tsx`, consumes `/auth/me` payload, 401 redirect |
| R1B | R1-B3 | Navigation registry + `/staff` `/admin` | T-RBAC-07 | DONE | `src/config/navigation-registry.ts`, `src/components/layout/sidebar-nav.tsx` |
| R1B | R1-B4 | Route guards + 403 | T-RBAC-05 | DONE | `src/middleware.ts`, `ExperienceGuard.tsx` explicit 403 |
| R1B | R1-B5 | `useCan` / `<Can>` | T-RBAC-07 | DONE | `useCan.ts`, `Can.tsx`, `permission-gate.tsx` |
| R1B | R1-B6 | Data-state layer, remove swallowed errors | T-UX-01 | DONE | `src/components/ui/data-state.tsx`; 2026-11-24: the 7 swallowed-error sites fixed (admin/capacity, platform/payments, student/assignments, student/plans/[id]/pay, staff scan, student/card, teacher/classes/[id]); tsc + lint:design pass, ESLint 0 errors; not checked in the browser. Remaining outside the list: `notifications/page.tsx` mark-as-read `.catch(() => undefined)`; ~15 `catch {}` that set a message are not swallowing |
| R1B | R1-B7 | 401 handling | T-SEC-13 | DONE | `src/lib/api-client.ts`, `token-store.ts` cookie mirror |
| R1B | R1-B8 | Role management screens | FR-AUTHZ-004 | DONE | `src/app/admin/roles/page.tsx`, `src/app/admin/layout.tsx` |
| R1B | R1-B9 | Playwright + role navigation tests | T-QA-03 | DONE | `apps/web/tests/access-model.test.ts` (7 tests PASS), `support-session-banner.tsx` |
| R2 | R2-1 | Users API | T-FEAT-34 | DONE | `UserManagementApiTest` |
| R2 | R2-2 | CSV import | — | DONE | `StudentImportTest` |
| R2 | R2-3 | Branches & classrooms API | T-FEAT-15 | DONE | `BranchClassroomApiTest` |
| R2 | R2-4 | Tenant provisioning service | T-RBAC-03, C-11 | DONE | `TenantProvisioningTest` |
| R2 | R2-5 | Real self-registration | T-FEAT-24 | DONE | `SchoolRegistrationController`, `TenantProvisioningTest` |
| R2 | R2-6 | Platform console real | T-FEAT-25, 26, T-SEC-02 | PARTIAL | `PlatformTenantApiTest`, `PlatformIdentityTest`, `PlatformSettingsAndContactTest`; platform login UI added 2026-11-04; no E2E |
| R2 | R2-7 | Admin screens | — | PARTIAL | `/admin/users`, `/admin/branches`, `/admin/students/import` exist; no E2E |
| R3 | R3-1 | ContentAccessPolicy | T-SEC-07, C-05 | DONE | `ContentAccessPolicyTest` |
| R3 | R3-2 | Enrollment rules | T-SEC-07 | DONE | `ContentAccessPolicyTest::test_student_cannot_self_enroll_in_paid_course_without_entitlement` |
| R3 | R3-3 | Payment proof upload | T-FEAT-21 | DONE | `ContentAccessPolicyTest::test_payment_proof_upload_and_authorized_access` |
| R3 | R3-4 | Packages & manual entitlements API | T-FEAT-22 | DONE | `ContentAccessPolicyTest::test_manual_entitlement_grant_and_revoke_with_audit`, `BillingGateTest` |
| R3 | R3-5 | Student billing UI | T-FEAT-20 | PARTIAL | `/student/plans`, `/student/payments`, `/student/subscriptions` exist; no E2E |
| R3 | R3-6 | Admin/finance billing UI | — | PARTIAL | `/teacher/payments`, `/admin/packages` exist; no E2E |
| R3 | R3-7 | Approval side effects | T-FEAT-23 | DONE | `ContentAccessPolicyTest::test_approved_payment_unlocks_content_and_auto_enrolls_student` |
| R4 | R4-1 | Content model | T-FEAT-02 | DONE | `course_modules`, `lessons` updates, `lesson_materials`, backfill |
| R4 | R4-2 | Content API | T-FEAT-01 | DONE | `CourseModuleController`, `CourseController` outline, `LessonController`, `LessonMaterialController` |
| R4 | R4-3 | Google Drive real (needs Google project) | T-FEAT-06, 07, 08 | PARTIAL | ADR-008; `GoogleDriveConnectionTest` 13/13 (Google faked via `Http::fake`); live local API issues a real consent URL. Not yet: real consent + real upload played by a student (owner must be a consent-screen test user). `docs/recovery-reports/R4.md` (R4-3 section) |
| R4 | R4-3a | Platform Drive storage pool (ADR-009) | — | PARTIAL | 2026-11-19: super admin `/platform/storage`, central `platform_drive_accounts` / folders / reservations, priority order + free-space check + locked reservations, `STORAGE_FULL`; `GoogleDrivePoolTest` 16/16 with Google faked. Not yet: a real pool account connected and used |
| R4 | R4-3b | Resumable uploads (ADR-009) | — | PARTIAL | `GET /media/uploads/{id}` returns Google's received bytes; the browser resends only the rest with back-off and resumes after a reload (same file). Tested at the API; the browser path is not exercised against Google |
| R4 | R4-3c | Media queue workers (ADR-009) | — | PARTIAL | `FinalizeMediaUpload`, `PollDriveVideoProcessing` on queue `media`, `lms:refresh-drive-quotas` every 15 min; Docker worker now runs `--queue=media,default`. Tested with the sync queue only |
| R4 | R4-4 | Video events & progress | T-FEAT-03 | DONE | `ProgressAggregator`, `VideoEventController`, heartbeat batching, abuse signals, 9 feature tests PASS |
| R4 | R4-5 | Course Builder UI | T-FEAT-04 | DONE | `/teacher/courses` grid & creation, `/teacher/courses/[id]` full Course Builder workspace |
| R4 | R4-6 | Course Player UI | T-FEAT-05, 09 | DONE | `/student/courses/[id]` overview, `/student/courses/[id]/lessons/[lessonId]` distraction-free player with watermark |
| R4 | R4-7 | Remove simulated AI Tutor | T-FEAT-33 | DONE | Removed `setTimeout` canned chat from student courses; clean catalog & progress tracking |
| R5 | R5-1 | Student QR token | T-SEC-10 | DONE | `SecureAttendanceQrAndLifecycleTest` |
| R5 | R5-2 | Scan endpoint validation | T-SEC-10 | DONE | `SecureAttendanceQrAndLifecycleTest` |
| R5 | R5-3 | Session QR | — | DEFERRED (OD-4) | |
| R5 | R5-4 | Corrections & modes | T-FEAT-16 | DONE | `SecureAttendanceQrAndLifecycleTest::test_attendance_correction_requires_reason_and_audit_history` |
| R5 | R5-5 | Student "My Card" | T-FEAT-13 | PARTIAL | `/student/card` exists; no E2E |
| R5 | R5-6 | Mobile scanner | T-FEAT-13, 14 | DONE | `/staff/attendance/scan/[sessionId]`, `CameraAttendanceScanTest`, `useQrScanner` |
| R5 | R5-7 | Offline structure screens | T-FEAT-15 | PARTIAL | `/admin/branches`, `/teacher/classes`, `/teacher/sessions` exist; no E2E |
| R6 | R6-1 | Exam lifecycle | T-FEAT-17 | DONE | `AssessmentLifecycleAndServerTimingTest` |
| R6 | R6-2 | Server-authoritative timing | T-SEC-11 | DONE | `AssessmentLifecycleAndServerTimingTest` |
| R6 | R6-3 | Questions API + bank | T-FEAT-18 | DONE | `AssessmentLifecycleAndServerTimingTest::test_question_bank_crud_and_import_to_exam` |
| R6 | R6-4 | Assignment file submissions | T-FEAT-18 | DONE | `AssessmentLifecycleAndServerTimingTest::test_assignment_file_submission_and_secure_download` |
| R6 | R6-5 | Builders & grading UI | T-FEAT-17, 19, T-UX-05 | PARTIAL | exam builder and `/teacher/grading` exist; no E2E |
| R6 | R6-6 | Student assessment UI | — | PARTIAL | `/student/exams`, exam take/results exist; no E2E |
| R7A | R7-0a | Tokens & themes | T-UX-03 | PARTIAL | `styles/tokens.css`, `lint:design` guard, light/dark checked on sample pages; no Playwright screenshots, no axe |
| R7A | R7-0b | Primitives & patterns | T-UX-10, 08 | PARTIAL | `components/ui/*`, dev-only `/components`; keyboard/axe not audited |
| R7A | R7-0c | Generated avatars (OD-49) | — | PARTIAL | 2026-11-19: `components/ui/avatar.tsx` renders `boring-avatars` (friendly `beam` for students, formal `bauhaus` for everyone else), wired into the app-shell user menu, student profile, student course teacher, credentials student list and activity feed (`actorId`/`actorRole`). `tsc` clean; both styles checked in light and dark on the dev-only `/components` showcase (no console errors); not checked on the real pages with a logged-in user. Places that draw their own initials circles are not converted |
| R7A | R7-1 | App Shell | T-UX-07, 04 | PARTIAL | `components/layout/app-shell.tsx`, checked 1280 and 390 on sample pages; no E2E |
| R7A | R7-2 | Break up God pages | T-UX-06 | PARTIAL | `features/*` for some pages; 39 `.tsx` files still > 300 lines (largest: exam builder 1162, `admin/users` 1043, `teacher/courses/[id]` 969, `staff/sessions/[id]` 890) - 2026-11-16 |
| R7A | R7-3 | Detail page pattern | T-UX-09 | PARTIAL | `components/layout/detail-layout.tsx`; not used on every detail page |
| R7B | R7B | Student experience | Master §70 | PARTIAL | codemod + sample visual check only; `docs/recovery-reports/R7B.md` |
| R7C | R7C | Staff experience | Master §71-72, T-FEAT-30 | PARTIAL | codemod + nav links added 2026-11-04; `docs/recovery-reports/R7C.md` |
| R7D | R7D | Parent experience | Master §73 | PARTIAL | codemod only; `docs/recovery-reports/R7D.md` |
| R7E | R7E | Tenant admin experience | F8 | PARTIAL | `/admin`, `/admin/audit` checked in browser; `/admin/integrations` shows "not available" (no status endpoint); `docs/recovery-reports/R7E-R7F.md` |
| R7F | R7F | Platform, support & public (landing, coupon login) | T-UX-02, Master §74 | PARTIAL | Landing, login + access code, contact, platform login/audit/settings; `PlatformSettingsAndContactTest`; `docs/recovery-reports/R7E-R7F.md` |
| R7G | UX-R7G | Dark theme, logo, chrome, secure exam, images, public academy pages | owner request (outside audit IDs) | PARTIAL | `PublicAcademyAndImagesTest` (8 tests); tsc/build/lint:design pass; real fullscreen + tab-switch not verified; `docs/recovery-reports/UX-R7G.md` |
| REG | REG-1 | Student self-registration (Saudi) | owner request | PARTIAL | `StudentRegistrationTest` (10 tests); UI checked to step 2 only, no end-to-end browser run (local API pointed at remote DB); `docs/recovery-reports/REG-1.md` |
| R8 | R8-1 | Domain events & notification service | T-FEAT-28 | DONE | `NotificationEventsTest` |
| R8 | R8-2 | Notification center UI | T-FEAT-28 | PARTIAL | Bell, `/notifications`, preferences; no E2E; `docs/recovery-reports/R8.md` |
| R8 | R8-3 | Queue | T-FEAT-32 | PARTIAL | Jobs + real worker run; CSV import still synchronous; scheduler not run in Docker |
| R8 | R8-4 | Analytics honesty | T-FEAT-29 | PARTIAL | `ReportsAnalyticsMeetingsR8Test`; course/class analytics API only; no metrics definitions UI |
| R8 | R8-5 | Reports | T-FEAT-31, 32 | PARTIAL | `ReportsAnalyticsMeetingsR8Test`; CSV + print verified; PDF pending library approval |
| R8 | R8-6 | Google Meet real (needs Google project) | T-FEAT-10, 11, 12 | PARTIAL | 2026-11-19: Calendar event + `conferenceData` on the academy connection (`GoogleCalendarClient`), cancel deletes the event; `GoogleMeetCalendarTest` 8/8 with Google faked; teacher page has "Google Meet تلقائي". Not yet: a real meeting created against Google (needs a consent-screen test user and a connected academy). `docs/recovery-reports/R8.md` |
| R8 | R8-7 | Platform metrics | T-FEAT-27 | DONE | `ReportsAnalyticsMeetingsR8Test::test_platform_metrics_come_from_snapshots_and_include_queue_health` |
| R9 | R9-1 | E2E suite | T-QA-03 | PARTIAL | `apps/web/e2e/flows.spec.ts` (16 flows: sign-in per role, payment->access, QR attendance, exam, provisioning, course build/watch/resume, proof upload, access code, support session), `lms:seed-e2e`, CI job `e2e`; not run in the 2026-11-16 review; no notifications/R5 mobile-scanner E2E |
| R9 | R9-2 | Contract tests | T-QA-04 | PARTIAL | `OpenApiCoverageTest` PASS (route coverage); no response-shape tests vs OpenAPI; no TS types generated from OpenAPI in CI |
| R9 | R9-3 | Role matrix in CI | T-QA-01, 02 | PARTIAL | `RoleMatrixTest` runs inside `php artisan test` and CI `backend` job (346/346 PASS 2026-11-16); matrix fixture not asserted against `config/authorization.php` for every endpoint |
| R9 | R9-4 | Visual QA | — | PARTIAL | `apps/web/e2e/route-matrix.spec.ts` screenshots per route x theme x width; 422 files under `docs/recovery-reports/visual/` (2026-11-04/05); not re-run since; Quality Gate 38 checklist not filled |
| R9 | R9-5 | Accessibility | — | PARTIAL | axe (critical/serious) in `route-matrix.spec.ts` + L7 landing run clean on 4 pages x 2 themes x 2 widths; full-route run not repeated since 2026-11-05 |
| R9 | R9-6 | New release gate | T-QA-05 | PARTIAL | `scripts/release-gate.mjs` (+ .ps1/.sh wrappers) with pint, phpunit, audits, tsc, lint, build, E2E, coverage-matrix and landing-sample checks; `release-evidence.json` still the stale 2026-10-30 PRODUCTION_READY file until the gate is re-run; gate currently fails on matrix 63 (God Files) and `sample: true` (14) |
| R9 | R9-7 | Repository hygiene | T-QA-06, T-UX-11 | PARTIAL | tenant test DBs not in git (0 tracked); `offline.html` is in the service-worker precache; one `file:///` link remains in `06-status-and-docs-corrections.md`; duplicate-spec note in `docs/00-INDEX.md` not verified |
| R9 | R9-8 | Documentation & status | C-09 | PARTIAL | coverage matrix refreshed 2026-11-16; `current-state.md` still lists M14 as PRODUCTION_READY; `docs/recovery-reports/R9.md` not written |
| DB | DB-1 | PostgreSQL (Neon) enablement, provider portability, DB audit | — | PARTIAL | ADR-002, `docs/audit/2026-11-05-database-audit/README.md`; verified on local Postgres 16 (SQLite 200/200; Postgres 199/200 then fix re-verified); Neon deployment NOT VERIFIED (network blocked) |

### Program 2026-11-05 (plan: `docs/plans/2026-11-05-platform-console-tenancy-venues-qr-plan.md`, order = plan §3)

| Phase | Task | Title | Closes | Status | Evidence |
|---|---|---|---|---|---|
| PS | PS-1 | Platform create-tenant form: no default password, send domain, owner name | F-5 | DONE | PlatformTenantProvisioningSecurityTest (7 tests PASS), create-tenant-modal.tsx, page.tsx |
| PS | PS-2 | Teacher photo and public profile on `/a/{slug}` and `/`, cache-busting, branding refresh | F-1..F-4 | DONE | `PublicDirectoryAndBrandingTest` (4 tests PASS), `PublicAcademyAndImagesTest` (8 tests PASS), landing `PublicTeachersSection`, `refreshSession` |
| P1 | P1 | Tenant types, simple teacher UI, service selection (ADR-002) | OD-23, 24, 31, F-6 | DONE | `ADR-002`, `TenantTypeProfileTest` (7 tests PASS), `apps/web/tests/access-model.test.ts` (11 tests PASS), `TenantModulesModal`, `convertToOrganization` |
| P6 | P6 | Camera QR attendance on all browsers | OD-29, R5-6 | DONE | `CameraAttendanceScanTest` (6 tests PASS), `useQrScanner` (BarcodeDetector + ZXing lazy fallback), `/staff/attendance/scan`, 30s undo, auto-absent |
| P8 | P8 | Offline service: student mode, assistant workspace, homework checks, paper scores | OD-32 | DONE | `OfflineServiceTest` (8 tests PASS), `apps/web/tests/access-model.test.ts` (13 tests PASS), `/staff/sessions/[id]`, `offline_homework_checks`, `offline_assessments`, printable card |
| P9 | P9 | Mandatory parent link, notification routing, WhatsApp adapter | OD-33, F-10 | DONE | ParentLinkRequiredTest (7 tests PASS), NotificationRoutingTest (7 tests PASS), WhatsAppChannelTest (7 tests PASS), admin users/new & /admin/users unlinked view |
| P4 | P4 | Student 10 SAR/month manual payment reviewed by the super admin (ADR-004) | OD-27, F-17 | DONE | `ADR-004`, `PlatformPaymentReviewTest` (6 tests PASS), `BillingGateTest` (1 test PASS), `/platform/payments` review inbox, `/pricing` updated, read-only teacher payments |
| P2 | P2 | Leads inbox; organization sign-up reviewed first | OD-26 | DONE (2026-12-02, F6) | `organization_applications` table, `/platform/applications`, `TenantProvisioningTest`; no applicant email yet |
| P3 | P3 | Full platform console incl. student PII with audit (ADR-005), +PS-4 | OD-28, F-11, F-12 | TODO | |
| P5 | P5 | Places, external centers, halls, recurring schedule, conflicts | OD-30 | DONE (SEG-10) | `SchedulingConflictTest` (5 PASS), `RecurringSessionGenerationTest` (2 PASS), `/staff/schedule` |
| PS | PS-3 | Exam creation UI and question-bank management | F-7..F-9 | PARTIAL | Exam creation UI added 2026-11-06 (`features/assessment/create-exam-form.tsx`), checked in the browser as teacher: create, add question, publish; no E2E test; question-bank management not reviewed |
| P7 | P7 | Global identity and workspace switcher (ADR-003) | OD-25 | IMPLEMENTED, closed (2026-12-02) | see MAP G-11 |
| AS | AS-1 | Separate exams and assignments pages with counters, filters, grading links | owner request (outside audit IDs) | PARTIAL | `AssessmentOverviewTest`; checked in the browser as teacher on seeded data (filter, submissions dialog, grading, grading deep link, phone width); not checked with large data, as admin, or on Postgres; no E2E test |
| PS | PS-5 | Analytics UI, credential activation, live landing numbers | F-13, F-15, F-18 | TODO | |
| PS | PS-6 | CI guard: unused API methods and routes | — | TODO | |
| LANDING-V2 | L0 | Landing foundation: server page + ISR, proxy redirect, no-flash motion island, FAQ, env | owner request (`docs/design/LANDING-REDESIGN-PLAN.md`) | DONE | `docs/recovery-reports/LANDING-V2.md` (Playwright checks, production build) |
| LANDING-V2 | L1 | Public directory API: academies, teacher paging/filters, public stats | same | DONE | `PublicShowcaseDirectoryTest` (8 tests), `PublicDirectoryAndBrandingTest`, `docs/recovery-reports/LANDING-V2.md` |
| LANDING-V2 | L2 | Hero, trust strip, header | same | DONE | `docs/recovery-reports/LANDING-V2.md` (production build: LCP 0.46s/1.1s, CLS 0, no frame > 32ms) |
| LANDING-V2 | L3 | Story sections (problem/solution, online/offline, roles, security, analytics) | same | DONE | `docs/recovery-reports/LANDING-V2.md` |
| LANDING-V2 | L4 | Academies and teachers sections + `/academies`, `/teachers` | same | DONE | `docs/recovery-reports/LANDING-V2.md`; both pages build static with 5m revalidate |
| LANDING-V2 | L5 | `/a/[slug]` pages upgrade + view transitions | same | PARTIAL | Page rebuilt + `GET /public/academy/profile`; view transitions not added (see report) |
| LANDING-V2 | L6 | Pricing, FAQ, CTA, footer | same | DONE | `docs/recovery-reports/LANDING-V2.md` |
| LANDING-V2 | L7 | Verification: Playwright matrix, axe, Lighthouse, performance trace | same | PARTIAL | axe clean on 4 pages x 2 themes x 2 widths, LCP/CLS/scroll measured on a production build; Lighthouse itself not run |
| LANDING-V2 | L8 | Phone layout polish, card slider, moving testimonials, login tabs, footer | owner request (`prompts/LANDING-MOBILE-POLISH.md`) | DONE | `docs/recovery-reports/LANDING-V2.md` (L8: browser matrix, interaction checks, build); real devices, Safari and axe not checked |
| AUD | UX-AUDIT-1 | User-journey & UI/UX audit for all six roles (static) | owner request | DONE | `docs/audit/2026-11-12-user-journey-ux-audit/README.md` (15 findings J-01..J-15, 2 x P0; fixes not started) |
| AUD | UX-FIX-1 | P0 journey fixes: mobile login field, academy code + login link after registration, request-status page | J-01, J-02 | DONE | Browser E2E on local sqlite 2026-11-12: `/register` 6 steps -> done screen shows academy code + reference -> `/register/status` pending -> staff approve (API) -> approved + login link -> `/login?tenant=` with mobile in Arabic-Indic digits -> `/student/dashboard`; status page checked at 375 px; tsc, eslint (0 errors), lint:design pass; no automated E2E test |
| AUD | ATT-1 | Per-academy minimum attendance rate (setting, backend exam gate, parent/student UI) | OD-35, J-03 | DONE | `ExamAttendanceGateTest` (4 tests PASS); `/admin/academic-settings` switch + value; parent pages show only the academy's rule (invented 75% text removed); overall rate used because classes have no course link (J-16); not checked in the browser |
| AUD | ANN-1 | Academy announcements: exact audience, once/persistent, bell/banner/modal, seen/closed receipts | OD-37 | DONE | `AnnouncementTest` (7 tests PASS); `/teacher/announcements` (compose with live audience count + preview, list with seen %, recipients drawer, withdraw); `AnnouncementHost` in AppShell; browser 2026-11-12 on local sqlite: admin published a modal to one student -> student saw it, Escape/backdrop did not close it, × closed it, seen+dismiss receipts recorded, `once` did not return; banner/persistent covered by tests only; no E2E |
| AUD | CAP-1 | Seat quota (student = code), capacity requests, super-admin grant | OD-38, OD-39, ADR-006 | DONE | `CapacityTest` (6 tests PASS), full suite 320/321 then OpenAPI regenerated (`OpenApiCoverageTest` PASS); `/admin/capacity`, `/platform/capacity`; browser 2026-11-12 on local sqlite: quota initialised to usage (2/2) -> request 20 seats with proof -> super admin granted 15 -> 2/17; no E2E; PLAT-FEE-1 still open |
| AUD | PLAT-FEE-1 | Retire the student 10 SAR platform-fee flow | OD-39, ADR-006 | DONE | `PlatformPaymentReviewTest::test_package_less_platform_fee_payment_is_refused` + updated pricing test; full suite 322/322 (sqlite); `/pricing` rewritten for seats (checked in browser); package payments unchanged, still reviewed by the super admin (OD-34 open question) |
| AUD | PAY-REV-1 | Academy reviews its own package payments; platform console refuses them | OD-34 | DONE | full suite green on sqlite (346/346 on 2026-11-16); NO dedicated test for the platform 403 yet; academy review page `/teacher/payments` existed |
| AUD | PAY-UX-1 | Student UI labels each payment as academy package or platform fee; nav/KPI wording per ADR-004 | OD-34, J-06, J-07 | DONE (SEG-14) | `student/payments/page.tsx` labels each payment + tenant-aware wording; verified by `e2e/segments.spec.ts` |
| TL | TL-0 | Tenant landing: ADR-007 accepted, OD-41..OD-46 decided | owner request (`docs/design/TENANT-LANDING-THEMES-PLAN.md`) | DONE | Plan + ADR-007 accepted 2026-11-13; OD-41..OD-46 decided |
| TL | TL-1 | Backend: `tenant_landing_settings`, `TenantLandingService`, admin + public routes, `tenant.branding` granted, OpenAPI | ADR-007 | PARTIAL | migration + model + service + controller + 5 routes + 15 tests pass (346/346 on 2026-11-16) - code is UNTRACKED in git (not committed) |
| TL | TL-2 | Theme engine: `deriveTenantTheme` (AA enforced, dark derived), server-injected tokens, `/a/[slug]` layout to Server + ISR tag | ADR-007 | PARTIAL | `lib/theme/derive-tenant-theme.ts` tests pass (37/37), layout is a Server Component with ISR tag - code UNTRACKED in git |
| TL | TL-3 | Template system (manifests, registry), current design moved to `oasis`, fixed `PoweredByFooter` | ADR-007, OD-46 | PARTIAL | templates registry, manifests, `PoweredByFooter` - code UNTRACKED in git; `tsc` clean 2026-11-16 |
| TL | TL-4 | Templates `beacon`, `breeze`, `atlas`, `horizon` | ADR-007 | PARTIAL | beacon/breeze/atlas/horizon headers; 2026-11-19 per-template heroes + `templates.css` style the whole page (cards, titles, panels, bands), checked in the browser at 1280px - code UNTRACKED in git; `tsc` clean |
| TL | TL-5 | Editor `/admin/landing`: template picker, 4 colours + presets, live preview (draft token), publish | ADR-007, OD-44 | PARTIAL | editor `/admin/landing` - code UNTRACKED in git; 2026-11-19 preview fixed (draft via LandingShell, LAN-IP server fetch, auto-refresh) and checked in the browser; publish flow not exercised |
| TL | TL-6 | Content sections: cover, about, opt-in contact, FAQ | OD-43 | PARTIAL | About/FAQ/Contact editors; 2026-11-19 sections rendered on `/a/{slug}` and contact fields filtered per opt-in flag (test 16/16) - code UNTRACKED in git; cover image not rendered |
| TL | TL-8 | Publish shows on the public page at once: editor saves draft before publish; API triggers web cache revalidation (ADR-007 §8) | ADR-007 §8 | IMPLEMENTED | `TenantLandingSettingsTest::test_publish_asks_web_to_revalidate_academy_pages`, `::test_publish_succeeds_when_web_revalidation_is_down` (18/18 PASS); `app/internal/revalidate/route.ts`; changelog 2026-12-11. Not VERIFIED in a browser against a live API+web pair |
| TL | TL-7 | Verification: 5 templates × light/dark × 390/768/1440, axe, Lighthouse, attribution check, report | ADR-007 | PARTIAL | tsc exit 0, 37/37 node tests, 15/15 PHPUnit, report `docs/recovery-reports/TENANT-LANDING.md`; Playwright 5 templates x light/dark x 390/768/1440, axe and Lighthouse were DEFERRED (not run); commit 85a3a81 holds docs only |

### Recovery review 2026-11-16 (gaps found; none started)

> Priority order for the next sessions: (1) commit the untracked TL code, (2) re-run the full release gate incl. Playwright and write `docs/recovery-reports/R9.md`, (3) close the rows below, (4) resume P2, P3, P5, P7.

| Phase | Task | Title | Closes | Status | Evidence |
|---|---|---|---|---|---|
| REV | REV-1 | Commit the untracked Tenant Landing code (TL-1..TL-6) in logical commits | TL-1..6 | DONE | 2026-12-10: no untracked files; TL-1..6 code (`TenantLandingService`, `TenantLandingController`, `TenantLandingSettings`, `features/tenant-landing`, `TenantLandingSettingsTest`) is tracked in git |
| REV | REV-2 | Remove remaining swallowed errors (7 sites) and use `data-state` | T-UX-01 | DONE | 2026-11-24, see R1-B6 row and `docs/recovery-reports/R1B.md` |
| REV | REV-3 | Break up pages > 300 lines (39 files); unblocks the coverage-matrix gate row Master 63 | T-UX-06 | PARTIAL | R7-2 row |
| REV | REV-4 | Student dashboard sessions for every class, not only the first | J-11 | DONE | 2026-12-10: student dashboard uses one `GET /me/sessions` (server-scoped to the student's classes) instead of one request per class; `MyEndpointsTest::test_student_in_two_classes_gets_sessions_of_both` (2 of 3 classes enrolled, gets exactly those) |
| REV | REV-5 | Assistant landing/dashboard: use `GET /grading/pending`, gate the assistant nav item by permission | J-04, J-05 | PARTIAL | 2026-11-24: `teacher/assistant/page.tsx` takes the pending count from `GET /grading/pending` (one request, same scope as `/teacher/grading`; "—" when the user lacks `exams.grade` or the call fails) and filters today's sessions from the full list; nav item `admin-assistant` now needs `attendance.scan` / `exams.grade` / `assignments.grade`; test `access-model.test.ts` (38/38 PASS), tsc, lint:design, ESLint clean. NOT done: a landing path by `staff_type` (assistant still lands on `/teacher/dashboard`; teachers with grading permission still see the item); not checked in the browser |
| REV | REV-6 | Replace native `alert()`/`confirm()` with `ConfirmDialog` and toast | J-09 | DONE | Replaced all 62 native dialogs across 20 pages with `ToastProvider` (`fromError`), `ConfirmProvider`, and `lib/error-message.ts` (`error-message.test.ts` 6/6 PASS) |
| REV | REV-7 | Guard `/staff/*` with `ExperienceGuard` and AppShell | J-10 | DONE | `apps/web/src/app/staff/layout.tsx` guards `/staff/*` with `ExperienceGuard` + `AppShell`; verified by `e2e/segments.spec.ts` |
| REV | REV-8 | Remove the duplicate `/student/assessments`; no full reload from the grades page | J-12 | DONE (SEG-14) | `/student/assessments` redirects to `/student/exams`; `/student/grades` uses `router.push`; verified by `e2e/segments.spec.ts` |
| REV | REV-9 | Paginated summary endpoint for the admin dashboard | J-13 | TODO | same audit |
| REV | REV-10 | Class to course link or an explicit attendance-by-course decision | J-16 | TODO | same audit |
| REV | REV-11 | Contract tests: response shapes vs OpenAPI and TS types generated in CI | T-QA-04 | TODO | R9-2 row |
| REV | REV-12 | Test for the PAY-REV-1 platform 403 | OD-34 | DONE | 2026-12-10: `PlatformPaymentReviewTest::test_platform_cannot_review_academy_package_payments` (approve and reject both 403 `ACADEMY_REVIEWS_PACKAGES`, payment stays pending, no platform review row) |
| REV | REV-13 | Move `/teacher/*` to `/staff/*` with redirects (OD-8) | OD-8 | TODO | `apps/web/src/app/teacher` has 20 folders, `staff` has 3 |
| REV | REV-14 | Operations phase: deploy, backups and restore drill, monitoring, S3 storage (OD-11), Redis queue (OD-12), SMTP, PDPL notice (OD-28) | release | TODO | no tracker row existed |
| REV | REV-15 | Docs hygiene: duplicate ADR-002 numbering, missing ADR-003/005 files, `file:///` link, mojibake in this file, stale `current-state.md` and `release-evidence.json` | C-09 | DONE | 2026-12-10: ADR index in `docs/decisions/README.md` (ADR-002a/002b, ADR-005 reserved for P3, next is ADR-013); mojibake fixed in this file; `current-state.md` next task / milestone refreshed; `release-evidence.json` marked as M14 history; the only `file:///` left is the audit's own quote of the old link |

### Production-readiness audit 2026-12-01 (AUD)

> Evidence: `docs/audit/2026-12-01-production-readiness/README.md` (§8 = owner decisions + fixes), tests `apps/api/tests/Feature/Audit/ProductionReadinessAuditTest.php`.

| Phase | Task | Title | Closes | Status | Evidence |
|---|---|---|---|---|---|
| AUD | AUD-1 | Resource scope on classes, sessions, attendance (all scopes, not only `own`) | ATT-01..03, CLS-01..07 | IMPLEMENTED | `ScopeResolver::authorize()`; audit tests att_01..06, cls_01..08 pass; uncommitted |
| AUD | AUD-2 | Lives: course or session required, host = creator, ownership on create/cancel, staff list scoped, class-session lives for members only, live attendance | LIVE-01..03 | IMPLEMENTED | `MeetingController`, `meeting_attendances` migration, `GET /meetings/{id}/attendance`; live_01..06 pass; uncommitted |
| AUD | AUD-3 | Enrollment on behalf = staff in scope; draft courses refused; course roster scoped | ENR-01..03 | IMPLEMENTED | `EnrollmentController`; enr_01..04 pass |
| AUD | AUD-4 | `course.scope` middleware on all assessment routes (enrolled learners, staff in scope) | ASM-01..03 | IMPLEMENTED | `EnsureCourseInScope`; asm_01..03 pass; 6 test fixtures now enroll their students |
| AUD | AUD-5 | Payments: server-side amount, one pending request per student/package/month, approval in a tenant transaction with row lock | PAY-01..02 | IMPLEMENTED | pay_01..02 pass; billing tests 25/25 |
| AUD | AUD-6 | Exam submit/integrity transactions on the tenant connection | code finding | IMPLEMENTED | `ExamController`; no concurrency test (SQLite cannot reproduce) |
| AUD | AUD-7 | Self-registration: one open request per person per academy; refuse a mobile/email that already has an account | REG-01..02 | IMPLEMENTED | reg_01..02 pass |
| AUD | AUD-8 | Materials: PDF/Office only, 100MB, audit log; nginx 110M for that route | owner decision | IMPLEMENTED | mat_01..02 pass; server PHP-FPM limits not applied (RUNBOOK §11) |
| AUD | AUD-12 | Per-course attendance analytics queried a missing `classes.course_id` (500 on Postgres) | code finding | IMPLEMENTED | `AnalyticsCalculationService` returns null per course until REV-10; test ana_01; Postgres 63/63 on affected tests |
| AUD | AUD-9 | Teacher assigns their own assistants to classes/courses | owner decision | DONE | `GET/POST/DELETE /{classes,courses}/{id}/assistants` (`AssistantAssignmentService`, scope via `classes.update`/`courses.update`, assistants only, audited); panel on teacher class page + course settings tab; `TeacherAssistantAssignmentTest` 9/9, full API 438/438 on Postgres; browser-checked; `docs/recovery-reports/AUD-9.md` |
| AUD | AUD-10 | Teacher-defined instalments | owner decision | DONE (backend, SEG-7) | `InstalmentTest` |
| AUD | AUD-11 | DB unique constraints on tenant user phone/email | code finding | TODO | needs a duplicate check on production data first |
| AUD | AUD-13 | Audit 2026-12-12 fixes (P0 logic/scope, Docker, CI/CD) | audit slides 2026-12-12 | PARTIAL | `docs/recovery-reports/AUDIT-2026-12-12.md`; new/updated tests in PaymentReviewByTeacher, BranchClassroomApi, CredentialScope, ContentAccessPolicy, Instalment, GradingScope, WhatsAppChannel, PublicAcademyAndImages; Docker image build and E2E not run; WAAPI SSRF left on its branch |
| MAP | F1 | Module names unified (G-1/G-7/G-9): services → real module keys, repair migration, grades outside `assessment`, parent portal closed when `parents` is off | system map 2026-12-02 | DONE | `TenantServiceModulesTest` (6), `access-model.test.ts`; `docs/system-map/05-fix-plan.md` |
| MAP | F2 | Independent teacher owner approves payments (G-2); `lms:sync-roles --tenant=<slug>` fixed | OD-34 | DONE | `IndependentTeacherPaymentReviewTest` (4) |
| MAP | F3 | Finance builds packages: `/packages/course-options`, packages page at `/teacher/packages`, student access panel (G-3) | system map | DONE | `ExperienceRoutingTest` |
| MAP | F4 | Admin experience only for tenant-scoped admin permissions; branch manager lands on staff portal (G-4) | OD-50 | DONE | `ExperienceRoutingTest` |
| MAP | F5 | `/staff` layout (G-8), nav names only real permissions/modules (G-10), platform payments view-only (G-5) | system map | DONE | `PermissionCatalogIntegrityTest`, web tests |
| MAP | F6 | Organization applications reviewed by the super admin (G-6) | OD-26 | DONE | = P2 |
| MAP | G-11 | Global identity (P7): ADR-003 implemented and CLOSED behind `IDENTITY_ENABLED=false`; WhatsApp OTP via pluggable `OtpSender`, no gateway yet | OD-25 | IMPLEMENTED (flag closed, not production ready) | `GlobalIdentityWorkspaceTest` (9), `docs/decisions/ADR-003-global-staff-identity.md` |
| MAP | G-13 | Old M3-001 student auto-link by email/phone conflicts with OD-25 | found in ADR-003 | DONE (owner decision 2026-12-02: invitation only) | `UserManagementApiTest` no-match test |
| MAP | G-12 | Offline-student nav filter now fed by `study_mode` from `/auth/me` | found in F1 | DONE | `ExperienceRoutingTest` |
| MAP | F8 | Applicant emails (receipt/approve/reject) + public status page | P2 follow-up | DONE | `TenantProvisioningTest` |

### Performance program 2026-12-10 (PERF)

Findings: `docs/audit/2026-12-10-performance/README.md`. One PR per task, branch `belal/perf-NN-*`, base `belal`. Each task edits only its own Status/Evidence lines below.

#### PERF-01 — Indexes on hot tenant columns [migration]

- Status: DONE
- Evidence: `apps/api/tests/Feature/TenantHotColumnIndexesTest.php` (3 tests fail without the migration, pass with it); migration `apps/api/database/migrations/tenant/2026_12_10_000001_add_hot_tenant_column_indexes.php` (24 indexes); EXPLAIN before/after in `docs/recovery-reports/PERF-01.md`

#### PERF-02 — Cache and rate limiter off the database

- Status: VERIFIED (code + tests; production `.env` / Redis on the VPS not changed by this PR)
- Evidence: `docs/recovery-reports/PERF-02.md`; `tests/Feature/Performance/RateLimiterStoreTest.php`, `tests/Feature/Performance/ProductionStoreConfigCheckTest.php`

#### PERF-03 — Lesson access: no query per lesson

- Status: DONE
- Evidence: `docs/recovery-reports/PERF-03.md`; `apps/api/tests/Feature/LessonAccessQueryCountTest.php` (2 vs 20 lessons, equal tenant query counts)

#### PERF-04 — Platform payments: SQL aggregates and SQL paging

- Status: DONE
- Evidence: `docs/recovery-reports/PERF-04.md`; `apps/api/tests/Feature/PlatformPaymentListingTest.php`

#### PERF-05 — Web bundle: lazy GSAP, static public pages on the server

- Status: IMPLEMENTED (PR into `belal`; tsc, lint, build, unit tests pass; landing first-load JS 254.3 → 218.2 KB gzip, GSAP no longer in it; motion checked by hand in a browser, no automated motion test)
- Evidence: `docs/recovery-reports/PERF-05.md`

#### PERF-06 — Web: debounced search, visibility-aware polling, stable contexts

- Status: VERIFIED (backend Feature test + web tsc/lint/build/unit; browser behaviour not exercised)
- Evidence: `docs/recovery-reports/PERF-06.md`, `tests/Feature/NotificationUnreadCountTest.php`

#### PERF-07 — Dashboard summary endpoints (admin, teacher)

- Status: VERIFIED (PR open, not merged)
- Evidence: `docs/recovery-reports/PERF-07.md`; `apps/api/tests/Feature/DashboardSummaryTest.php`; `apps/web/tests/dashboard-summary.test.ts`

#### PERF-08 — Queued notification fan-out (ADR-012)

- Status: VERIFIED (PR open; production needs a running queue worker — ADR-012 §7)
- Evidence: `docs/recovery-reports/PERF-08.md`, `docs/decisions/ADR-012-queued-notification-fan-out.md`, `tests/Feature/NotificationFanOutTest.php`

#### PERF-09 — Database connections: persistent where safe

- Status: DONE (default stays `DB_PERSISTENT=false`; enabling on the server is an owner action)
- Evidence: `docs/recovery-reports/PERF-09.md`, `tests/Feature/PersistentConnectionIsolationTest.php`

#### PERF-10 — Student /me/assignments and /me/exams (enrolled courses only)

- Status: VERIFIED (PR open, not merged)
- Evidence: `docs/recovery-reports/PERF-10.md`; `apps/api/tests/Feature/MyAssessmentsTest.php` (9 tests)

#### PERF-11 — Public academy pages rendered on the server

- Status: TODO
- Evidence: —

#### PERF-12 — Exam builder split into components

- Status: IMPLEMENTED (tsc, lint, build, unit tests pass; manual browser run against the API pending)
- Evidence: `docs/recovery-reports/PERF-12.md`, `apps/web/tests/exam-builder.test.ts`

#### OPS-1221 — Owner requests of 2026-12-21 (reports, places, users, courses, assistant, grading, packages, alerts, audit)

- Status: VERIFIED (not deployed; email needs SMTP on the server and a running queue worker)
- Evidence: `docs/recovery-reports/OPS-1221.md`, `AssistantFollowUpTest`, `AcademyOperationsTest`, `apps/web/tests/user-links.test.ts`

## Parent portal (ADR-013, 2026-12-23)

| Task | Scope | Status | Evidence |
|---|---|---|---|
| PARENT-PORTAL-1 | `/parent-login` + `POST /auth/parent/login` (OD-56) | VERIFIED (local) | `ParentPortalLoginTest` (10 PASS); browser check on the local demo tenant; ADR-013 |

## Segments program (ADR-012, 2026-12-10)

Plan: `docs/plans/2026-12-10-all-segments-production-plan.md`.

| Task | Title | Status | Evidence |
|---|---|---|---|
| SEG-0 | ADR-012 + plan + tracker rows | DONE | `docs/decisions/ADR-012-content-creator-tenant-platform-plans-instalments.md`, `docs/plans/2026-12-10-all-segments-production-plan.md` |
| SEG-1 | `content_creator` tenant type: profile, provisioning, roles, forced-off modules | DONE (backend) | `ContentCreatorTenantTest` (6 PASS), `docs/recovery-reports/SEG.md` |
| SEG-2 | Parent required per tenant type | DONE | `CreatorParentOptionalTest` (4 PASS) + `ParentLinkRequiredTest`, `StudentImportTest`, `UserManagementApiTest` still pass |
| SEG-3 | Adult learner profile + adult self-registration (creators) | DONE (backend) | `LearnerSignupTest` (7 PASS), `OpenApiCoverageTest` PASS |
| SEG-4 | Device limit set by the creator | DONE (backend) | `LearnerDeviceLimitTest` (6 PASS), `LearnerSignupTest` 7 PASS |
| SEG-5 | Direct purchase from the public course page (manual transfer adapter) | DONE (backend) | `CreatorDirectPurchaseTest` (4 PASS); gateway adapter deferred until a real gateway (owner chose manual) |
| SEG-6 | Platform plan per tenant (monthly / lifetime) + invoices | DONE (backend) | `PlatformPlanTest` (6 PASS) |
| SEG-7 | Instalments with grace then suspension (closes AUD-10) | DONE (backend) | `InstalmentTest` (5 PASS) |
| SEG-8 | Super admin creator controls + creator sign-up | DONE | `CreatorSignupControlsTest` (5 PASS) + `PlatformSettingsAndContactTest`, `TenantProvisioningTest`, `OpenApiCoverageTest` (20/20 PASS); super admin toggle in `/platform/settings` & `/platform/applications` |
| SEG-9 | Frontend for SEG-1..8 | DONE | Creator nav (`access-model.test.ts`), `/a/[slug]/signup`, `/a/[slug]/courses/[id]` offers, `/platform/plans`, `/admin/plan`, `/student/instalments`, package instalment editor, device limit/reset; `tsc` + `npm test` (48/48) + `lint:design` + `npm run build` PASS |
| SEG-10 | P5 places, halls, recurring schedule, conflicts | DONE | `SchedulingConflictTest` (5 PASS) + `RecurringSessionGenerationTest` (2 PASS) + `AttendanceGateTest` + `OpenApiCoverageTest` (13/13 PASS); `/staff/schedule` |
| SEG-11 | Google Drive + Meet on sahabaplatform.com | READY_FOR_CREDENTIALS (owner) | `lms:ops:readiness` + `PRODUCTION-CONNECT-CHECKLIST.md` + `.env.production.example`; `ProductionReadinessCommandTest|GoogleDrive` (32/32 PASS). Waiting on owner OAuth creds & consent publish |
| SEG-12 | Operations (REV-14) | READY_FOR_CREDENTIALS (owner) | `lms:ops:readiness --send-test-mail` + Postgres `backup.sh`/`restore.sh` + SMTP/S3 `.env.production.example` + checklist; waiting on owner SMTP/S3 creds & server restore drill |
| SEG-13 | Every screen tested (E2E per role and tenant type) | VERIFIED | `e2e/segments.spec.ts` (4/4 PASS, 0 axe critical/serious) + `e2e/flows.spec.ts` (16/16 PASS); `route-matrix.spec.ts` updated with all SEG-8..10 routes |
| SEG-14 | Independent teacher gaps | PARTIAL (owner: OTP gateway) | `PAY-UX-1`, `REV-6`, `REV-7`, `REV-8` DONE; `G-11` built & gated behind `IDENTITY_ENABLED=false` pending owner OTP gateway |
| SEG-15 | Release gate + owner sign-off | VERIFIED_PENDING_OWNER | All automated gates green (Pint, PHPUnit, tsc, ESLint 0 errors, lint:design, 48/48 web tests, 91/91 build, npm audit 0, 20/20 E2E+axe). Blocked on owner creds (SEG-11/12/G-11) & pre-existing `REV-3`/low guzzle advisory |

## Dynamic access control (ADR-014, 2026-12-24)

Plan: `docs/plans/2026-12-24-dynamic-access-control-plan.md`.

| Task | Title | Status | Evidence |
|---|---|---|---|
| DAC-0 | ADR-014, decisions OD-57..61, map of every page and route | IMPLEMENTED (owner review of the map pending) | `docs/decisions/ADR-014-dynamic-access-control.md`, `docs/architecture/access-map.md` |
| DAC-1 | Fix existing module switches, role scopes and cross-module effects | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-2 | Close the security-plan items this depends on | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-3 | Registry, access engine, report mode `[migration]` | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-4 | Dependencies: preview, apply, revert | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-5 | Super admin console `/platform/access` | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-6 | Permission split, role templates, personal overrides `[migration]` | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-7 | Staff permissions screen | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-8 | Page guard on every portal, name-based rules removed | VERIFIED locally | `docs/recovery-reports/DAC.md` |
| DAC-9 | Full verification and gradual rollout | PARTIAL: verified locally; rollout needs the owner | `docs/recovery-reports/DAC.md` |

## Organization and offline (2026-12-24)

Plan: `docs/plans/2026-12-24-organization-simplification-plan.md`.

| Task | Title | Status | Evidence |
|---|---|---|---|
| ORG-1 | Lesson times, units in order, questions inside the lesson `[migration]` | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-2 | Teachers page, subject made for a teacher, academic assistant | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-3 | Menu sections, homes per account type, public page link | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-4 | Attendance rules, session states, times, classes `[migration]` | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-5 | Offline section, paper homework and tests, cash, make-up | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-6 | Live attendance and reports | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| ORG-7 | Modules of an academy switched in one place (OD-68) | VERIFIED locally | `docs/recovery-reports/ORG.md` |
| TEN-1 | Console: working sign-in after creation, owners' details, empty and delete an academy, compact table (OD-70) | VERIFIED locally | `docs/recovery-reports/PLATFORM-TENANTS.md` |
| TEN-2 | Homework files: stored privately per academy, downloadable, removed with the academy | VERIFIED locally | `docs/recovery-reports/PLATFORM-TENANTS.md` |
| TEN-3 | Seats added directly by the super admin, waiting requests counted on the menu, real names in the platform log (OD-71) | VERIFIED locally | `docs/recovery-reports/PLATFORM-TENANTS.md` |
| TEN-4 | Switch to show an academy on the platform's home page, seats bought in the top bar, transfer number for Egypt, two-dialect rule (OD-72) | VERIFIED locally | `docs/recovery-reports/PLATFORM-TENANTS.md` |
| TEN-5 | Settings colours follow to the public page and the dashboard; the uploaded logo shows everywhere (OD-73) | VERIFIED locally | `docs/recovery-reports/PLATFORM-TENANTS.md` |
| TEN-6 | Platform controls the public contact of an account; one button shape (OD-74) | IMPLEMENTED | `docs/recovery-reports/PLATFORM-TENANTS.md` |

## External prerequisites (owner action)

| Needed for | What the owner must provide |
|---|---|
| R4-3, R8-6 | PROVIDED 2026-11-17 (local): project `lms-platform-515016`, redirect `http://localhost:8000/api/v1/integrations/google/callback`. Production needs its own redirect URI, test users or app verification. 2026-11-19: publishing the consent screen is BLOCKED until a public domain exists (Branding needs home page, privacy policy URL and an authorized domain verified in Search Console); stays in Testing (test users, refresh tokens expire after 7 days). Test user `karambelal91@gmail.com` added 2026-11-19 (1/100) |
| R8-1 (email) | SMTP credentials (or keep `log` mailer) |
| R0-1 | Set `PLATFORM_ADMIN_TOKEN` in `apps/api/.env` |
| R1-A9 | `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD` in `apps/api/.env` |
| P9 (WhatsApp) | Meta WhatsApp Business account: phone number ID, access token, approved message templates |
| P4 | Receiving bank account(s) / IBAN shown to students for the 10 SAR transfer |
| R0-9 (if flagged) | Rotate Google client secret in Google Cloud Console |
