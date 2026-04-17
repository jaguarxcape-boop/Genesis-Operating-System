from django.core.management.base import BaseCommand
from django.utils import timezone

from portal.academic_cycle import apply_academic_rollover


class Command(BaseCommand):
    help = 'Run academic-term/year rollover checks and close an ended third term year when needed.'

    def handle(self, *args, **options):
        status = apply_academic_rollover(today=timezone.localdate())

        if status.rolled_over:
            self.stdout.write(self.style.SUCCESS(status.rollover_message))
            return

        if status.warning_due:
            self.stdout.write(self.style.WARNING(status.warning_message))
            return

        self.stdout.write(self.style.SUCCESS('No academic rollover action was required.'))
