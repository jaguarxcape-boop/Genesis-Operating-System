#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys


def main():
    """Run administrative tasks."""
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
    try:
        from django.core.management import execute_from_command_line
        
        # --- MONKEY PATCH TO IGNORE 'ALREADY EXISTS' TABLE ERRORS ---
        import django.db.migrations.operations.models
        import django.db.migrations.operations.fields
        import django.db.utils
        from django.db import transaction
        
        # We define a factory to create safe wrappers for any operation
        def make_safe_forwards(original_forwards, op_name):
            def safe_database_forwards(self, app_label, schema_editor, from_state, to_state):
                try:
                    with transaction.atomic():
                        original_forwards(self, app_label, schema_editor, from_state, to_state)
                except (django.db.utils.ProgrammingError, django.db.utils.OperationalError) as e:
                    if 'already exists' in str(e).lower() or 'duplicate column' in str(e).lower():
                        print(f"Skipping {op_name} creation - already exists.")
                    else:
                        raise
            return safe_database_forwards

        django.db.migrations.operations.models.CreateModel.database_forwards = make_safe_forwards(
            django.db.migrations.operations.models.CreateModel.database_forwards, "Model"
        )
        django.db.migrations.operations.models.AddConstraint.database_forwards = make_safe_forwards(
            django.db.migrations.operations.models.AddConstraint.database_forwards, "Constraint"
        )
        django.db.migrations.operations.models.AddIndex.database_forwards = make_safe_forwards(
            django.db.migrations.operations.models.AddIndex.database_forwards, "Index"
        )
        django.db.migrations.operations.fields.AddField.database_forwards = make_safe_forwards(
            django.db.migrations.operations.fields.AddField.database_forwards, "Field"
        )
        # --- END MONKEY PATCH ---
        
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
