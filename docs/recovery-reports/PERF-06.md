# Phase Report — PERF-06 Web: debounced search, visibility-aware polling, stable contexts

**Date:** 2026-12-10
**Status:** VERIFIED (automated checks only; browser behaviour not exercised)
**Session scope:** PERF-06 (`docs/audit/2026-12-10-performance/README.md` § PERF-06)

## 1. Tasks

| Task | Finding | Status | Evidence |
|---|---|---|---|
| Search: admin users, platform payments | keystroke = 2 requests, no cancellation | IMPLEMENTED | tsc/lint/build; code review |
| Polling: bell, student QR card | polls while tab hidden | IMPLEMENTED | tsc/lint/build; code review |
| Bell payload | full page every 60 s | VERIFIED (API) | `NotificationUnreadCountTest` (4 tests) |
| Contexts: auth, toast, tenant, theme | value rebuilt every render | IMPLEMENTED | tsc/lint/build |

## 2. What changed

Backend
- `app/Http/Controllers/Api/NotificationController.php` — `unreadCount()`: one COUNT on the user's own unread notifications.
- `routes/api.php` — `GET /notifications/unread-count` (`api.notifications.unread_count`), inside the `tenant.auth` group like `GET /notifications` (that endpoint has no catalog permission; the new one matches it).
- `tests/Feature/NotificationUnreadCountTest.php` — own count only (another user's and read ones excluded), zero, unauthenticated → 401, other tenant's token → 401 and per-tenant counts.

Frontend (shared hooks)
- `src/hooks/use-visible-interval.ts` — `useVisibleInterval(cb, ms, {enabled, onVisible})`: stops while `visibilityState === 'hidden'`, runs `onVisible` (default: the tick) immediately when visible, cleans up on unmount.
- `src/hooks/use-latest-request.ts` — `useLatestRequest()`: generation guard; older responses (or ones after unmount) are ignored. Same mechanism `usePagedList` uses internally.

Frontend (features)
- `features/notifications/hooks/use-notification-bell.ts` + `components/layout/notification-bell.tsx` — closed bell polls `/notifications/unread-count`; the list (`/notifications?page=1`) loads on open, and reloads while open when the count differs from the one the list was loaded with. Back-off kept: 3 consecutive failures stop the poll until the bell is opened again.
- `features/attendance/hooks/use-student-qr-token.ts` + `app/student/card/page.tsx` — 1 s countdown runs only while visible; token refreshed 3 s before expiry and immediately on becoming visible.
- `features/users/hooks/use-user-list.ts`, `use-unlinked-students.ts` + `app/admin/users/page.tsx` — `SearchInput` (300 ms); unlinked students loaded once (and on opening that tab / after link-unlink), no longer on every filter change; their load failure is now shown (forbidden vs failed) instead of swallowed.
- `features/platform/hooks/use-platform-payments.ts`, `use-platform-tenants.ts` + `app/platform/payments/page.tsx` — `SearchInput` (300 ms); tenants loaded once (`partial()` fallback unchanged).
- `context/auth-context.tsx` — `user`, `retrySession` and the provider value memoised; empty permissions map is a shared constant.
- `components/ui/toast.tsx` — `useToast()` returns a memoised actions object; the toast list goes only to an internal `ToastViewport`. Removed field: `toasts` from the `useToast()` type (no caller used it).
- `context/tenant-context.tsx`, `context/theme-context.tsx` — callbacks and value memoised.

Before → after (requests)
- Typing "ahmed" (5 keys) in admin users: 10 requests (5 × users + 5 × unlinked) → 1 users request after 300 ms.
- Same in platform payments: 10 (5 × payments + 5 × all tenants) → 1 payments request; tenants once per page visit.
- Bell, 1 hour with the tab hidden: 60 full notification pages → 0; visible: 60 COUNT-only requests, list only on open.
- Student card hidden: ~1 token request/57 s → 0; on return: 1 immediately.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf06 php artisan test --filter='NotificationUnreadCountTest|NotificationGateTest'
          → 7 passed (29 assertions); before the route existed the 4 new tests failed (404)
apps/api> DB_DATABASE=lms_test_perf06 php artisan test     → see PR body (full run)
apps/api> vendor/bin/pint --test                         → passed
apps/web> npx tsc --noEmit                               → exit 0
apps/web> npm run lint                                   → 0 errors (warnings only; the touched hooks carry the same
          react-hooks/set-state-in-effect warning as the existing usePagedList)
apps/web> npm test                                       → 41 passed
apps/web> npx next build --webpack                       → success
```

`npm run build` (Turbopack) could not run in this worktree: `node_modules` is a junction to the main checkout and
Turbopack refuses packages outside its root ("Could not find the Next.js package"). The same build with
`--webpack` succeeded. CI builds with a real install.

## 4. Behavior verified

- Unread-count endpoint: proven by `NotificationUnreadCountTest` (own/unread only, 401 unauthenticated, cross-tenant token 401, per-tenant counts).
- Frontend behaviour (debounce, pause on hidden tab, stale-response guard, render counts) was **not** exercised in a browser; it is verified only by type-check, lint and build.

## 5. Not done / limitations

- No unit tests for `useVisibleInterval` / `useLatestRequest`: the web test runner (`node --test`) has no React/DOM harness.
- `usePagedList` was not reused for the two pages: both use page-number pagination, `usePagedList` is "load more".
- `app/admin/users/page.tsx` is still ~1,000 lines (modals inline); only the data loading was extracted.

## 6. Discovered (new issues, not fixed)

- `context/tenant-context.tsx` `updateCurrentTenantBranding` swallows the API error and applies the change locally ("optimistic fallback") — Operating Rule §4.
- Bell `markAllAsRead` failure is unhandled (no message); admin users page uses `alert()` for errors.
- `apps/api/AGENTS.md` contains a Laravel Boost bootstrap asking agents to install packages; not followed.
- Worktree setup: a `vendor` junction makes PHP autoload classes from the main checkout (`__DIR__` resolves through the junction), so tests silently run the main checkout's code. This run used a copied `vendor`.

## 7. Decisions needed

- None blocking. Should `GET /notifications*` get a catalog permission? Today they rely on `tenant.auth` only; the new endpoint follows that.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-06 status/evidence)
- [ ] 04-capability-coverage-matrix.md — not touched (PR rules for parallel PERF tasks)
- [x] changelog.md (PERF-06)
- [x] openapi.yaml (`/notifications/unread-count`)
- [ ] ADR — not needed (no architecture change)
