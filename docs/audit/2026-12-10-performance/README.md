# Performance audit — 2026-12-10

Read-only audit of the API, the web app and the deployment, done by five parallel reviewers (database queries, per-request overhead, frontend bundle, frontend data fetching, infrastructure). The high-impact claims were re-checked by hand in the code. Each finding below is grouped into the task (PERF-xx) that fixes it; status lives in `prompts/recovery/03-PROGRESS-TRACKER.md` ("Performance program 2026-12-10").

Paths: API under `apps/api/`, web under `apps/web/src/`.

## Principles for every PERF task

- No behavior change unless the task says so; tenant isolation and authorization never weaken.
- Measure or count: every PR states the before/after (queries per request, requests per page, KB shipped) and how it was measured.
- Clean structure: logic in `app/Domain/<Domain>/Services` (API) and `features/<feature>/{api,components,hooks}` (web); no God files; reuse existing helpers (`SearchInput`, `usePagedList`, `PostgresFastPath`, `ScopeResolver`).

## PERF-01 — Missing indexes on hot tenant columns `[migration]`

Tenant tables use `foreignUuid()->constrained()`; PostgreSQL does not index foreign-key columns. No index on `students.user_id`, `staff.user_id`, `parents.user_id` (`database/migrations/tenant/2026_09_29_000002_*`, looked up on most requests), `attendance_records.student_id` (only `unique(session_id, student_id)`), `class_students.student_id`, `sessions.class_id`, `lessons.course_id`, `lesson_materials.lesson_id`, `course_modules.course_id`, `payment_requests` (`student_id`, `status`, `submitted_at`, `package_id`), `entitlements` (`student_id`, `entitlement_key`), `subscriptions.student_id`, `grades.student_id`, `grades (gradable_type, gradable_id)`, `questions.exam_id`, `media_assets.lesson_id`, `meetings.course_id` / `session_id`.

## PERF-02 — Cache and rate limiter on the database

`bootstrap/app.php:48` applies `throttle:api` to every API request; `config/cache.php:18` defaults to `CACHE_STORE=database` (also `.env.example`). Each request pays about 8 cache queries including a `SELECT … FOR UPDATE` transaction on the control DB, and parallel requests of one token serialize on that row. `infrastructure/docker-compose.yml:52` and `infrastructure/.env.production.example:42` set `CACHE_DRIVER`, which Laravel 11+ ignores, so Docker uses the database even with Redis running.

## PERF-03 — One query per lesson in course outline / lesson list

`app/Domain/Billing/Services/ContentAccessPolicy.php:153` `$course = $lesson->course ?? Course::find($lesson->course_id);` runs once per lesson from `CourseController::outline` and `LessonController::index` (student lesson page).

## PERF-04 — Platform payments loaded whole, aggregated and paginated in PHP

`PlatformPaymentController.php:66` `PaymentRequest::all()` (metrics only) and `:100` `->get()` with relations, per tenant, then paginated in memory; `reports()` (`:348`) does the same.

## PERF-05 — Frontend bundle: GSAP + unused Flip everywhere, static pages as client components

`lib/motion/index.ts:9-14` imports and registers `gsap` and the unused `gsap/Flip` (~35–40 KB gzip) and is pulled in by the app shell, UI primitives and the landing (`features/landing/landing-sections.tsx`, `trust-strip.tsx`), undoing the lazy load in `landing-motion.tsx`. `app/about`, `app/privacy`, `app/terms` are `'use client'` with no hooks; `app/pricing` fetches in `useEffect` although `features/landing/server-data.ts` has `getLandingPricing()`. `landing-sections.tsx` is client as a whole though only `RoleFeatures` and `Faq` hold state.

## PERF-06 — Wasted requests from the browser

- `app/admin/users/page.tsx` and `app/platform/payments/page.tsx`: search fires on every keystroke (2 requests each; platform payments also reloads all tenants) with no cancellation, so an older response can overwrite a newer one.
- `components/layout/notification-bell.tsx`: polls a full notifications page every 60 s even when the tab is hidden; `app/student/card/page.tsx` refreshes the QR token while hidden.
- `context/auth-context.tsx`: `user` and the context value are rebuilt every render; `components/ui/toast.tsx` puts `toasts` in the shared value (every toast re-renders all consumers).

## PERF-07 — Dashboards download whole tables to show counts

`app/admin/page.tsx:35-43` loads all students, courses, payment requests and sessions; `app/teacher/dashboard/page.tsx` loads all payment requests and students and fetches class sessions one class at a time. The backend list endpoints return everything when no `page` is given (`StudentController.php:92`, `SessionController.php:46`, `PaymentRequestController.php:44`, `CourseController.php:51` with full lesson `content`). Fix: dashboard summary endpoints (counts/sums in SQL) with permissions and OpenAPI.

## PERF-08 — Bulk notifications sent inside the HTTP request

`NotificationService::send()`: 2 uncached `TenantSetting::getValue` per call, per-recipient `alreadySent()` with `data LIKE '%…%'` (no index can serve it), one insert per recipient, `loadMissing('parentProfile')`. Called for whole audiences by `AnnouncementService::publish`, `gradesPublished` and `SessionController::end` (absences). Fix: queued fan-out with batched dedupe and bulk insert (ADR-012).

## PERF-09 — New database connections on every request

`config/database.php:101,122` `DB_PERSISTENT` defaults to false and is undocumented; `TenantDatabaseManager.php:32-33` purges and reconnects the tenant connection. Each request opens control + tenant connections (TCP + TLS + auth + `set search_path`). Cost depends on where the database runs (remote provider vs same host). Persistent connections must provably never leak one tenant's `search_path` to the next request.

## PERF-10 — Student pages fetch per course; course list not limited to enrolment

`app/student/dashboard/page.tsx:59-97` (3 sequential phases, one request per course and per class), `student/assessments`, `student/assignments`, `student/exams` (1–2 requests per course). For students `CourseController.php:69-74` returns every published course or enrolled one, with every lesson. Fix: `GET /me/assignments`, `GET /me/exams` scoped to the student's own active enrolments.

## PERF-11 — Public academy pages render in the browser

`app/a/[slug]/page.tsx` and its courses/teachers/detail pages are `'use client'` and fetch after hydration, although the layout already fetches the profile on the server with ISR. `features/tenant-landing/registry.ts` statically imports the headers and heroes of all 5 templates into every visitor's bundle.

## PERF-12 — Exam builder is one 1,160-line component

`app/teacher/courses/[id]/exams/[examId]/builder/page.tsx`: 30+ `useState`, every keystroke in the question modal re-renders the question list, preview and totals.

## Outside the repository (owner action on the server)

- Redis on the VPS, then `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis` in the server `.env`.
- OPcache enabled with production settings; reload PHP-FPM after each deploy (`deploy.yml` does not).
- gzip for `application/json` on the API vhost (not in `infrastructure/nginx/api.sahabaplatform.com.conf`).
- A supervised queue worker (`queue:work --queue=media,default`) and a cron line for `schedule:run`.
- Web: one `next start` process restarted on deploy; standalone build + 2 instances + `pm2 reload` would remove the restart gap.

## Not in this round

CI speed (`.next/cache` and composer caching), Docker-only nginx config, `react-select` weight (ADR-010 decision), fonts through `next/font`, `next/image` for course covers, grading inbox count path, per-row scope checks in analytics, attendance aggregates in PHP, `course.scope` middleware queries, tenant lookup by host/ID outside the fast path, platform token `last_used_at` writes.
