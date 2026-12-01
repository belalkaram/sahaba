# Database Setup & Portability (PostgreSQL — Neon now, any provider later)

Decision record: `docs/decisions/ADR-002-postgres-schema-per-tenant-and-provider-portability.md`

## 1. Model

| Layer | Where | How it is selected |
|---|---|---|
| Control plane (tenants, domains, platform users/tokens, audit logs, support access, settings, queue/cache/session tables) | Postgres schema `public` | default connection (`DB_CONNECTION=pgsql`, `DB_URL`) |
| Tenant data (users, students, courses, attendance, billing, exams, ...) | one Postgres schema per tenant: `tenant_<slug>` | `tenant` connection; `search_path` = that schema only |

Tenant context is resolved first (`TenantResolutionMiddleware`) and only then is the `tenant` connection pointed at the schema. No tenant context → no tenant data.

## 2. Configuration (the only thing that changes between providers)

`apps/api/.env`:

```dotenv
DB_CONNECTION=pgsql
DB_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require   # DIRECT (non-pooled) endpoint
DB_SSLMODE=require
# DB_TENANT_URL=...   # optional, defaults to DB_URL
```

Neon: Console → project → **Connect** → untick *Connection pooling* → copy the string. Pooled endpoints (`-pooler` host) must not be used for the app: `search_path` and the advisory locks taken by `artisan migrate` are session features.

`neon deploy` writes the Neon variables into `.env.local`/`.env`; map the direct connection string to `DB_URL`.

## 3. First-time setup on a new database

```bash
cd apps/api
php artisan migrate --force          # control plane
php artisan lms:migrate-tenants      # creates/updates every tenant schema
php artisan lms:db:check             # must exit 0
```

New tenants are created through the platform console/API (`TenantProvisioningService`): it creates the schema, runs the tenant migrations and seeds roles.

## 4. Local development on PostgreSQL (ADR-011)

PostgreSQL is the only engine, also on a developer machine. On Windows (Laragon + PostgreSQL 18 service `postgresql-x64-18`):

1. Create the role and the two databases once, as the `postgres` admin (psql asks for its password):
   ```powershell
   & 'C:\Program Files\PostgreSQL8in\psql.exe' -h 127.0.0.1 -U postgres -c "CREATE ROLE lms LOGIN CREATEDB PASSWORD '<choose one>'"
   & 'C:\Program Files\PostgreSQL8in\createdb.exe' -h 127.0.0.1 -U postgres -O lms lms
   & 'C:\Program Files\PostgreSQL8in\createdb.exe' -h 127.0.0.1 -U postgres -O lms lms_test
   ```
2. `apps/api/.env`: `DB_CONNECTION=pgsql`, `DB_HOST=127.0.0.1`, `DB_PORT=5432`, `DB_DATABASE=lms`, `DB_USERNAME=lms`, `DB_PASSWORD=<the password>`, `DB_SSLMODE=prefer`, empty `DB_URL`.
3. `php artisan migrate --force && php artisan db:seed` (demo academy `almustaqbal`).

## 5. Switching to another provider (Neon → anything)

1. Create the new Postgres database/role (needs `CREATE` on the database).
2. Dump from the old one:
   ```bash
   pg_dump --format=custom --no-owner --no-privileges "$OLD_DB_URL" > lms.dump
   ```
3. Restore into the new one:
   ```bash
   pg_restore --no-owner --no-privileges --dbname="$NEW_DB_URL" lms.dump
   ```
4. Put the new string in `DB_URL` (and `DB_TENANT_URL` if used), restart api/worker/scheduler.
5. `php artisan lms:db:check` → must exit 0. No code change is involved.

Alternative without a dump: run section 3 on the empty target and replay data with your own ETL. The dump route is the supported one (it carries the control plane and all tenant schemas in one consistent snapshot).

## 6. Backup & restore

| Scope | Tool |
|---|---|
| Whole system (control plane + all tenants), nightly | `infrastructure/scripts/backup.sh` / `restore.sh` (`pg_dump`/`pg_restore`, AES-256 encrypted) |
| One tenant | `TenantBackupService` (`pg_dump --schema=tenant_x`; restore drops and recreates only that schema) |
| Point-in-time | provider feature (Neon branching/PITR) — complements, does not replace, the dumps |

## 7. Operating limits to know

- Dropping a tenant is done table by table (a single `DROP SCHEMA ... CASCADE` exhausts `max_locks_per_transaction`).
- The runtime role needs `CREATE` on the database.
- Thousands of tenants in one database slow catalog operations (see ADR-002 for the exit path).
- Neon computes scale to zero: the first request after idle pays a cold start; keep health checks tolerant.

## 8. Running the test-suite

Tests run on PostgreSQL only, on a disposable database whose name contains `_test` (`tests/TestCase.php` refuses anything else, so `RefreshDatabase` can never empty `lms` or production). Every schema a test creates is dropped in `tearDown`.

```bash
cd apps/api
php artisan test            # uses lms_test (phpunit.xml) + DB_USERNAME/DB_PASSWORD/DB_HOST from .env
```

- Backup tests call `pg_dump`/`pg_restore`: on Windows add `C:\Program Files\PostgreSQL8in` to `PATH`.
- Two runs at the same time need two databases: `createdb -U lms lms_test_b`, then `DB_DATABASE=lms_test_b php artisan test`.
- CI runs the same suite on a `postgres:16` service (`.github/workflows/ci.yml`).
