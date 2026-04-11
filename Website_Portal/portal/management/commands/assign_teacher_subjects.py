import random
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from portal.models import (
    TeacherProfile, Subject, SchoolForm, AcademicTerm,
    SubjectAssignmentToTeacher, FormAssignmentToTeacher, Department
)

class Command(BaseCommand):
    help = 'Assigns teachers to subjects and forms without overwriting existing assignments.'

    def handle(self, *args, **kwargs):
        self.stdout.write("Starting teacher assignments...")

        term = AcademicTerm.objects.filter(is_active=True).first()
        if not term:
            self.stdout.write(self.style.ERROR("No active academic term found!"))
            return

        self.stdout.write(f"Targeting Term: {term}")

        assigned_subjects_count = 0
        assigned_tutors_count = 0
        skipped_subjects_count = 0
        skipped_tutors_count = 0

        with transaction.atomic():
            # Iterate through departments
            for dept in Department.objects.all():
                self.stdout.write(f"Processing Department: {dept.name}")
                
                teachers = list(TeacherProfile.objects.filter(department=dept, is_active=True))
                if not teachers:
                    self.stdout.write(self.style.WARNING(f"  No active teachers found in {dept.name}. Skipping."))
                    continue

                forms = list(SchoolForm.objects.filter(department=dept))
                subjects = list(Subject.objects.filter(department=dept))

                # --- 1. Subject Assignments ---
                if dept.name == Department.DepartmentChoices.JHS:
                    # JHS Logic: Assign teacher to all forms for a subject
                    # For JHS, we'll distribute unique subjects among teachers
                    for i, subj in enumerate(subjects):
                        # Pick a teacher (round-robin)
                        teacher = teachers[i % len(teachers)]
                        
                        # Assign to ALL forms that have this subject
                        subj_forms = subj.forms.all()
                        for f in subj_forms:
                            exists = SubjectAssignmentToTeacher.objects.filter(
                                subject=subj, form=f, term=term
                            ).exists()
                            
                            if not exists:
                                SubjectAssignmentToTeacher.objects.create(
                                    teacher=teacher,
                                    subject=subj,
                                    form=f,
                                    term=term
                                )
                                assigned_subjects_count += 1
                            else:
                                skipped_subjects_count += 1
                else:
                    # Other Departments (EG, LP, UP) logic:
                    # Distribute (Subject, Form) pairs among teachers
                    # We want to ensure every (Subject, Form) has a teacher
                    all_subj_form_pairs = []
                    for subj in subjects:
                        for f in subj.forms.all():
                            all_subj_form_pairs.append((subj, f))
                    
                    for i, (subj, f) in enumerate(all_subj_form_pairs):
                        teacher = teachers[i % len(teachers)]
                        
                        exists = SubjectAssignmentToTeacher.objects.filter(
                            subject=subj, form=f, term=term
                        ).exists()
                        
                        if not exists:
                            SubjectAssignmentToTeacher.objects.create(
                                teacher=teacher,
                                subject=subj,
                                form=f,
                                term=term
                            )
                            assigned_subjects_count += 1
                        else:
                            skipped_subjects_count += 1

                # --- 2. Form Tutor (Class Teacher) Assignments ---
                for i, f in enumerate(forms):
                    # Pick a teacher (round-robin)
                    tutor = teachers[i % len(teachers)]
                    
                    exists = FormAssignmentToTeacher.objects.filter(
                        form=f, term=term, is_active=True
                    ).exists()
                    
                    if not exists:
                        FormAssignmentToTeacher.objects.create(
                            teacher=tutor,
                            form=f,
                            term=term,
                            is_active=True,
                            assigned_date=timezone.now()
                        )
                        assigned_tutors_count += 1
                    else:
                        skipped_tutors_count += 1

        self.stdout.write(self.style.SUCCESS(f"Successfully assigned {assigned_subjects_count} subjects and {assigned_tutors_count} tutors."))
        self.stdout.write(f"Skipped {skipped_subjects_count} subjects and {skipped_tutors_count} tutors (already exist).")
