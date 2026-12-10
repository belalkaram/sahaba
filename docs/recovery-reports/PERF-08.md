# Phase Report — PERF-08 Queued notification fan-out

**Date:** 2026-12-10
**Status:** VERIFIED (DONE once merged and a queue worker is confirmed in production)
**Session scope:** PERF-08 (ADR-012)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-08 | PERF-08 (`docs/audit/2026-12-10-performance/README.md`) | VERIFIED | `tests/Feature/NotificationFanOutTest.php` (8 tests); the existing notification, routing, WhatsApp and announcement tests are green |

## 2. What changed

**ADR:** `docs/decisions/ADR-012-queued-notification-fan-out.md` (Accepted, owner approval 2026-12-10).

**Backend: new code in `app/Domain/Communication/FanOut/`**

| File | Purpose |
|---|---|
| `NotificationFanOut` | Request side. Chunks ids (500) and queues `DeliverNotificationBatch` with no database work. Entry points: `toUsers`, `toStudents`. |
| `AudienceResolver` | One batch of ids → `Delivery` objects. Students are routed to student and/or parents per OD-33, with a per-student dedupe key. |
| `NotificationDeliverer` | One batch: dedupe, preferences, bulk insert, channels. Fixed query count. |
| `NotificationLedger` | One indexed dedupe query, plus `insertOrIgnore` bulk insert of rows in the database-channel shape. |
| `ChannelDispatcher` | Email and WhatsApp with the same rules as before. WhatsApp settings (1 query) and parent profiles (1 query) are read once per batch, and only when needed. |
| `Delivery` | Value object for one notification. |
| `AudienceType` | Enum: `Users` or `Students`. |

**Backend: other new files**

- `app/Jobs/DeliverNotificationBatch.php`: the queued job.
  - Carries ids only. Runs inside `TenantRunner` and is queued `afterCommit`.
  - `tries=3`, backoff 30/120 s. `failed()` logs identifiers only.
- `app/Domain/Attendance/Services/SessionClosingService.php`: session end.
  - Bulk-inserts the absences in one transaction.
  - Reads `notify_parents_on_absence` once and queues the absence fan-out (key `attendance_absent:<session>`).

**Backend: changed files**

- `NotificationService`:
  - `send()` now delegates to `NotificationDeliverer`. It stays synchronous for one-off notifications, and a failure is still logged without breaking the action.
  - `gradesPublished()` queues the fan-out.
  - `alreadySent()` (the `LIKE` query) was removed.
- `AnnouncementService::publish`: a bell announcement now goes through `NotificationFanOut::toUsers` with the `announcement:<id>` key.
- `SessionController::end`: thin. It authorizes, calls the service and writes the audit entry.

**Migration:** `database/migrations/tenant/2026_12_10_000008_add_dedupe_key_to_notifications.php`

- Adds a nullable `dedupe_key` and the partial unique index `(notifiable_type, notifiable_id, dedupe_key) WHERE dedupe_key IS NOT NULL`.
- Reversible. No data is rewritten and there is no backfill (see ADR-012 §3).

**Endpoints:** no new or changed shapes. `openapi.yaml` now notes async delivery on `POST /announcements` and `POST /sessions/{id}/end`.

## 3. Commands run (exact) and results

```text
apps/api> vendor/bin/pint --test                                                   → passed
apps/api> DB_DATABASE=lms_test_perf08 php artisan test tests/Feature/NotificationFanOutTest.php → 8 passed (41 assertions)
apps/api> DB_DATABASE=lms_test_perf08 php artisan test --filter='Notification|Announcement|WhatsApp|CameraAttendance|Grad|Session'
          → 63 passed (run before the new test file existed)
apps/api> DB_DATABASE=lms_test_perf08 php artisan test                              → see the PR body (full suite)
```

## 4. Behavior verified

Queries per action for N recipients. Worker numbers are per batch of up to 500 ids.

| Action | Before (inside the HTTP request) | After: request | After: worker, per batch |
|---|---|---|---|
| Bell announcement to N users | ≈ 2N + 3: per user one `LIKE` dedupe and one insert, plus preferences and 2 settings | 0 notification queries. Queue pushes: ⌈N/500⌉ | ≈ 4: users, dedupe, preferences, insert |
| Grades published for N students (1 parent each) | ≈ 4 + 2N × (preferences + 2 settings + insert), so ≈ 8N, plus WhatsApp profile loads | 0 notification queries; the per-student analytics pushes are unchanged | ≈ 8–10: students with user/parents, dedupe, preferences, insert(s), and 2 more when WhatsApp applies |
| Session end, N absent | ≈ 13N: per student an insert, a settings read, 3 lazy loads and 2 sends | ≈ constant: session update, one absent-id select, ⌈N/500⌉ inserts, one setting | as for grades |

Tests in `tests/Feature/NotificationFanOutTest.php`:

- `test_publishing_a_bell_announcement_only_queues_and_costs_the_same_for_any_audience`: `Queue::fake`; 2 and 27 recipients cost the same number of queries; no rows are written in the request.
- `test_ending_a_session_bulk_records_absences_and_only_queues_the_notifications`: 2 and 20 absences cost the same number of queries; absences are recorded; one batch is queued with the session key.
- `test_the_audience_is_split_into_batches_of_500`: 1201 ids → 3 jobs.
- `test_a_batch_delivers_exactly_one_notification_per_person_and_a_retry_adds_nothing`
- `test_a_retried_batch_does_not_send_outbound_channels_twice`
- `test_student_batches_keep_od33_routing_links_text_and_preferences`
- `test_a_parent_of_two_children_gets_one_notification_per_child`
- `test_a_batch_only_reads_and_writes_its_own_tenant`
- Existing `NotificationRoutingTest`, `NotificationEventsTest`, `WhatsAppChannelTest`, `AnnouncementTest` and `CameraAttendanceScanTest`: unchanged and green.

## 5. Not done / limitations

- **Production must run a queue worker.** `QUEUE_CONNECTION` must not be `sync`, and `queue:work --queue=media,default` must run (ADR-012 §7). The queue name is unchanged, so `RUNBOOK.md` is unchanged.
- Email/WhatsApp are at most once across retries. A crash between the insert and the dispatch loses that person's outbound message. A user with in-app turned off has no ledger row, so a retried batch can email them again.
- No backfill of `dedupe_key` for old rows. `lms:notify-scheduled` may repeat one `subscription_expiring` in-app reminder after deploy.
- Small text change: when a student has no user account, `:student` renders as "الطالب" instead of an empty string. The grades path already did this.
- Not verified: a real worker against Redis or the database queue, and load with tens of thousands of recipients. Tests run with `QUEUE_CONNECTION=sync` and `Queue::fake`.

## 6. Discovered (new issues, not fixed)

- `TenantDatabaseManager::canCloneFromTemplate` compares the **count** of migration files with the template's migration count, not their names. In a shared test database whose `_tenant_template` was built from another branch, this hides a new migration: new tenants get cloned without it. `tenants:refresh-template` fixed it here.
- `SessionController::end` falls back to `teacher_staff_id` (a staff id) for `recorded_by_user_id`, which references `tenant_users`. This is pre-existing and kept as is.
- `gradesPublished` still queues one `ComputeStudentAnalytics` per student (debounced by `ShouldBeUnique`). This is N queue pushes per publish.
- Worktree setup: a `vendor` junction makes Composer's autoloader resolve `App\` to the main checkout. Copying `vendor/composer`, `vendor/autoload.php`, `vendor/bin` and `vendor/phpunit/phpunit` into the worktree avoids it.

## 7. Decisions needed

- Confirm production `QUEUE_CONNECTION` (Redis in `infrastructure/docker-compose.yml`) and that `lms_worker` is up and monitored before merging.
- Optional: decide whether to backfill `dedupe_key` for old rows.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-08 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md: not touched (no capability change; sibling PRs run in parallel)
- [x] changelog.md (PERF-08 entry)
- [x] openapi.yaml (async delivery note on 2 endpoints)
- [x] ADR-012
