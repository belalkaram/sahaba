# Phase Report — PERF-02 Cache and rate limiter off the database

**Date:** 2026-12-10
**Status:** VERIFIED (code, tests and docs; the production `.env` and Redis on the VPS are not part of this PR)
**Session scope:** PERF-02 (`docs/audit/2026-12-10-performance/README.md`)

## 1. Tasks

| Task | Finding | Status | Evidence |
|---|---|---|---|
| PERF-02 | Cache + rate limiter on the database; `CACHE_DRIVER` ignored | VERIFIED | `tests/Feature/Performance/RateLimiterStoreTest.php`, `tests/Feature/Performance/ProductionStoreConfigCheckTest.php` |

## 2. What changed

- `apps/api/config/cache.php` — new `limiter` key from `CACHE_LIMITER_STORE` (empty = `null` = same store as `CACHE_STORE`). Laravel 13.45 binds the `RateLimiter` singleton to `cache()->driver(config('cache.limiter'))` (`Illuminate/Cache/CacheServiceProvider.php`), so this is the framework's own switch, not a custom binding. Default `CACHE_STORE` is unchanged.
- `apps/api/app/Console/Commands/ProductionConfigCheck.php` — in production, `[WARN]` lines for `CACHE_STORE`, the effective limiter store (`database`/`file` driver) and `QUEUE_CONNECTION` (`database`/`sync` driver). WARN, not FAIL: these settings are slower, not unsafe, and the existing FAIL lines are reserved for wrong hosts, wrong DB driver, debug/CORS/identity safety. The deploy already treats a non-zero exit only as a warning, so failing would add no protection and would make a correct-but-slow server look broken.
- `apps/api/.env.example` — comments on `QUEUE_CONNECTION`, `CACHE_STORE`, new empty `CACHE_LIMITER_STORE=`, REDIS note. Local values unchanged.
- `infrastructure/docker-compose.yml` — `CACHE_DRIVER` → `CACHE_STORE`, `CACHE_LIMITER_STORE: redis` (api); `REDIS_PASSWORD` and `CACHE_STORE: redis` for api, worker and scheduler. Redis there runs with `--requirepass`, and no service received the password, so redis cache/queue could not authenticate.
- `infrastructure/RUNBOOK.md` — new section "Cache, rate limiter and queue on Redis (PERF-02)": recommended values, aaPanel install (Redis + phpredis extension), checks (`redis-cli ping`, `php artisan tinker`, `lms:config:check`), queue switch-over, rollback.
- No migrations. No endpoints added or changed (`openapi.yaml` untouched).

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf02 php vendor/bin/phpunit tests/Feature/Performance/   → 8 tests passed
apps/api> DB_DATABASE=lms_test_perf02 php artisan test                                   → see PR body (full suite)
apps/api> vendor/bin/pint --test (changed files)                                         → passed
```

Fails-before check: with `config/cache.php` reverted, `test_separate_limiter_store_takes_rate_limiting_off_the_database` fails (`config('cache.limiter')` is null and the limiter queries stay on the database).

## 4. Behavior verified

- Before: `throttle:api` on `CACHE_STORE=database` → 8 queries on the `cache` table per request (`RateLimiter::tooManyAttempts` + `increment` + header calculation: 4 `SELECT … WHERE key IN`, 2 `INSERT … ON CONFLICT DO NOTHING` for `add`, `SELECT … FOR UPDATE` + `UPDATE` for `increment`, run in a transaction), measured with a `DB::listen` on `GET /api/v1/health` excluding the health probe's own key. Test: `test_limiter_follows_the_database_cache_store_when_not_configured` (asserts exactly 8, 1 `for update`).
- After: `CACHE_LIMITER_STORE=array` (stand-in for `redis`) with `CACHE_STORE=database` → 0 limiter queries; 429 still returned after the limit. Tests: `test_separate_limiter_store_takes_rate_limiting_off_the_database`, `test_separate_limiter_store_still_limits_requests`.
- Config check: `ProductionStoreConfigCheckTest` (database, file/sync, limiter checked on its own, redis has no WARN, lines absent outside production; exit code stays success).

## 5. Not done / limitations

- Redis itself was not exercised (no Redis server here); the redis store is Laravel's own. Docker compose was not started.
- The VPS `.env` is not changed by this PR; until `CACHE_STORE`/`CACHE_LIMITER_STORE=redis` are set there, production still pays the 8 queries.
- `infrastructure/.env.production.example` (line 42 `CACHE_DRIVER=redis`) is git-ignored by the root `.gitignore` rule `.env.*` (only `!.env.example` is re-included), so it is not in the repository and cannot be fixed in a PR.

## 6. Discovered (new issues, not fixed)

- `infrastructure/.env.production.example` is documented as committed (`docs/infrastructure/README.md`, RUNBOOK "First-time Setup", `deploy.sh`) but is ignored by `.gitignore`; a fresh clone has no template.
- A `vendor` junction to the main checkout makes `php artisan test` in a worktree load the main checkout's `app/` and `config/` (Composer resolves paths from the real vendor location). The worktree needs its own `vendor` copy.

## 7. Decisions needed

- Whether to un-ignore `infrastructure/.env.production.example` (`!infrastructure/.env.production.example` in `.gitignore`) so it can be versioned and corrected.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-02 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md — no capability row affected
- [x] changelog.md (PERF-02 section)
- [ ] openapi.yaml — no endpoint changed
- [ ] ADR — none (framework setting, no architecture change)
- [x] infrastructure/RUNBOOK.md, apps/api/.env.example
