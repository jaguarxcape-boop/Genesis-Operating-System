#!/usr/bin/env bash
# Exit on error
set -o errexit

# --- 1. Frontend Build ---
echo "Building Frontend..."
cd PortalFrontEnd
npm install
npm run build
cd ..

# --- 2. Backend Build ---
echo "Installing Backend Dependencies..."
cd Website_Portal
pip install -r requirements.txt

echo "Collecting Static Files..."
# This will pick up the React 'dist' folder because of STATICFILES_DIRS in settings.py
python manage.py collectstatic --no-input

echo "Running Migrations..."
python manage.py migrate

echo "Build Complete!"
