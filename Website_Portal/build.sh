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

echo "Ensuring finance_settings columns exist (migration bypass fix)..."
python manage.py shell -c "
from django.db import connection
from finance.settings_model import FinanceSettings

with connection.cursor() as cursor:
    tables = connection.introspection.table_names()
    if FinanceSettings._meta.db_table in tables:
        existing_cols = [col.name for col in connection.introspection.get_table_description(cursor, FinanceSettings._meta.db_table)]
        for field_name in ['enable_advanced_accounting', 'enable_enterprise_modules']:
            if field_name not in existing_cols:
                field = FinanceSettings._meta.get_field(field_name)
                with connection.schema_editor() as editor:
                    editor.add_field(FinanceSettings, field)
                print(f'[MIGRATION BYPASS] Added missing column {field_name} to {FinanceSettings._meta.db_table}.')
            else:
                print(f'[MIGRATION BYPASS] Column {field_name} already exists in {FinanceSettings._meta.db_table}.')
"

# echo "Seeding Platform Administrator..."
python ../scripts/seeds/seed_admin.py

echo "Seeding Subscription Catalog (Plans & Features)..."
python manage.py seed_subscription_catalog

# echo "Seeding Students (Lite)..."
# python seed_students_lite.py

echo "Build Complete!"

