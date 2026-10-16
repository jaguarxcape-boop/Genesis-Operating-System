from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from lessons.models import PublicPlanGeneration


class Command(BaseCommand):
    help = 'Delete public lesson-plan usage and feedback older than 12 months.'

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(days=365)
        deleted_count, _ = PublicPlanGeneration.objects.filter(
            created_at__lt=cutoff,
        ).delete()
        self.stdout.write(
            self.style.SUCCESS(
                f'Deleted {deleted_count} expired public usage and feedback records.'
            )
        )
