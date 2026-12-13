#!/usr/bin/env bash
# =============================================================================
# deploy.sh — Multi-Tenant LMS Deployment Script
# Zero-downtime deployment via Docker Compose rolling update
# Usage: ./deploy.sh [--tag <image_tag>] [--env <env_file>]
# =============================================================================
set -euo pipefail

# ── Arguments ─────────────────────────────────────────────────────────────────
IMAGE_TAG="${IMAGE_TAG:-latest}"
ENV_FILE="${ENV_FILE:-.env}"
COMPOSE_FILE="infrastructure/docker-compose.yml"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# The compose file lives in infrastructure/ but its paths (build context, nginx.conf, .env) are written from the
# repository root, so the project directory must be the root.
compose() { docker compose --project-directory "$REPO_ROOT" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"; }

log()  { echo "[$(date '+%Y-%m-%d %H:%M:%S')] [INFO]  $*"; }
error(){ echo "[$(date '+%Y-%m-%d %H:%M:%S')] [ERROR] $*" >&2; }
step() { echo ""; echo "══════════════════════════════════════════"; echo "  $*"; echo "══════════════════════════════════════════"; }

cd "$REPO_ROOT"

# ── Pre-flight checks ─────────────────────────────────────────────────────────
step "Pre-flight checks"

if [ ! -f "$ENV_FILE" ]; then
    error "Environment file not found: $ENV_FILE"
    error "Copy infrastructure/.env.production.example to .env and fill in secrets."
    exit 1
fi

# Validate critical secrets are set
source "$ENV_FILE"
REQUIRED_VARS=(APP_KEY DB_URL REDIS_PASSWORD BACKUP_ENCRYPTION_KEY)
for VAR in "${REQUIRED_VARS[@]}"; do
    if [ -z "${!VAR:-}" ]; then
        error "Required secret not set: $VAR"
        exit 1
    fi
done

log "All required secrets present"
log "Docker version: $(docker --version)"
log "Compose version: $(docker compose version)"

# ── 1. Pull / build images ───────────────────────────────────────────────────
step "Building production images"
compose build --no-cache api web
log "Images built"

# ── 2. Run database migrations ────────────────────────────────────────────────
step "Running database migrations"
compose run --rm api php artisan migrate --force --no-interaction
compose run --rm api php artisan lms:migrate-tenants
compose run --rm api php artisan lms:db:check
log "Migrations complete"

# ── 3. Deploy with zero-downtime rolling update ───────────────────────────────
step "Deploying services (rolling)"
compose up -d --remove-orphans
log "All services started"

# ── 4. Warm application cache ─────────────────────────────────────────────────
# Inside the running containers: a `run --rm` container is thrown away together with the cache it built.
step "Warming application cache"
for svc in api worker scheduler; do
    compose exec -T "$svc" php artisan config:cache
done
compose exec -T api php artisan route:cache
compose exec -T api php artisan view:cache
compose exec -T worker php artisan queue:restart || true
log "Application cache warmed"

# ── 5. Health verification ────────────────────────────────────────────────────
step "Health verification"
MAX_RETRIES=12
RETRY_INTERVAL=10
# Port 80 only redirects to HTTPS (301), so probe 443 directly; -k because the cert is issued for the real domain.
HEALTH_URL="https://localhost/api/v1/health"

log "Waiting for API health check (up to $((MAX_RETRIES * RETRY_INTERVAL))s)..."
for i in $(seq 1 $MAX_RETRIES); do
    HTTP_STATUS=$(curl -sk -o /dev/null -w "%{http_code}" "$HEALTH_URL" || echo "000")
    if [ "$HTTP_STATUS" = "200" ]; then
        log "Health check passed (attempt $i)"
        break
    fi
    if [ "$i" -eq "$MAX_RETRIES" ]; then
        error "Health check failed after $MAX_RETRIES attempts (last status: $HTTP_STATUS)"
        # No `down` here: stopping every container turns a failed check into a full outage. Leave the stack up
        # for diagnosis and fail the deploy.
        compose ps
        compose logs --tail=100 api nginx || true
        exit 1
    fi
    log "Attempt $i — status $HTTP_STATUS — retrying in ${RETRY_INTERVAL}s..."
    sleep $RETRY_INTERVAL
done

# ── 6. Summary ────────────────────────────────────────────────────────────────
step "Deployment complete"
compose ps
log "Deployment successful — image: $IMAGE_TAG"
