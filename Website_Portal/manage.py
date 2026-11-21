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
        import django.db.backends.base.schema
        import django.db.utils
        from django.db import transaction
        
        _original_execute = django.db.backends.base.schema.BaseDatabaseSchemaEditor.execute

        def safe_execute(self, sql, params=()):
            try:
                # Wrap every schema execution in a savepoint to prevent aborted transactions
                with transaction.atomic():
                    _original_execute(self, sql, params)
            except (django.db.utils.ProgrammingError, django.db.utils.OperationalError) as e:
                err = str(e).lower()
                if 'already exists' in err or 'duplicate column' in err or 'multiple primary keys' in err:
                    print(f"Skipping SQL execution - already exists: {str(sql)[:80]}...")
                else:
                    raise

        django.db.backends.base.schema.BaseDatabaseSchemaEditor.execute = safe_execute
        # --- END MONKEY PATCH ---

        # --- PYTHON 3.14 TEMPLATE CONTEXT COMPATIBILITY PATCH ---
        if sys.version_info >= (3, 14):
            try:
                from django.template import context as django_context
                def _patched_context_copy(self):
                    dup = self.__class__.__new__(self.__class__)
                    dup.__dict__.update(self.__dict__)
                    dup.dicts = self.dicts[:]
                    return dup
                django_context.BaseContext.__copy__ = _patched_context_copy
            except Exception:
                pass
        # --- END PYTHON 3.14 PATCH ---
        
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
