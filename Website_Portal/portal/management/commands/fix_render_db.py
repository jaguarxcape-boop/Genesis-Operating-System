from django.core.management.base import BaseCommand
from django.apps import apps
from django.db import connection, transaction

class Command(BaseCommand):
    help = 'Fixes missing tables and columns in the finance app for Render production DB'

    def handle(self, *args, **options):
        finance_app = apps.get_app_config('finance')
        
        with connection.cursor() as cursor:
            for model in finance_app.get_models():
                if model._meta.proxy or model._meta.auto_created:
                    continue
                    
                table_name = model._meta.db_table
                
                # Check if table exists
                table_exists = True
                try:
                    with transaction.atomic():
                        cursor.execute(f"SELECT 1 FROM {table_name} LIMIT 1")
                except Exception:
                    table_exists = False

                if not table_exists:
                    self.stdout.write(self.style.WARNING(f"Table {table_name} is missing. Creating..."))
                    with transaction.atomic():
                        with connection.schema_editor() as editor:
                            editor.create_model(model)
                    self.stdout.write(self.style.SUCCESS(f"Successfully created table {table_name}"))
                else:
                    self.stdout.write(f"Table {table_name} exists. Checking columns...")
                    # Table exists, let's check if any columns are missing
                    for field in model._meta.local_fields:
                        column_name = field.column
                        column_exists = True
                        try:
                            with transaction.atomic():
                                cursor.execute(f"SELECT {column_name} FROM {table_name} LIMIT 1")
                        except Exception:
                            column_exists = False

                        if not column_exists:
                            self.stdout.write(self.style.WARNING(f"Column {column_name} is missing in {table_name}. Adding..."))
                            with transaction.atomic():
                                with connection.schema_editor() as editor:
                                    editor.add_field(model, field)
                            self.stdout.write(self.style.SUCCESS(f"Successfully added column {column_name} to {table_name}"))

        self.stdout.write(self.style.SUCCESS('Successfully synced finance schema!'))
