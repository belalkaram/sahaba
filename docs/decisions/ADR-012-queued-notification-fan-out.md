# ADR-012 — Queued, batched notification fan-out

**Status:** Accepted (owner approved queueing, 2026-12-10)
**Date:** 2026-12-10
**Related:** PERF-08 (`docs/audit/2026-12-10-performance/README.md`), OD-33 / P9 (parent link, student/parent routing, WhatsApp adapter), R8-1 (notification preferences), OD-37 (announcements), ADR-002 (schema per tenant)

## Context

`NotificationService::send()` delivered every recipient inside the HTTP request. Per call it read two tenant settings
(uncached). Per recipient it ran:

- an "already sent?" query using `data LIKE '%"<key>"%'`, which no index can serve;
- one `INSERT` through Laravel's database channel (`$user->notify()`);
- `loadMissing('parentProfile')` when WhatsApp applied;
- one dispatch per email/WhatsApp job.

Three callers send to whole audiences from the request:

- `AnnouncementService::publish` (bell announcements, the whole academy possible);
- `NotificationService::gradesPublished`, one `sendToStudent` per student, so two `send()` calls (student, parents);
- `SessionController::end` with `mark_absent_remaining`. Per absent student it did one attendance `INSERT`, one settings
  read and one `sendToStudent`.

For N recipients a publish cost roughly 3–5·N queries in the request. With audiences of tens of thousands, the request
times out and the database is saturated.

## Decision

### 1. Split the work: request persists, worker delivers

- The request validates, saves the business action (announcement + `announcement_recipients`, grades, absences) and
  queues the delivery. It does no notification queries.
- `App\Domain\Communication\FanOut\NotificationFanOut` is the request-side API:
  - `toUsers(event, userIds, params, url, dedupeKey)`: same text and link for everyone (bell announcements).
  - `toStudents(event, studentIds, params, url, dedupeKey)`: each student routed to the student and/or the parents per
    `NotificationCatalog::recipients()` (OD-33), with the student's name in the text.
- It splits the ids into batches of **500** (`BATCH_SIZE`) and queues one `App\Jobs\DeliverNotificationBatch` per batch.
- The job carries only ids: tenant id, event, audience type, recipient ids, template params, link and dedupe key. It
  never carries models, emails or phone numbers.
- The job is queued `afterCommit`, so it never runs against a transaction that is later rolled back.

### 2. The worker, per batch (fixed query cost, whatever the batch size)

`DeliverNotificationBatch` → `TenantRunner` (tenant context, see §5) → `AudienceResolver` → `NotificationDeliverer`.

| Step | Class | Queries |
|---|---|---|
| Load the batch's people (users; or students with user + parents.user) | `AudienceResolver` | 1 (users) / 4 (students) |
| Skip `(person, dedupe key)` pairs already delivered | `NotificationLedger::withoutDelivered` | 1 (indexed) |
| Read preferences for the event | `NotificationDeliverer` | 1 |
| Bulk-insert the in-app rows | `NotificationLedger::record` | 1 per 500 rows |
| WhatsApp settings + parent profiles (only when the event has a WhatsApp template and someone has a phone) | `ChannelDispatcher` | 0 or 2 |
| Email / WhatsApp | `ChannelDispatcher` | one queued job per message, unchanged (`SendNotificationEmail`, `SendWhatsAppMessage`) |

- Rows are written in the same shape as Laravel's database channel (`type`, `notifiable_*`, JSON `data` including
  `dedupe_key`), so the bell (`NotificationController`) and `AnnouncementService::markBellRead` read them unchanged.
- `NotificationService::send()` stays for one-off notifications (payment approved, application received, …). It runs
  synchronously through the same `NotificationDeliverer`, so routing rules exist in one place only.
- `sendToStudent()` is unchanged for single students.

### 3. Dedupe column and idempotency

- Tenant migration `2026_12_10_000008_add_dedupe_key_to_notifications`:
  - nullable `notifications.dedupe_key`;
  - partial unique index `(notifiable_type, notifiable_id, dedupe_key) WHERE dedupe_key IS NOT NULL`.
- The dedupe check is one `WHERE notifiable_id IN (…) AND dedupe_key IN (…)` per batch, served by that index. The
  `LIKE` on JSON is gone.
- Every fan-out has a dedupe key:
  - the business key when there is one: `announcement:<id>`, `attendance_absent:<session id>`;
  - otherwise a generated `<event>:<uuid7>`, for example for each grades publish.
- For student audiences the per-person key is `<key>:<student id>`. A parent of two targeted children still gets one
  notification per child, as before. A person reached twice for the same student gets one.
- **Retries never double-deliver in-app.** Already-recorded pairs are filtered out, and the insert is `INSERT … ON
  CONFLICT DO NOTHING` (`insertOrIgnore`). This also covers two copies of the same job running at the same time.
- **Email/WhatsApp are at most once per retry.** The in-app row is written before the outbound jobs are queued. A batch
  that fails after its insert is retried, finds the rows and does not message those people again. The trade-off: a
  crash between the insert and the dispatch loses that person's email/WhatsApp, rather than sending it twice. A second
  paid WhatsApp to a parent is worse than a missing one.
- Exception: a person whose preference turns in-app off has no row, so a retried batch can email them again (rare:
  needs both that preference and a failed batch).
- **No backfill.** Rows written before the migration keep the key inside `data` only:
  - They still display and still mark announcements seen.
  - They are not matched by the new lookup. Announcements are delivered once at publish, so nothing re-sends them.
  - The only repeating sender is `lms:notify-scheduled` (`subscription_expiring:<id>`, daily). It may remind an
    already-reminded subscription once more after deploy. That costs one extra in-app reminder.
  - A backfill (parsing JSON on every tenant's notifications at migrate time, with possible legacy duplicates violating
    the new unique index) is riskier than that.

### 4. Ordering, failures, logging

- No ordering is guaranteed between batches of one fan-out, or between fan-outs. Each notification is independent, and
  the bell orders by `created_at`.
- Batch job: `tries = 3`, backoff 30 s / 120 s, timeout 300 s.
  - A person's channel dispatch failure is logged and does not stop the batch.
  - Infrastructure errors (database down) fail the batch and it is retried (idempotent, §3).
  - After the last try, `failed()` logs tenant id, event, audience type, recipient count, dedupe key and the error.
- Logs never contain names, emails, phone numbers, message text or tokens.
- The synchronous `send()` keeps its rule: a notification failure never breaks the business action (logged, returns 0).

### 5. Tenant isolation in the worker

- The job resolves `Tenant::find($tenantId)` from the control database and runs everything inside
  `TenantRunner::run()`, which points the `tenant` connection at that tenant's schema and restores the previous one.
  This is the same pattern as `ImportStudentsCsv`, `SendWhatsAppMessage` and `ComputeStudentAnalytics`.
- Ids are looked up inside that schema only. An id from another tenant matches nothing. The tenant id is taken from the
  server-side `TenantContext` at dispatch, never from the client.

### 6. What the user sees

- The action answers as soon as it is saved: "published", grades published, "N students marked absent". Response
  shapes are unchanged.
- Notifications appear on the bell and channels a few seconds later, once the worker reaches the batch.
  `docs/backend/openapi.yaml` notes this on `POST /announcements` and `POST /sessions/{id}/end`.

### 7. Production requirement: a queue worker must run

- Delivery now depends on the worker. `QUEUE_CONNECTION` must not be `sync` in production (default `database`; Redis
  in Docker). `php artisan queue:work --queue=media,default` (`lms_worker`, `infrastructure/RUNBOOK.md`) must be running.
- The batches use the `default` queue, so the worker command is unchanged. The worker already had to run for emails,
  WhatsApp, reports and analytics.
- If the worker is down, actions still succeed. Notifications wait in the queue and are delivered when it comes back.
  Queue depth appears on the platform dashboard.
- `sync` keeps working in local development and tests (`phpunit.xml` sets it): the batch then runs right after the
  request's transaction commits, in the same process.

## Alternatives considered

- **Keep it synchronous but batched (bulk insert in the request).** Fewer queries, but the request still grows with the
  audience and holds the HTTP worker. Rejected for tens of thousands of recipients.
- **One job per recipient.** Simple, but 10 000 queue rows per publish and no batching of dedupe/preferences. Rejected.
- **One job per fan-out that resolves the whole audience.** A single long job is a single point of failure, cannot run
  in parallel and retries everything. Batches of 500 bound the retry cost and parallelise across workers.
- **Laravel `Bus::batch`.** Needs the `job_batches` table and gives progress tracking nobody needs yet. It can be
  layered on later without changing the job.
- **Keep `LIKE` and add a trigram/GIN index.** Still a JSON-text scan heuristic, and gives no idempotent insert.
  Rejected.

## Consequences

- Migration: one tenant migration (nullable column + partial unique index). Reversible. No data rewritten.
- Security: tenant isolation as §5. The job payload holds ids and template params only (the same params the WhatsApp
  job already carried). No new endpoint, permission or scope.
- Frontend: none. The bell already polls. Delivery is a few seconds later.
- Operations: the queue worker is now required for in-app announcements/grades/absences too (§7).
- Tests: `tests/Feature/NotificationFanOutTest.php`:
  - the request only dispatches (`Queue::fake`);
  - constant query count for different audience sizes (publish, session end);
  - batching by 500;
  - exactly one row per person;
  - a retry adds nothing and sends no second email;
  - OD-33 routing, links and preferences;
  - one notification per child;
  - cross-tenant.
- The existing notification, routing, WhatsApp and announcement tests stay green.

## Implementation tasks

- PERF-08 in `prompts/recovery/03-PROGRESS-TRACKER.md`; report `docs/recovery-reports/PERF-08.md`.
