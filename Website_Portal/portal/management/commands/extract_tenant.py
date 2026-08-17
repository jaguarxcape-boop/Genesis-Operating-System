import os
import uuid
from datetime import datetime
from django.core.management.base import BaseCommand, CommandError
from django.core import serializers
from django.apps import apps
from django.conf import settings
from portal.mixins import TenantAwareModel

class Command(BaseCommand):
    help = 'Extracts all data for a specific school into a JSON file.'

    def add_arguments(self, parser):
        parser.add_argument('--school', type=str, required=True, help='UUID of the school to extract')
        parser.add_argument('--output', type=str, required=False, help='Output file path (default: <school_id>_<timestamp>.json)')

    def handle(self, *args, **options):
        school_id = options['school']
        output_file = options.get('output')

        try:
            uuid.UUID(school_id)
        except ValueError:
            raise CommandError('Invalid UUID format for --school')

        if not output_file:
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            output_dir = os.path.join(settings.BASE_DIR, 'backups', 'tenants', school_id)
            os.makedirs(output_dir, exist_ok=True)
            output_file = os.path.join(output_dir, f'extract_{timestamp}.json')

        self.stdout.write(f"Extracting data for school {school_id}...")

        objects_to_serialize = []

        try:
            School = apps.get_model('accounts', 'School')
            school_obj = School.objects.get(id=school_id)
            objects_to_serialize.append(school_obj)
        except Exception as e:
            raise CommandError(f"School with ID {school_id} not found: {e}")

        # Iterate all models
        for model in apps.get_models():
            if issubclass(model, TenantAwareModel) and not model._meta.abstract:
                if hasattr(model, 'unfiltered_objects'):
                    qs = model.unfiltered_objects.filter(school_id=school_id)
                    objects_to_serialize.extend(list(qs))

        self.stdout.write(f"Found {len(objects_to_serialize)} objects. Serializing...")

        try:
            with open(output_file, 'w', encoding='utf-8') as f:
                serializers.serialize('json', objects_to_serialize, stream=f, indent=2)
            self.stdout.write(self.style.SUCCESS(f"Successfully extracted tenant data to {output_file}"))
        except Exception as e:
            raise CommandError(f"Failed to write to {output_file}: {e}")
