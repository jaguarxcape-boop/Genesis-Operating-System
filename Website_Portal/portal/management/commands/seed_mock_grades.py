import random
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction
from portal.models import AcademicTerm, SubjectAssignmentToTeacher, GradeResult
from portal.grade_context import ensure_assignment_grade_rows

class Command(BaseCommand):
    help = 'Randomly fills marks for all subjects each student takes in the active term.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--overwrite',
            action='store_true',
            help='Overwrite existing "Complete" marks.',
        )
        parser.add_argument(
            '--clear',
            action='store_true',
            help='Clear all marks for the active term before seeding.',
        )

    def handle(self, *args, **options):
        # 1. Detect Active Term
        active_term = AcademicTerm.objects.filter(is_active=True).first()
        if not active_term:
            self.stdout.write(self.style.ERROR("No active Academic Term found. Please activate a term first."))
            return

        self.stdout.write(f"Seeding mock grades for term: {active_term} ({active_term.year})")

        if options['clear']:
            self.stdout.write("Clearing existing marks for the active term...")
            deleted_count, _ = GradeResult.objects.filter(term=active_term).delete()
            self.stdout.write(self.style.SUCCESS(f"Deleted {deleted_count} marks."))

        # 2. Get all subject assignments for the active term
        assignments = SubjectAssignmentToTeacher.objects.filter(term=active_term).select_related('subject', 'form')
        
        if not assignments.exists():
            self.stdout.write(self.style.WARNING("No subject assignments found for the current term. Run populate_dummy_data first?"))
            return

        total_assignments = assignments.count()
        processed_count = 0
        marked_count = 0

        self.stdout.write(f"Processing {total_assignments} teaching assignments...")

        for assignment in assignments:
            processed_count += 1
            # 3. Ensure every eligible student has a GradeResult row
            # This handles core subjects for all in form + electives for registered students
            grade_rows = ensure_assignment_grade_rows(assignment)
            
            with transaction.atomic():
                for grade in grade_rows:
                    # Skip if already complete and we are not overwriting
                    if grade.entry_status == GradeResult.EntryStatus.COMPLETE and not options['overwrite']:
                        continue
                    
                    # 4. Generate Random Marks
                    # We aim for "passing" marks to show nice distributions
                    grade.test_1 = Decimal(random.uniform(9.0, 15.0)).quantize(Decimal('0.1'))
                    grade.group_work = Decimal(random.uniform(8.0, 15.0)).quantize(Decimal('0.1'))
                    grade.test_2 = Decimal(random.uniform(9.0, 15.0)).quantize(Decimal('0.1'))
                    grade.project_work = Decimal(random.uniform(10.0, 15.0)).quantize(Decimal('0.1'))
                    
                    # Randomly inject some lower scores for realism periodically
                    if random.random() < 0.1:  # 10% chance of a "struggling" student
                        grade.test_1 = Decimal(random.uniform(2.0, 7.0)).quantize(Decimal('0.1'))
                        grade.exam_score = Decimal(random.uniform(20.0, 45.0)).quantize(Decimal('0.1'))
                    else:
                        grade.exam_score = Decimal(random.uniform(55.0, 98.0)).quantize(Decimal('0.1'))

                    # Save triggers recalculate_totals() automatically
                    grade.save()
                    marked_count += 1

            if processed_count % 10 == 0 or processed_count == total_assignments:
                self.stdout.write(f"  Processed {processed_count}/{total_assignments} assignments...")

        self.stdout.write(self.style.SUCCESS(f"Successfully populated {marked_count} marks across {total_assignments} assignments."))
