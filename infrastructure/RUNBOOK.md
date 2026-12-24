# Production Runbook — Multi-Tenant LMS Platform

**Status:** M13 Production Hardening — IMPLEMENTED  
**Audience:** DevOps, Platform Engineers, On-call Responders  
**Last Updated:** 2026-09-30

---

## Table of Contents

1. [Stack Overview](#stack-overview)
2. [Deployment](#deployment)
3. [Health Monitoring](#health-monitoring)
4. [Backup & Restore](#backup--restore)
5. [Tenant Management](#tenant-management)
6. [Incident Response](#incident-response)
7. [Rollback Procedure](#rollback-procedure)
8. [Secrets Rotation](#secrets-rotation)
9. [Scaling](#scaling)
10. [Log Access](#log-access)

---

## 1. Stack Overview

```
Internet → Nginx (TLS termination, rate limiting)
              ├── /api/*  → PHP-FPM (Laravel 13 — apps/api)
              └── /*      → Next.js 16 (apps/web)

Laravel → PostgreSQL via DB_URL (control plane in `public`, one schema per tenant; provider-agnostic — Neon today)
Laravel → Redis 7.4 (cache, sessions, queues)
Laravel → Queue Worker (report generation, async jobs)
```

**Container names:**
| Container    | Role                     |
|-------------|--------------------------|
| `lms_nginx` | Reverse proxy / TLS      |
| `lms_api`   | PHP-FPM application      |
| `lms_worker`| Queue worker             |
| `lms_web`   | Next.js frontend         |
| `lms_postgres` | Optional local Postgres (`--profile local-db`); production uses the managed Postgres in `DB_URL` |
| `lms_redis` | Redis 7.4 cache/queue    |

---

## 2. Deployment

### First-time Setup

```bash
# 1. Clone repository
git clone <repo_url> /opt/lms
cd /opt/lms

# 2. Configure secrets
cp infrastructure/.env.production.example .env
nano .env   # Fill in ALL required secrets

# 3. Create TLS cert directory (mount real certs here)
mkdir -p infrastructure/certs
# Place fullchain.pem and privkey.pem from Let's Encrypt or your CA

# 4. Deploy
bash infrastructure/scripts/deploy.sh
```

### Standard Deployment (CI/CD)

```bash
# Triggered automatically by push to main/master via GitHub Actions
# Manual trigger:
IMAGE_TAG=abc1234 bash infrastructure/scripts/deploy.sh
```

### Post-deployment Verification

```bash
# API health
curl -s https://yourdomain.com/api/v1/health | jq .

# Detailed health report
docker exec lms_api php artisan lms:health-report

# Tenant audit
docker exec lms_api php artisan lms:tenant-audit
```

### No localhost URLs, PostgreSQL only (VPS, 2026-12-01)

The live server (`/www/wwwroot/api.sahabaplatform.com`) must run on PostgreSQL with real URLs. The API `.env` needs:

```bash
APP_URL=https://api.sahabaplatform.com
WEB_APP_URL=https://sahabaplatform.com
APP_ENV=production
APP_DEBUG=false
CORS_ALLOWED_ORIGINS=https://sahabaplatform.com,https://www.sahabaplatform.com
CORS_ALLOWED_ORIGIN_PATTERNS="#^https://([a-z0-9-]+\.)?sahabaplatform\.com$#"
TRUSTED_PROXIES=127.0.0.1,::1
SESSION_SECURE_COOKIE=true
TELESCOPE_ENABLED=false
INTEGRATIONS_WEBHOOK_SECRET=CHANGE_ME_STRONG_WEBHOOK_SECRET
DB_CONNECTION=pgsql   # + DB_URL or DB_HOST/DB_DATABASE/DB_USERNAME/DB_PASSWORD
# GOOGLE_REDIRECT_URI may be left unset: it defaults to ${APP_URL}/api/v1/integrations/google/callback
```

The production Nginx vhost template for the API lives at `infrastructure/nginx/api.sahabaplatform.com.conf` (document root `/www/wwwroot/api.sahabaplatform.com/public`, HTTPS redirect, security headers, and `deny all` for `.env`, `.git`, `storage`, `vendor`, and debug paths).

Then, on the server:

```bash
cd /www/wwwroot/api.sahabaplatform.com
php artisan config:cache
php artisan lms:config:check                           # every line must be OK (the deploy prints it as a warning)
php artisan lms:tenants:replace-dev-domains            # dry run: lists <slug>.localhost domains already stored
php artisan lms:tenants:replace-dev-domains --apply    # rewrites them to <slug>.sahabaplatform.com (audited)
```

### Cache, rate limiter and queue on Redis (PERF-02)

Every API request goes through the rate limiter (`throttle:api`). On `CACHE_STORE=database` that costs 8 queries on the control database per request, one of them a `SELECT … FOR UPDATE`, so parallel requests of one token wait on each other. Production should keep cache, limiter and queue in Redis. Recommended server `.env` lines:

```bash
CACHE_STORE=redis
CACHE_LIMITER_STORE=redis      # rate limiter store; empty = same as CACHE_STORE
QUEUE_CONNECTION=redis         # needs a running queue worker (see "Queue worker" below)
REDIS_CLIENT=phpredis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=CHANGE_ME_SECURE_REDIS_PASSWORD   # the requirepass of the Redis server
# REDIS_DB=0  REDIS_CACHE_DB=1   (defaults: queue on db 0, cache + limiter on db 1)
```

`CACHE_DRIVER` is ignored by Laravel 11+; the variable is `CACHE_STORE`.

Install and verify Redis on the aaPanel VPS:

1. aaPanel → App Store → install **Redis**; in its settings set a password (`requirepass`) and keep it bound to `127.0.0.1`.
2. aaPanel → App Store → the PHP version used by the site → Settings → Install extensions → **redis** (this is `phpredis`, required by `REDIS_CLIENT=phpredis`).
3. Check, on the server:

```bash
redis-cli -a "$REDIS_PASSWORD" ping                    # PONG
php -m | grep -i redis                                 # redis (CLI); check the FPM version too in aaPanel
cd /www/wwwroot/api.sahabaplatform.com
php artisan config:cache
php artisan tinker --execute="Cache::store('redis')->put('perf02', 'ok', 10); echo Cache::store('redis')->get('perf02');"   # ok
php artisan lms:config:check                           # the CACHE_STORE / CACHE_LIMITER_STORE / QUEUE_CONNECTION lines show OK, not WARN
```

`lms:config:check` only **warns** (never fails) about `database`/`file` cache or limiter stores and `database`/`sync` queues: they are slower, not unsafe.

With `QUEUE_CONNECTION=redis`, the worker (aaPanel Supervisor: `php artisan queue:work --queue=media,default`) must be restarted (`php artisan queue:restart`). Jobs already waiting in the `jobs` table are not moved: let the old worker drain them first (`php artisan queue:work database --stop-when-empty`).

Rollback: set `CACHE_STORE=database`, remove `CACHE_LIMITER_STORE` (or set it to `database`), set `QUEUE_CONNECTION=database`, then `php artisan config:cache` and `php artisan queue:restart`. Nothing in the cache is durable data; losing it only resets rate-limit counters and cached values.

### Persistent database connections (`DB_PERSISTENT`, PERF-09)

Default `false`: every request opens two Postgres sessions (control + tenant) and closes them at the end. With `DB_PERSISTENT=true` each php-fpm worker keeps its two sessions open and reuses them; on every reuse the app runs `ROLLBACK` (only if a transaction was left open) and `DISCARD ALL`, then sets `search_path` again, so no tenant schema, setting, lock or transaction from the previous request survives (`App\Support\Database\SessionResettingPostgresConnector`, `tests/Feature/PersistentConnectionIsolationTest.php`).

| Where the database is | `DB_PERSISTENT` | Why |
| --- | --- | --- |
| Remote over TLS, direct endpoint (Neon direct, RDS, another server) | `true` | Saves TCP + TLS + SCRAM auth (several network round trips) per session, twice per request |
| Same host as PHP (localhost TCP or unix socket) | optional | A local connect costs a few ms on Linux; small gain |
| Pooled endpoint (Neon `-pooler` host, pgbouncer transaction mode, port 6432) | `false` | The session is not ours between statements; `lms:config:check` prints a WARN line |

Before enabling, check capacity: `pm.max_children` (php-fpm pool) × 2 + queue workers + scheduler + admin sessions must stay below the server's limit:

```bash
grep -E '^pm.max_children' /etc/php/*/fpm/pool.d/*.conf   # path depends on the panel (aaPanel: /www/server/php/<ver>/etc/php-fpm.conf)
psql "$DB_URL" -c 'show max_connections'                  # Neon: depends on the compute size
psql "$DB_URL" -c "select application_name, count(*) from pg_stat_activity group by 1"   # lms-control / lms-tenant
```

Enable: set `DB_PERSISTENT=true`, `php artisan config:cache`, reload php-fpm. Roll back: set `DB_PERSISTENT=false`, `php artisan config:cache`, reload php-fpm (the reload closes the kept sessions). Measure locally with `php scripts/bench-db-connect.php`.

---

## 3. Health Monitoring

### Health Endpoint (external probe)

```
GET /api/v1/health
```

**Expected response (200):**
```json
{
  "data": {
    "status": "healthy",
    "services": { "database": "ok", "cache": "ok" },
    "version": "1.0.0",
    "environment": "production"
  }
}
```

**Alert threshold:** Non-200 for >30 seconds → PagerDuty/alert.

### Internal Health Report (Artisan)

```bash
# Human-readable table
docker exec lms_api php artisan lms:health-report

# JSON for monitoring agent
docker exec lms_api php artisan lms:health-report --json
```

Checks:
- `control_database` — Postgres connectivity + tenant count
- `cache` — Redis read/write roundtrip
- `queue_depth` — Pending and failed job count
- `tenant_count` — Active vs total tenants
- `config_invariants` — APP_DEBUG, APP_KEY, SESSION_DRIVER

### Cron Health Check Schedule

Add to server crontab:
```cron
*/5 * * * * docker exec lms_api php artisan lms:health-report --json >> /var/log/lms/health.log 2>&1
0 2 * * *   bash /opt/lms/infrastructure/scripts/backup.sh >> /var/log/lms/backup.log 2>&1
```

---

## 4. Backup & Restore

### Automatic Backup

Runs daily at 02:00 via cron. Backs up:
- Control plane DB (`lms_control`)
- All tenant databases (`tenant_*`)
- Redis snapshot
- Creates encrypted manifest

**Encryption:** AES-256-CBC with PBKDF2 key derivation.  
**Retention:** 30 days (configurable via `BACKUP_RETENTION_DAYS`).

### Manual Backup

```bash
BACKUP_STORAGE_PATH=/var/backups/lms \
BACKUP_ENCRYPTION_KEY="$(grep BACKUP_ENCRYPTION_KEY .env | cut -d= -f2)" \
DB_URL="$(grep '^DB_URL=' .env | cut -d= -f2-)" \
bash infrastructure/scripts/backup.sh
```

### Restore from Backup

```bash
# List available backups
ls /var/backups/lms/

# Dry run (no data changed)
bash infrastructure/scripts/restore.sh 20261015_020000 --dry-run

# Actual restore (requires confirmation)
bash infrastructure/scripts/restore.sh 20261015_020000
```

> [!CAUTION]
> Restore overwrites existing databases. Always dry-run first and ensure the application is in maintenance mode.

### Maintenance Mode

```bash
# Enable maintenance mode
docker exec lms_api php artisan down --render="errors::503" --retry=60

# Disable maintenance mode
docker exec lms_api php artisan up
```

---

## 5. Tenant Management

### View all tenants

```bash
docker exec lms_api php artisan lms:tenant-audit
```

### Provision a new tenant

```bash
docker exec lms_api php artisan tenant:provision \
  --name="School Name" \
  --slug="school-slug" \
  --domain="school.yourdomain.com"
```

### Run tenant migrations

```bash
# All tenants
docker exec lms_api php artisan tenant:migrate --all

# Specific tenant
docker exec lms_api php artisan tenant:migrate --tenant=school-slug
```

---

### Academy capacity (ADR-006)

- Seats: a student is a code; seats used = students + extra live codes (second devices). Only the platform super admin raises a quota: `/platform/capacity` (requests inbox, per-academy limit, default for new academies).
- After deploying 2026-11-12: run `php artisan migrate` (adds `tenants.seat_quota`, `capacity_requests`) and `php artisan lms:migrate-tenants` (announcements tables). Set the default quota in `/platform/capacity` before new academies register (default is 0).
- Existing academies get a quota equal to their usage on the first check (audited as `tenant.seat_quota.initialised`).
- `CAPACITY_ENFORCED=false` turns enforcement off (used by the test suite only; never in production).

## 6. Incident Response

### API is returning 502 Bad Gateway

```bash
# 1. Check API container
docker ps | grep lms_api
docker logs lms_api --tail=50

# 2. Restart API
docker compose -f infrastructure/docker-compose.yml restart api

# 3. Check PHP-FPM health
docker exec lms_api php-fpm -t
```

### Database connectivity lost

```bash
# 1. Verify the database from the API container (control plane + every tenant schema)
docker exec lms_api php artisan lms:db:check

# 2. Test the raw connection (uses the same DB_URL as the app)
docker exec lms_api sh -c 'psql "$DB_URL" -c "select 1"'

# 3. Managed provider (Neon): check the provider status page and that the compute is not suspended/over quota.
#    Local Postgres (profile local-db): docker compose --profile local-db restart postgres
```

### Redis down / cache miss storm

```bash
# 1. Check Redis
docker logs lms_redis --tail=20
docker exec lms_redis redis-cli -a "$REDIS_PASSWORD" ping

# 2. Flush rate-limit counters if needed (not cache)
docker exec lms_redis redis-cli -a "$REDIS_PASSWORD" FLUSHDB
```

### Background processes (R8)

Reports, notification emails and analytics run on the queue. Without a worker, reports stay in `queued` and emails are not sent.

```bash
php artisan queue:work --queue=media,default   # worker (lms_worker in Docker); `media` = Drive finalise/processing jobs (ADR-009)
php artisan schedule:work   # scheduler (lms_scheduler in Docker)
```

Scheduled commands: `lms:sessions:close-due` (every five minutes), `lms:notify-scheduled` (hourly), `lms:compute-analytics` (02:00 daily), `lms:refresh-platform-metrics` (hourly), `tenants:refresh-template` (hourly safety net).

**Tenant clone template (pgsql):** new schools are provisioned by cloning the `_tenant_template` schema (seconds) instead of replaying every tenant migration (minutes on a remote DB). It is refreshed automatically: after every plain `php artisan migrate`, at the start of `lms:migrate-tenants`, and hourly by the scheduler. Nothing to run by hand; `php artisan tenants:refresh-template` exists to force it. Disable cloning with `DB_TENANT_TEMPLATE=false`.

On every deploy, migrate the Control DB **and** all tenant databases:

```bash
php artisan migrate --force
php artisan lms:migrate-tenants
```

Email uses `MAIL_MAILER` (`log` until SMTP credentials are configured). Queue backlog and failed jobs appear on the platform dashboard.

### Queue worker crashed

```bash
# 1. Check worker
docker ps | grep lms_worker
docker logs lms_worker --tail=30

# 2. List failed jobs
docker exec lms_api php artisan queue:failed

# 3. Retry all failed jobs
docker exec lms_api php artisan queue:retry all

# 4. Restart worker
docker compose -f infrastructure/docker-compose.yml restart worker
```

---

### Incident 2026-11-30 — page without CSS, 500 on `/_next/static/*`

**Symptom:** the live site renders without styles; the browser console shows `500` for `/_next/static/chunks/*.css|js` and `ChunkLoadError`.

**Cause:** the web deploy (`.github/workflows/deploy.yml`, job `deploy-web`) rsyncs the new build over `/www/wwwroot/sahabaplatform.com` with `--delete`, then is supposed to restart the Next.js process. The restart ran only `if command -v pm2`; on the server `pm2` was not on the PATH of the non-interactive SSH shell, so the step was skipped **silently** and the deploy still showed green. The old process kept serving HTML for the old build, whose chunk files rsync had just deleted.

**Immediate fix:** restart the web app on the server (aaPanel → Website → Node project → Restart, or `pm2 restart sahaba-web`). Hard-refresh the browser.

**Prevention (in the workflow now):**
- The restart step looks for `pm2` in the usual server paths and **fails the deploy** if it cannot restart the app.
- A final step, *Verify the live site serves this build*, checks that the live site serves the new build id and that every CSS/JS file the home page references answers `200`; otherwise the deploy turns red.

### Incident 2026-12-01 — same symptom, restart skipped by the deploy action

The deploy action reported success but its after-script never ran, so the old build kept running. The new verify step turned the deploy red; re-running the web job fixed it. The restart is now its own step (**Restart web app**) using plain `ssh` with `set -euo pipefail`, so any failure fails the deploy.

## 7. Rollback Procedure

```bash
# 1. Pull previous image tag
IMAGE_TAG=<previous_sha> bash infrastructure/scripts/deploy.sh

# OR roll back via Docker:
docker compose -f infrastructure/docker-compose.yml \
  up -d --no-build \
  --scale api=0 --scale web=0

docker tag ghcr.io/<org>/lms/api:<previous_sha> ghcr.io/<org>/lms/api:latest
docker tag ghcr.io/<org>/lms/web:<previous_sha> ghcr.io/<org>/lms/web:latest

docker compose -f infrastructure/docker-compose.yml up -d

# 2. If DB migration needs rollback
docker exec lms_api php artisan migrate:rollback --step=1
```

---

## 8. Secrets Rotation

| Secret | How to Rotate |
|--------|--------------|
| `APP_KEY` | `php artisan key:generate --show` → update .env → `config:clear` |
| `DB_URL` (password) | Rotate in the DB provider console + .env + restart api, worker, scheduler |
| `REDIS_PASSWORD` | Update Redis config + .env + restart api, worker |
| `BACKUP_ENCRYPTION_KEY` | Rotate on a scheduled basis; re-encrypt old backups |
| Webhook secrets | Update in .env + provider dashboard simultaneously |

> [!WARNING]
> Rotating `APP_KEY` invalidates all encrypted values (sessions, encrypted fields). Schedule maintenance window.

---

## 9. Scaling

### Horizontal API scaling

```bash
# Scale API workers (PHP-FPM containers)
docker compose -f infrastructure/docker-compose.yml up -d --scale api=3

# Scale queue workers
docker compose -f infrastructure/docker-compose.yml up -d --scale worker=2
```

### Postgres read replicas

Add replica configuration in `infrastructure/docker-compose.yml` and configure Laravel's `read/write` connection splitting in `config/database.php`.

---

## 10. Log Access

```bash
# API application logs (stderr → Docker JSON log)
docker logs lms_api --follow

# Nginx access logs
docker logs lms_nginx --follow

# Slow queries: use the DB provider's query insights (Neon: Monitoring -> Query performance)

# All containers at once
docker compose -f infrastructure/docker-compose.yml logs -f --tail=50
```

**Log rotation:** All containers use `json-file` driver with:
- `lms_api` / `lms_worker`: 50MB × 10 files
- `lms_nginx`: 10MB × 5 files
- `lms_web` / `lms_postgres`: 20MB × 5 files

---

## 11. Upload limits

Lesson materials accept PDF and Microsoft Office files up to **100MB** (owner decision 2026-12-01). All three layers must allow it, or the upload fails before Laravel sees it:

| Layer | Setting | Value |
|---|---|---|
| Laravel | `LessonMaterialController::MAX_FILE_KB` | 102400 (100MB) |
| nginx | `location ~ ^/api/v1/lessons/[^/]+/materials$` in `infrastructure/nginx/api.sahabaplatform.com.conf` | `client_max_body_size 110M` (other routes stay at 50M) |
| PHP-FPM 8.4 (aaPanel → PHP 8.4 → Configuration) | `upload_max_filesize` / `post_max_size` | `100M` / `110M` |

After changing nginx: `nginx -t && nginx -s reload`. After changing PHP: restart PHP-FPM 8.4. Check with `php-fpm84 -i | grep -E "upload_max_filesize|post_max_size"` (CLI `php -i` reads a different ini).

---

## Contacts

| Role | Contact |
|------|---------|
| Platform Lead | — |
| On-call | — |
| DBA | — |

---

*This runbook is part of M13 Production Hardening and must be kept up to date with every architectural change.*
