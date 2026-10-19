#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

export MALLOC_ARENA_MAX=2
export PYTHONUNBUFFERED=1

exec gunicorn \
  --config "$SCRIPT_DIR/gunicorn.conf.py" \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers 1 \
  --threads 2 \
  --timeout 180 \
  --graceful-timeout 30 \
  --max-requests 100 \
  --max-requests-jitter 20 \
  Website_Portal.wsgi:application
