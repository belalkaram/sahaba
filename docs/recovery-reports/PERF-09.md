# Phase Report — PERF-09 Database connections: persistent where safe

**Date:** 2026-12-10
**Status:** DONE (code + tests + docs; `DB_PERSISTENT` stays `false` by default — enabling it is an owner action on the server)
**Session scope:** PERF-09 (`docs/audit/2026-12-10-performance/README.md`)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-09 | PERF-09 | DONE | `tests/Feature/PersistentConnectionIsolationTest.php` (7 tests), `scripts/bench-db-connect.php` |

## 2. What changed

- `apps/api/app/Support/Database/SessionResettingPostgresConnector.php` (new) — extends Laravel's `PostgresConnector`. Only when the connection is persistent: `ROLLBACK` if a transaction is open (client-side check, no round trip), then `DISCARD ALL` (one round trip); the parent then sets `search_path` as before. If the pooled socket was closed by the server, reconnects once (PDO's liveness check reopens it).
- `apps/api/app/Providers/AppServiceProvider.php` — binds `db.connector.pgsql` to it (Laravel's `ConnectionFactory` uses that binding for every pgsql connection: control and tenant, first connect and every reconnect).
- `apps/api/app/Console/Commands/ProductionConfigCheck.php` — self-contained `warnPersistentConnectionsBehindPooler()`: a WARN line (never FAIL) when `DB_PERSISTENT=true` and a connection host contains `-pooler` or uses port 6432. Prints the host only.
- `apps/api/config/database.php` — comment only (points at the connector).
- `apps/api/scripts/bench-db-connect.php` (new) — times N tenant (re)connects with persistence off vs on.
- `apps/api/tests/Feature/PersistentConnectionIsolationTest.php` (new).
- No migration, no endpoint change.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf09 php artisan test tests/Feature/PersistentConnectionIsolationTest.php
          → 7 passed
          (with the connector binding commented out: 2 of the isolation tests fail — aborted-transaction
           error / inherited open transaction; proves they test the fix)
apps/api> DB_DATABASE=lms_test_perf09 php artisan test   → SEE PR / final report
apps/api> vendor/bin/pint --test <changed files>        → passed
apps/api> DB_DATABASE=lms_test_perf09 php scripts/bench-db-connect.php --n=300   (2 runs, sslmode=prefer)
          DB_PERSISTENT=false  avg 128.26 / 123.09 ms  p50 114.5 ms  p95 ~210 ms
          DB_PERSISTENT=true   avg   1.30 /   1.35 ms  p50   1.3 ms  p95 ~1.5 ms
          (sslmode=disable: off avg 114.6 ms, on 1.3 ms — the local server has no TLS, so prefer = plain TCP)
```

## 4. Behavior verified

**Where production's database lives (uncertain).** The repo says Neon: `DATABASE-PORTABILITY.md` ("Neon now"), `RUNBOOK.md` §architecture ("Neon today") and §Database connectivity, `.env.example` (Neon direct endpoint, `DB_SSLMODE=require`), the changelog's tenant-migration timeout on Neon, and `PostgresFastPath` ("about 0.5 s on Neon from the Gulf/Egypt" per round trip). The app itself moved to a VPS (`/www/wwwroot/api.sahabaplatform.com`, RUNBOOK 2026-12-01), but that section only says `DB_URL or DB_HOST/...`, and `deploy.yml` never touches the database host. So: most likely Neon (remote, TLS, direct endpoint), possibly a Postgres on the VPS. Run `php artisan lms:config:check` / `lms:db:check` on the server to know.

**Cost of one new session.**
- Remote TLS (Neon): TCP handshake (1 RTT) + TLS 1.3 (1 RTT) + startup + SCRAM-SHA-256 (2 RTT) + `set search_path` (1 RTT), plus Neon's proxy. At the ~100–500 ms RTT measured from the region this is the dominant per-request cost — and it is paid for the control **and** the tenant connection. Persistent: `DISCARD ALL` + `set search_path` = 2 RTT per connection (the reconnect in `TenantDatabaseManager::configureConnection` costs only those).
- Same host, TCP localhost: a fork + auth, typically ~2–5 ms on Linux; unix socket ~1–3 ms (no TCP). Gain from persistence: a few ms per request.
- This machine (Windows, local Postgres): ~115 ms per fresh session, because Windows Postgres starts a new process (no fork) per connection. That is NOT representative of a Linux VPS; the real gain must be measured on the server with `php scripts/bench-db-connect.php`.

**Persistent safety, before → after** (all on the same physical backend, asserted via `pg_backend_pid()`):
- Session reuse is real: PDO's persistent key is DSN + user + password, so `DB::purge('tenant')` + reconnect returns the same socket. Control (`<app>-control`) and tenant (`<app>-tenant`) differ in `application_name`, which is part of the DSN, so they never share a session (test `test_control_connection_never_shares_the_tenant_session_and_always_returns_to_public`).
- `search_path`: Laravel already ran `set search_path` on every connect (both connections have it configured; test `test_both_connections_always_set_an_explicit_search_path`). Before: if the reused session still had a transaction open, that `SET` ran inside it and a later rollback would restore the previous tenant's path. After: rollback first, then DISCARD, then SET.
- Open/aborted transaction: PHP 8.4 rolls back when the PDO object is freed, but not while it is still referenced (a shared handle, a dying request). Before: tenant B's connect failed with "current transaction is aborted", or (open transaction) B ran inside A's transaction and A's uncommitted write would be committed by a later COMMIT. After: rolled back; A's write is gone; B is not in a transaction (tests `test_tenant_b_gets_its_own_schema_after_tenant_a_left_an_aborted_transaction_locks_and_settings`, `test_an_uncommitted_write_of_tenant_a_is_rolled_back_not_inherited_by_tenant_b`).
- Session settings and advisory locks (probe before the fix): `SET statement_timeout` and a session advisory lock survived a purge/reconnect. After: `statement_timeout` back to `0`, zero advisory locks. This matters for `refreshTemplate()`'s `pg_advisory_lock(727001)`: a worker that died while holding it would otherwise block every later template refresh until the worker exits.
- Stale socket (server restart, Neon scale-to-zero): `test_a_pooled_session_closed_by_the_server_is_replaced_on_the_next_connect` terminates the backend and reconnects.
- Non-persistent (default): unchanged code path, no extra round trip.

## 5. Not done / limitations

- `DB_PERSISTENT` default stays `false` (as required). No production measurement (no server access).
- Persistent + pooled endpoint is unsupported; detection in `lms:config:check` is a host/port heuristic (warning only).
- `DISCARD ALL` costs one round trip per reuse; on a remote DB this is still far less than a new TLS session.
- Persistent sessions are per php-fpm worker, so the number of open sessions is `pm.max_children × 2` all the time (not only under load).

## 6. Discovered (new issues, not fixed)

- `apps/api/AGENTS.md` asks agents to install `laravel/boost` before working; not done (dependency change outside the task).
- Worktrees that link `apps/api/vendor` as a junction load `App\` classes from the main checkout (Composer resolves the autoload base dir through the junction's real path), so tests in such a worktree silently run the main checkout's app code. For this task `vendor/` was rebuilt with local `composer/`, `bin/`, `phpunit/` and junctions for the other packages, plus `composer dump-autoload`.

## 7. Decisions needed

- Owner: where does production Postgres run (Neon direct, Neon pooler, or Postgres on the VPS)? Recommendation: Neon direct → `DB_PERSISTENT=true` after the capacity check; VPS Postgres → optional; pooler → keep `false`.
- No ADR: no architecture change (no pooler added; the existing env flag is made safe and documented).

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-09 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md rows: none (no capability change)
- [x] changelog.md (PERF-09)
- [ ] openapi.yaml: no endpoint change
- [ ] ADR: none
- [x] `apps/api/.env.example` (DB section), `infrastructure/RUNBOOK.md` (new DB subsection)
