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

echo "Publishing Frontend Build..."
# Never merge generated assets: stale hashed chunks can be left in the
# deployment PWA manifest and also allow production to serve obsolete bundles.
rm -rf "$SCRIPT_DIR/frontend_dist"
mkdir -p "$SCRIPT_DIR/frontend_dist"
cp -R "$SCRIPT_DIR/../PortalFrontEnd/dist/." "$SCRIPT_DIR/frontend_dist/"

# --- 2. Backend Build ---
echo "Installing Backend Dependencies..."
pip install -r requirements.txt

echo "Collecting Static Files..."
# This collects the published frontend_dist bundle configured in STATICFILES_DIRS.
python manage.py collectstatic --no-input

echo "Running Migrations..."
python manage.py migrate
python manage.py migrate accounts --database audit_logs

echo "Initializing Cache Table..."
python manage.py createcachetable genesis_cache_table

echo "Ensuring SecurityAuditLog table exists in audit_logs database..."
python manage.py shell -c "
from django.db import connections
from accounts.models import SecurityAuditLog

connection = connections['audit_logs']
with connection.schema_editor() as schema_editor:
    tables = connection.introspection.table_names()
    if SecurityAuditLog._meta.db_table not in tables:
        schema_editor.create_model(SecurityAuditLog)
        print('Table created successfully.')
    else:
        print('Table already exists.')
"

echo "Ensuring finance_expense table exists in default database (migration bypass fix)..."
python manage.py shell -c "
from django.db import connection
from finance.expense_models import Expense

with connection.schema_editor() as schema_editor:
    tables = connection.introspection.table_names()
    if Expense._meta.db_table not in tables:
        schema_editor.create_model(Expense)
        print('Expense table created successfully.')
    else:
        print('Expense table already exists.')
"

# echo "Seeding Platform Administrator..."
python ../scripts/seeds/seed_admin.py

echo "Seeding Subscription Catalog (Plans & Features)..."
python manage.py seed_subscription_catalog

# --- Curriculum seeding (NaCCA taxonomy + learner notes) ---
echo "Seeding NaCCA Curriculum Framework & Learner Notes..."
python manage.py seed_curriculum --auto


# echo "Seeding Students (Lite)..."
# python seed_students_lite.py

echo "Build Complete!"

