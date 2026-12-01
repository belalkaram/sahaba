# ADR-011 — PostgreSQL is the only database engine (SQLite removed)

**Status:** Accepted (owner request, 2026-12-02)
**Date:** 2026-12-02
**Supersedes:** the SQLite part of ADR-002 ("sqlite: one file per tenant, local development and the test-suite")
**Related:** PROD-ENV-1, PG-ONLY-1

## Context

Production runs on PostgreSQL on the VPS: the control plane lives in `public`, and each tenant has its own schema (ADR-002).
Local development and the automated tests still ran on SQLite (one file per tenant).

Running two engines caused bugs that only showed up on the server, because SQLite accepts things Postgres rejects:
- loose timestamp comparisons;
- `try { dropUnique } catch` inside a migration.

It also left traces in the product:
- the super admin dashboard showed made-up `tenant_<slug>.sqlite` names;
- CI kept a separate Postgres job whose guard test always failed.

The owner installed PostgreSQL locally and asked for SQLite to be removed completely, with no trace left.

## Decision

- **One engine, everywhere:** production, local development (Laragon + PostgreSQL 18, database `lms`) and tests (database `lms_test`) all run on PostgreSQL.
- **No SQLite code paths:**
  - `TenantDatabaseManager` refuses any tenant driver other than `pgsql` (fail closed). The per-tenant file logic is gone.
  - `TenantBackupService` only uses `pg_dump`/`pg_restore`.
  - The `sqlite` connection and `TENANTS_PATH` are gone from `config/database.php`. The tenant driver is fixed to `pgsql`.
  - `lms:db:copy-from-sqlite` is deleted: local data starts fresh from migrations and seeders.
- **Tests** run on a dedicated Postgres database whose name must contain `_test`:
  - `phpunit.xml` uses `lms_test` and forces `DB_CONNECTION=pgsql` and empty `DB_URL`/`DB_TENANT_URL`.
  - `tests/TestCase.php` refuses to start on any other database, so `RefreshDatabase` can never empty `lms` or production.
  - `tearDown` drops every tenant schema a test created.
  - `StudentRegistrationTest` guards that the run is local, disposable and Postgres.
- **CI:** one backend job on a `postgres:18` service (Pint + PHPUnit). E2E uses its own `lms_e2e` database.
- **Docker:** the API image no longer installs `sqlite-dev`, `sqlite-libs` or `pdo_sqlite`.

## Consequences

- A developer needs a local PostgreSQL to run the app or the tests. The setup is in `docs/infrastructure/DATABASE-PORTABILITY.md`.
- Two test runs at the same time must use two databases (for example `DB_DATABASE=lms_test_b`). They would otherwise drop each other's schemas.
- Tests are slower than in-memory SQLite, but they exercise the production engine, including `PostgresFastPath`, which used to be skipped locally.
- Backup tests need `pg_dump`/`pg_restore` on `PATH`. On Windows that is `C:\Program Files\PostgreSQL\18\bin`.
