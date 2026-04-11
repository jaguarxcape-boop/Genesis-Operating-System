from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction
from portal.models import AcademicYear, AcademicTerm


class Command(BaseCommand):
    help = 'Check for ended academic years and auto-archive them'

    def handle(self, *args, **options):
        today = timezone.now().date()
        ended_years = AcademicYear.objects.filter(
            ended_at__lt=today,
            is_active=True
        )
        
        if not ended_years.exists():
            self.stdout.write(self.style.SUCCESS('No ended years needing archiving.'))
            return

        with transaction.atomic():
            for year in ended_years:
                self.stdout.write(f'Archiving {year.year}...')
                
                # 1. Deactivate and Archive year
                year.is_active = False
                year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
                year.save()
                
                # 2. Lock and Close all associated terms
                AcademicTerm.objects.filter(year=year).update(
                    is_active=False,
                    is_locked=True,
                    term_status=AcademicTerm.AcademicTermStatus.INACTIVE
                )
                
                self.stdout.write(self.style.SUCCESS(f'  → Archived {year.year} and locked all terms.'))
            
        self.stdout.write(self.style.SUCCESS(f'Archived {ended_years.count()} year(s)'))
