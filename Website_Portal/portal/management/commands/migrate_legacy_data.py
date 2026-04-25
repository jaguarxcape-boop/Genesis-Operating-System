import re
import os
import argparse
from django.core.management.base import BaseCommand
from django.db import transaction
from django.contrib.auth.hashers import make_password
from django.utils.text import slugify
from accounts.models import School, User
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Subject, Department, GradeResult, ClassTeacherRemark
from staff.models import TeacherProfile
from students.models import StudentProfile, StudentEnrollment

from portal.tenant_context import set_current_school_id

class Command(BaseCommand):
    help = 'Migrate legacy school data from SQL dumps to the Django SaaS platform.'

    def add_arguments(self, parser):
        parser.add_argument('--school_info', type=str, required=True, help='Path to schoolinfo.sql')
        parser.add_argument('--school_ass', type=str, required=True, help='Path to schoolass.sql')
        parser.add_argument('--subdomain', type=str, default='st-francis-complex-school', help='Target school subdomain')

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('Starting migration...'))
        
        try:
            self.school = School.objects.get(subdomain=options['subdomain'])
            set_current_school_id(self.school.id) # Inject context
        except School.DoesNotExist:
            self.stderr.write(self.style.ERROR(f"School with subdomain {options['subdomain']} not found."))
            return

        self.default_password = make_password('stfrancis123')
        
        # Internal Caches
        self.year_cache = {}
        self.term_cache = {}
        self.staff_cache = {}
        self.student_cache = {}
        self.subject_cache = {}

        # 1. Process Core Data (Years, Classes, Subjects, Staff, Students)
        self.process_sql_file(options['school_info'], self.handle_school_info_table)
        
        # 2. Process Academic Results (Assessments, Remarks)
        self.process_sql_file(options['school_ass'], self.handle_school_ass_table)

        self.stdout.write(self.style.SUCCESS('Migration completed successfully.'))

    def process_sql_file(self, file_path, table_handler):
        """Streams SQL file and handles multi-line/multi-row INSERT statements."""
        if not os.path.exists(file_path):
            return

        self.stdout.write(f"Processing {os.path.basename(file_path)}...")

        header_regex = re.compile(r"INSERT INTO `?(\w+)`?\s*\((.*?)\)\s+VALUES", re.IGNORECASE)
        
        current_table = None
        current_columns = []
        buffer = []

        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            for line in f:
                line_strip = line.strip()
                if not line_strip: continue

                if line_strip.upper().startswith('INSERT INTO'):
                    match = header_regex.search(line_strip)
                    if match:
                        current_table = match.group(1)
                        current_columns = [c.strip(" `") for c in match.group(2).split(',')]
                        if current_table not in ['academic_year', 'level', 'subject', 'staff_tb', 'admission', 'assessment', 'teacher_remarks']:
                            current_table = None
                    continue
                
                if current_table:
                    buffer.append(line)
                    text = "".join(buffer)
                    if text.strip().endswith(';') or text.strip().endswith(','):
                        # Split by balancing parens and commas. 
                        # Simple approach: find all ( ... ) patterns that are followed by , or ;
                        row_pattern = re.compile(r"\((.*?)\)(?=[,;])", re.DOTALL)
                        for row_match in row_pattern.finditer(text):
                            values = self.parse_values(row_match.group(1))
                            if values:
                                data = dict(zip(current_columns, values))
                                try:
                                    table_handler(current_table, data)
                                except Exception as e:
                                    self.stderr.write(f"Error in {current_table}: {e}")
                        
                        if text.strip().endswith(';'):
                            current_table = None
                        buffer = []

    def parse_values(self, row_str):
        import csv
        from io import StringIO
        f = StringIO(row_str)
        reader = csv.reader(f, quotechar="'", skipinitialspace=True, escapechar='\\')
        try: return [v.strip() if v and v != 'NULL' else None for v in next(reader)]
        except: return []

    def infer_department(self, class_id):
        try:
            cid = int(class_id)
            if 18 <= cid <= 21: return Department.DepartmentChoices.EARLY_GRADE
            if 1 <= cid <= 6: return Department.DepartmentChoices.LOWER_PRIMARY
            if 7 <= cid <= 12: return Department.DepartmentChoices.UPPER_PRIMARY
            if 13 <= cid <= 17: return Department.DepartmentChoices.JHS
            return Department.DepartmentChoices.UPPER_PRIMARY
        except: return Department.DepartmentChoices.UPPER_PRIMARY

    def handle_school_info_table(self, table_name, data):
        if table_name == 'academic_year':
            year_name = AcademicYear.normalize_year_label(data.get('year'))
            session = str(data.get('session') or '').strip()
            if not year_name: return

            year, created = AcademicYear.objects.get_or_create(
                school=self.school,
                year=year_name,
                defaults={'starts_at': AcademicYear.infer_start_date(year_name), 'is_active': False}
            )
            self.year_cache[year_name] = year
            
            if session:
                term_num = int(session[-1]) if session and session[-1].isdigit() else 1
                term_choice = {1: 'FIRST_TERM', 2: 'SECOND_TERM', 3: 'THIRD_TERM'}.get(term_num, 'FIRST_TERM')
                term, _ = AcademicTerm.objects.get_or_create(
                    year=year, school=self.school, term=term_choice,
                    defaults={'legacy_code': session}
                )
                self.term_cache[session] = term

        elif table_name == 'subject':
            code, name = (data.get('code') or '').strip(), (data.get('subject') or '').strip()
            if not code or not name: return
            sub, _ = Subject.objects.get_or_create(school=self.school, code=code, defaults={'name': name})
            if data.get('id'): self.subject_cache[str(data.get('id'))] = sub

        elif table_name == 'staff_tb':
            sid, sno = data.get('staffid'), str(data.get('staffno') or '').strip()
            if not sno: return
            email = (data.get('email') or f"{sno}@stfrancis.com").strip()
            user, _ = User.objects.get_or_create(
                username_handle=f"{sno}@{self.school.subdomain}",
                defaults={
                    'username': sno, 'email': email, 'first_name': (data.get('fname') or '').strip(),
                    'last_name': f"{(data.get('mname') or '').strip()} {(data.get('lname') or '').strip()}".strip(),
                    'password': self.default_password, 'school': self.school,
                    'role': User.Role.TEACHER, 'is_approved': True
                }
            )
            prof, _ = TeacherProfile.objects.get_or_create(user=user, school=self.school, defaults={'extra_data': {'legacy_id': sid}})
            if sid: self.staff_cache[str(sid)] = prof

        elif table_name == 'admission':
            sid, adm = data.get('id'), str(data.get('admission_no') or data.get('regno') or '').strip()
            if not adm: return
            user, _ = User.objects.get_or_create(
                username_handle=f"{adm}@{self.school.subdomain}",
                defaults={
                    'username': adm, 'first_name': (data.get('fname') or '').strip(),
                    'last_name': f"{(data.get('mname') or '').strip()} {(data.get('lname') or '').strip()}".strip(),
                    'password': self.default_password, 'school': self.school,
                    'role': User.Role.STUDENT, 'is_approved': True
                }
            )
            
            form = None
            if data.get('class'):
                cid = str(data.get('class')).strip()
                dept_name = self.infer_department(cid)
                dept, _ = Department.objects.get_or_create(school=self.school, name=dept_name)
                
                form, _ = SchoolForm.objects.get_or_create(
                    school=self.school, name=self.get_class_name(cid),
                    defaults={'code': f"C-{cid}", 'department': dept}
                )
            if not form:
                dept, _ = Department.objects.get_or_create(school=self.school, name=Department.DepartmentChoices.JHS)
                form, _ = SchoolForm.objects.get_or_create(
                    school=self.school, name="Unassigned (Legacy)", 
                    defaults={'code': 'LEGACY', 'department': dept}
                )

            prof = StudentProfile.unfiltered_objects.filter(user=user, school=self.school).first()
            if not prof:
                prof = StudentProfile(
                    user=user, school=self.school, form=form,
                    gender='MALE' if (data.get('sex') or '').upper().startswith('M') else 'FEMALE',
                    guardian_title=StudentProfile.TitleChoices.MR,
                    guardian_name='Guardian (Migrated)', guardian_relationship=StudentProfile.RelationshipChoices.GUARDIAN,
                    extra_data={'legacy_id': sid}
                )
                prof.save()
            
            if sid: self.student_cache[str(sid)] = prof
            term = self.term_cache.get(str(data.get('session') or '').strip())
            if term:
                StudentEnrollment.objects.get_or_create(
                    student=prof, academic_year=term.year, school=self.school, form=form,
                    defaults={'is_current': True, 'department': form.department if form else None}
                )

    def handle_school_ass_table(self, table_name, data):
        """Handlers for tables in schoolass.sql using dict data."""
        if table_name == 'assessment':
            sid, session = str(data.get('studid')).strip(), str(data.get('session')).strip()
            sub_id = str(data.get('code')).strip()
            
            term = self.term_cache.get(session)
            student = self.student_cache.get(sid)
            subject = self.subject_cache.get(sub_id)
            
            if term and student and subject:
                GradeResult.objects.get_or_create(
                    school=self.school, student=student, academic_year=term.year, academic_term=term,
                    subject=subject,
                    defaults={
                        'class_score': float(data.get('tclass') or 0),
                        'exam_score': float(data.get('texam') or 0),
                        'total_score': float(data.get('total') or 0),
                        'grade': data.get('grade', ''),
                        'remarks': data.get('remarks', '')
                    }
                )
            else:
                self.stderr.write(f"Skipping assessment: term={term}, student={student}, subject={subject}")

        elif table_name == 'teacher_remarks':
            sid, session = str(data.get('studid')).strip(), str(data.get('session')).strip()
            term = self.term_cache.get(session)
            student = self.student_cache.get(sid)
            
            if term and student:
                ClassTeacherRemark.objects.get_or_create(
                    school=self.school, student=student, academic_year=term.year, academic_term=term,
                    defaults={
                        'conduct': data.get('conduct', ''),
                        'interest': data.get('interest', ''),
                        'attitude': data.get('attitude', ''),
                        'remarks': data.get('remarks', '')
                    }
                )

    def get_class_name(self, class_id):
        try:
            cid = int(class_id)
            mapping = {
                1: "Class 1A", 2: "Class 1B", 3: "Class 2A", 4: "Class 2B",
                5: "Class 3A", 6: "Class 3B", 7: "Class 4A", 8: "Class 4B",
                9: "Class 5A", 10: "Class 5B", 11: "Class 6A", 12: "Class 6B",
                13: "JHS 1A", 14: "JHS 1B", 15: "JHS 2A", 16: "JHS 2B",
                17: "JHS 3", 18: "KG 1A", 19: "KG 1B", 20: "KG 2A", 21: "KG 2B"
            }
            return mapping.get(cid, f"Legacy Class {cid}")
        except:
            return f"Legacy Class {class_id}"
