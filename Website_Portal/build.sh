#!/usr/bin/env bash
# Exit on error
set -e

# --- 1. Frontend Build ---
echo "Building Frontend..."
echo "Inside Website_Portal"
# Get the directory where this script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR/../PortalFrontEnd"
npm install
npm run build
cd "$SCRIPT_DIR"

# --- 2. Backend Build ---
echo "Installing Backend Dependencies..."
pip install -r requirements.txt

echo "Collecting Static Files..."
# This will pick up the React 'dist' folder because of STATICFILES_DIRS in settings.py
python manage.py collectstatic --no-input

echo "Running Migrations..."
python manage.py migrate
python manage.py migrate accounts --database audit_logs

# echo "Seeding Platform Administrator..."
python ../scripts/seeds/seed_admin.py

# echo "Seeding Students (Lite)..."
# python seed_students_lite.py

echo "Build Complete!"

