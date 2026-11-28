#!/usr/bin/env bash
set -e

# Run Sahaba locally (API + Web)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting Sahaba Local Development Environment..."
echo "API URL: http://localhost:8000/api/v1"
echo "Web URL: http://localhost:3000"

# Kill background jobs on exit
cleanup() {
    echo "Stopping servers..."
    kill $(jobs -p) 2>/dev/null || true
}
trap cleanup EXIT SIGINT SIGTERM

# Start API
(cd "$ROOT_DIR/apps/api" && php artisan serve --host=0.0.0.0 --port=8000) &
API_PID=$!

# Start Web
(cd "$ROOT_DIR/apps/web" && npm run dev) &
WEB_PID=$!

echo "Both API (PID $API_PID) and Web (PID $WEB_PID) are running."
echo "Press Ctrl+C to stop both servers."

wait
