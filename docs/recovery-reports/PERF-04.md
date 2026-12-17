# Phase Report — PERF-04 Platform payments: SQL aggregates and SQL paging

**Date:** 2026-12-10
**Status:** DONE
**Session scope:** PERF-04 (finding: `docs/audit/2026-12-10-performance/README.md#perf-04`)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-04 | PERF-04 | DONE | `tests/Feature/PlatformPaymentListingTest.php` (6 tests), `tests/Feature/PlatformPaymentReviewTest.php` green |

## 2. What changed

- `apps/api/app/Domain/Billing/Services/PlatformPaymentListingService.php` (new) — cross-tenant list: per tenant `GROUP BY status` metrics, filtered `COUNT`, keys of at most `page × per_page` rows; PHP merge of keys; relations loaded only for the page rows. Complexity documented in the class docblock.
- `apps/api/app/Domain/Billing/Services/PlatformPaymentReportService.php` (new) — reports from two aggregate queries per active tenant.
- `apps/api/app/Domain/Billing/ValueObjects/PlatformPaymentFilters.php` (new) — query parsing with the same defaults/bounds as before (per_page 5..100, default 25; page ≥ 1).
- `apps/api/app/Http/Controllers/Api/Platform/PlatformPaymentController.php` — `index()` and `reports()` now delegate (thin). Other actions untouched.
- Tenant switching still goes through `TenantRunner` exactly as before; tenants are loaded with `databaseConfig` eager-loaded.
- No migrations. No endpoint contract change (`openapi.yaml` untouched).

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf04 php artisan test --filter=PlatformPayment   → 13 tests, 115 assertions, 0 failures
apps/api> (same new test file against the OLD controller from `belal`)             → 6 tests, 5 passed; only the rows/queries bound test failed (parity of output confirmed)
apps/api> vendor/bin/pint --test                                                    → see PR / final report
apps/api> DB_DATABASE=lms_test_perf04 php artisan test                              → see PR / final report
```

## 4. Behavior verified

- Before: `index()` ran `PaymentRequest::all()` per tenant for the metrics and then loaded every filtered row with `student.user`, `package`, `reviewLogs`, merged and paginated in PHP; `reports()` loaded every payment request with `student`. Memory and time grew with the total number of payment requests; plus one `tenant_databases` query per tenant.
- After: per tenant 3 small queries (metrics, count, ≤ `page × per_page` keys), then ≤ 4 queries per tenant that owns a row on the page; reports: 2 aggregate queries per tenant. Rows read for page 2 / per_page 5 over 87 rows: ≤ 25 (test), was all rows twice.
- Same output: metrics, totals, ordering (`submitted_at` desc), page 2 across tenants, filters (status, period_month, search on reference/sender phone/student user, tenant_id), reports — the new tests pass on both the old and the new code (except the bound test, which only the new code meets).

## 5. Not done / limitations

- Ties on `submitted_at` are now broken deterministically (tenant id, then payment id); before the order of ties was undefined.
- `monthly_revenue` keys are sorted by month (before: arbitrary order); values are summed in SQL `numeric`, so they can differ from the old PHP float sum in the last floating digits only.
- Deep pages cost `page × per_page` keys per tenant (keys only, no relations). Keyset/cursor paging would remove that but changes the contract; not done.

## 6. Discovered (new issues, not fixed)

- Search lowercases the term but uses case-sensitive `LIKE` on PostgreSQL, so terms with upper-case letters in the data (e.g. reference `TX-...`, names) cannot match. Pre-existing; kept as is (would need `ILIKE`/`lower()` — a behavior change).
- Worktree setup: a junctioned `apps/api/vendor` makes Composer resolve `App\` to the main checkout (`__DIR__` resolves through the junction), so tests in a worktree silently run the main checkout's code. Fixed locally by making `vendor/` a real folder with `composer/`, `bin/`, `phpunit/` copied and other packages junctioned.

## 7. Decisions needed

- None for this task. Optional: switch search to case-insensitive (`ILIKE`)?

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-04 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md rows: none (no capability change)
- [x] changelog.md (PERF-04 entry)
- [ ] openapi.yaml (contract unchanged)
- [ ] ADR: none
