import os
from django.core.management.base import BaseCommand, CommandError
from django.core import serializers
from django.db import transaction

class Command(BaseCommand):
    help = 'Restores a tenant from an extracted JSON file.'

    def add_arguments(self, parser):
        parser.add_argument('--file', type=str, required=True, help='Path to the JSON dump file')

    def handle(self, *args, **options):
        file_path = options['file']
        
        if not os.path.exists(file_path):
            raise CommandError(f"File {file_path} does not exist.")
            
        self.stdout.write(f"Restoring tenant data from {file_path}...")
        
        try:
            with transaction.atomic():
                with open(file_path, 'r', encoding='utf-8') as f:
                    objects = serializers.deserialize('json', f.read())
                    restored_count = 0
                    for obj in objects:
                        obj.save()
                        restored_count += 1
            
            self.stdout.write(self.style.SUCCESS(f"Successfully restored {restored_count} records from {file_path}"))
        except Exception as e:
            raise CommandError(f"Failed to restore from {file_path}: {e}")
