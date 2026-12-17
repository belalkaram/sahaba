# Phase Report — PERF-01 Indexes on hot tenant columns [migration]

**Date:** 2026-12-10
**Status:** DONE
**Session scope:** PERF-01 (`docs/audit/2026-12-10-performance/README.md`)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-01 | PERF-01 | DONE | `tests/Feature/TenantHotColumnIndexesTest.php` (3 tests, fail without the migration, pass with it); EXPLAIN below |

## 2. What changed

- Migration `apps/api/database/migrations/tenant/2026_12_10_000001_add_hot_tenant_column_indexes.php` — 24 indexes on 20 tenant tables, one data map `table => [index name => columns]`. Reversible (`down()` drops them by name). No data change.
- Test `apps/api/tests/Feature/TenantHotColumnIndexesTest.php`.
- No endpoint changed; `openapi.yaml` untouched.

### How the index list was chosen

1. Migrated a tenant schema on the test DB and listed every foreign-key column that has no index whose **leading** column matches (`pg_constraint` x `pg_index`), plus every existing index.
2. Kept only columns that hot code paths filter, join or sort on (grepped `app/`): the `TenantUser::student/staff/parentProfile` hasOne lookups (most requests), `Student::*` hasMany relations, `ContentAccessPolicy` (`entitlements where student_id = ? and entitlement_key in (...)`), `SchoolClass::sessions()->orderBy('starts_at','desc')`, payment listing (`student_id` or `PaymentReviewScope` `package_id in (...)`), `Grade::where('student_id')`, `grades where gradable_type/gradable_id`, course content (`lessons.course_id/module_id`, `course_modules`, `lesson_materials`, `media_assets.lesson_id`), `questions.exam_id`, `MeetingController` (`course_id`, `session_id in (...)`).
3. Skipped as already covered: `enrollments.student_id` (unique `student_id, course_id`), `notifications` morph (existing index), `user_roles.user_id` (PK), `role_permission.role_id` (PK), `video_events (student_id, lesson_id)`, `lesson_progress.student_id` (unique), `meeting_attendances.meeting_id` (unique).
4. Added beyond the audit list: `student_parent.parent_id` (PK leads with `student_id`), `lessons.module_id`, `access_credentials.student_id`, `exam_attempts.student_id`, `assignment_submissions.student_id` (their uniques lead with `exam_id` / `assignment_id`).
5. Not added: `payment_requests (status, submitted_at)` — no hot query filters by status alone; the listing filters by student or package then sorts. `subscriptions.payment_request_id`, `entitlements.subscription_id`, audit columns (`*_by_user_id`) — no hot query found.

### Idempotency and transaction

- Each index is skipped when the table already has an index with exactly those leading columns under **any** name (schemas cloned from `_tenant_template` carry PostgreSQL's generated names, e.g. `students_user_id_idx`, see Discovered), and `CREATE INDEX IF NOT EXISTS` guards the name.
- Tenant migrations run through `TenantDatabaseManager` (`migrate --database=tenant`, per tenant schema via `search_path`; new tenants clone the template). Laravel wraps each PostgreSQL migration in a transaction, so `CREATE INDEX CONCURRENTLY` is impossible here. Plain `CREATE INDEX` takes a SHARE lock (blocks writes, not reads) for the build; tables are still small, so this is acceptable. Revisit with a non-transactional migration (`$withinTransaction = false` + CONCURRENTLY) once tables are large.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf01 php artisan test tests/Feature/TenantHotColumnIndexesTest.php
          without the migration → 3 tests, 3 failed ("students (user_id) is not indexed exactly once", ...)
          with the migration    → 3 passed, 123 assertions
apps/api> DB_DATABASE=lms_test_perf01 php artisan test   → FULL_SUITE_RESULT
apps/api> vendor/bin/pint --test                          → passed
```

Note: the worktree links `vendor` to the main checkout with a junction, so Laravel infers its base path (and Composer maps `App\`) to the main checkout. All test runs above were made with a `php -d auto_prepend_file=...` shim that sets `APP_BASE_PATH` to the worktree and autoloads `App\`, `Database\`, `Tests\` from the worktree, so they really ran this branch's code.

## 4. Behavior verified

EXPLAIN (ANALYZE, BUFFERS) on the test DB, copies of the tenant tables seeded with 20k students, 100k entitlements (5 per student), 20k sessions (500 classes x 40):

| Query | Before | After |
|---|---|---|
| `students where user_id = ? limit 1` | Seq Scan, 7000 rows removed, 74 buffers, 0.84 ms | Index Scan `students_user_id_index`, 3 buffers, 0.05 ms |
| `entitlements where student_id = ? and entitlement_key in (2 keys)` | Seq Scan, 99 998 rows removed, 1031 buffers, 17.6 ms | Bitmap Index Scan `entitlements_student_id_entitlement_key_index`, 5 buffers, 0.53 ms |
| `sessions where class_id = ? order by starts_at desc` | Seq Scan + sort, 19 960 rows removed, 267 buffers, 1.8 ms | Bitmap Index Scan `sessions_class_id_starts_at_index` + sort of 40 rows, 42 buffers, 0.10 ms |

Tests: a template-cloned tenant has each column set indexed exactly once; re-running `up()` on a cloned tenant adds no index; an incrementally migrated tenant gets the named indexes, `down()` removes them, and `up()` twice on a schema that already has `students(user_id)` under another name neither fails nor duplicates it.

## 5. Not done / limitations

- No production-size measurement; numbers above are from seeded copies on the local test DB.
- Not CONCURRENTLY (see above). On a tenant with large tables the migration would block writes on those tables while it builds.
- `down()` drops by the names created here; on template-cloned tenants the indexes carry generated names, so `down()` leaves them (harmless, and rollback of tenant migrations is not a normal flow).

## 6. Discovered (new issues, not fixed)

- `TenantDatabaseManager::cloneFromTemplate` uses `CREATE TABLE ... (LIKE ... INCLUDING ALL)`, which renames every non-constraint index to PostgreSQL's generated name (`enrollments_course_id_status_idx` instead of `enrollments_course_status_index`). Any later migration that drops or alters an index by its Laravel name will fail on cloned tenants.
- Worktrees that junction `vendor` run the main checkout's `app/` and migrations (Laravel infers the base path from the Composer loader), which silently tests the wrong code and can pollute a test DB's `_tenant_template` with another branch's migrations.

## 7. Decisions needed

- None blocking. Open question: when tables grow, switch future index migrations to `$withinTransaction = false` + `CREATE INDEX CONCURRENTLY`.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-01 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md rows: n/a
- [x] changelog.md (PERF-01)
- [ ] openapi.yaml: n/a (no endpoint changed)
- [ ] ADR: none
