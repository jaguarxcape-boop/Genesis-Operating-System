#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$SCRIPT_DIR/../PortalFrontEnd"

echo "Installing frontend dependencies..."
cd "$FRONTEND_DIR"
npm ci

echo "Building frontend..."
npm run build

echo "Installing backend dependencies..."
python -m pip install -r "$SCRIPT_DIR/requirements.txt"

echo "Collecting Django static files..."
cd "$SCRIPT_DIR"
python manage.py collectstatic --no-input

echo "AddinyHost build complete."
