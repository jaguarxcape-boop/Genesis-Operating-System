import re
import os
import django
import sys

# Setup Django environment
sys.path.append(os.path.join(os.getcwd(), 'Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.db import transaction
from accounts.models import School, User
from academics.models import AcademicTerm, SchoolForm, Subject, Department
from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from portal.tenant_context import set_current_school_id

def run_recovery(school_subdomain='st-francis-complex-school', sql_file='schoolinfo.sql'):
    print(f"Starting teacher assignment recovery for {school_subdomain}...")
    
    try:
        school = School.objects.get(subdomain=school_subdomain)
        set_current_school_id(school.id)
    except School.DoesNotExist:
        print(f"Error: School {school_subdomain} not found.")
        return

    if not os.path.exists(sql_file):
        print(f"Error: SQL file {sql_file} not found.")
        return

    # First Pass: Build a map of legacy staffid to legacy staffno
    legacy_id_to_no = {}
    # Map legacy subject codes to names
    subject_code_map = {}
    
    header_regex = re.compile(r"INSERT INTO `?(\w+)`?\s*\((.*?)\)\s+VALUES", re.IGNORECASE)
    
    print("Parsing SQL for identity and subject mappings...")
    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        current_table = None
        current_columns = []
        buffer = []
        for line in f:
            line_strip = line.strip()
            if not line_strip: continue
            if line_strip.upper().startswith('INSERT INTO'):
                match = header_regex.search(line_strip)
                if match:
                    table = match.group(1)
                    if table in ['staff_tb', 'subject']:
                        current_table = table
                        current_columns = [c.strip(" `") for c in match.group(2).split(',')]
                    else: current_table = None
                continue
            
            if current_table:
                buffer.append(line)
                text = "".join(buffer)
                if text.strip().endswith(';') or text.strip().endswith(','):
                    row_pattern = re.compile(r"\((.*?)\)(?=[,;])", re.DOTALL)
                    for row_match in row_pattern.finditer(text):
                        values = parse_values(row_match.group(1))
                        if values:
                            data = dict(zip(current_columns, values))
                            if current_table == 'staff_tb':
                                sid, sno = str(data.get('staffid')), str(data.get('staffno'))
                                if sid and sno: legacy_id_to_no[sid] = sno
                            elif current_table == 'subject':
                                scode, sname = str(data.get('code')), str(data.get('subject_name'))
                                if scode and sname: subject_code_map[scode] = sname
                                
                    if text.strip().endswith(';'): current_table = None
                    buffer = []

    print(f"Found {len(legacy_id_to_no)} staff identity mappings and {len(subject_code_map)} subject mappings.")

    # Second Pass: Load TeacherProfiles and map them to legacy IDs
    staff_cache = {}
    teachers = TeacherProfile.unfiltered_objects.filter(school=school).select_related('user')
    username_to_teacher = {t.user.username: t for t in teachers}
    
    updated_teachers = 0
    for sid, sno in legacy_id_to_no.items():
        teacher = username_to_teacher.get(sno)
        if teacher:
            staff_cache[sid] = teacher
            if not teacher.extra_data or teacher.extra_data.get('legacy_id') != sid:
                if not teacher.extra_data: teacher.extra_data = {}
                teacher.extra_data['legacy_id'] = sid
                teacher.save(update_fields=['extra_data'])
                updated_teachers += 1

    print(f"Mapped {len(staff_cache)} teachers to legacy IDs. (Updated {updated_teachers} records)")

    # Third Pass: Process assignments
    form_cache = {f.code: f for f in SchoolForm.unfiltered_objects.filter(school=school)}
    # Build name-based subject cache for fuzzy matching
    # key: (name, level_prefix)
    subject_list = list(Subject.unfiltered_objects.filter(school=school))
    term_cache = {t.legacy_code: t for t in AcademicTerm.unfiltered_objects.filter(school=school)}

    print(f"Loaded {len(form_cache)} forms, {len(subject_list)} subjects, {len(term_cache)} terms.")
    
    subject_assignments_created = 0
    form_assignments_created = 0

    with open(sql_file, 'r', encoding='utf-8', errors='ignore') as f:
        current_table = None
        current_columns = []
        buffer = []
        for line in f:
            line_strip = line.strip()
            if not line_strip: continue
            if line_strip.upper().startswith('INSERT INTO'):
                match = header_regex.search(line_strip)
                if match:
                    current_table = match.group(1)
                    current_columns = [c.strip(" `") for c in match.group(2).split(',')]
                    if current_table not in ['teacher_class', 'teacher_subject']:
                        current_table = None
                continue
            
            if current_table:
                buffer.append(line)
                text = "".join(buffer)
                if text.strip().endswith(';') or text.strip().endswith(','):
                    row_pattern = re.compile(r"\((.*?)\)(?=[,;])", re.DOTALL)
                    for row_match in row_pattern.finditer(text):
                        values = parse_values(row_match.group(1))
                        if values:
                            data = dict(zip(current_columns, values))
                            try:
                                if current_table == 'teacher_class':
                                    created = handle_teacher_class(data, school, staff_cache, form_cache, term_cache)
                                    if created: form_assignments_created += 1
                                elif current_table == 'teacher_subject':
                                    created = handle_teacher_subject(data, school, staff_cache, form_cache, subject_list, subject_code_map, term_cache)
                                    if created: subject_assignments_created += 1
                            except Exception as e:
                                pass
                    if text.strip().endswith(';'): current_table = None
                    buffer = []

    print(f"Recovery complete. Created {form_assignments_created} Class Assignments and {subject_assignments_created} Subject Assignments.")
    
    # Department Sync
    print("Syncing teacher departments...")
    sync_departments(school)

def parse_values(row_str):
    import csv
    from io import StringIO
    f = StringIO(row_str)
    reader = csv.reader(f, quotechar="'", skipinitialspace=True, escapechar='\\')
    try: return [v.strip() if v and v != 'NULL' else None for v in next(reader)]
    except: return []

def handle_teacher_class(data, school, staff_cache, form_cache, term_cache):
    sid = str(data.get('staffid'))
    cid = str(data.get('cid'))
    session = str(data.get('session'))
    
    teacher = staff_cache.get(sid)
    form = form_cache.get(f"C-{cid}")
    term = term_cache.get(session)
    
    if teacher and form and term:
        obj, created = FormAssignmentToTeacher.unfiltered_objects.get_or_create(
            school=school,
            teacher=teacher,
            form=form,
            term=term,
            defaults={'is_active': True}
        )
        return created
    return False

def handle_teacher_subject(data, school, staff_cache, form_cache, subject_list, subject_code_map, term_cache):
    sid = str(data.get('staffid'))
    cid = str(data.get('cid'))
    legacy_code = str(data.get('code'))
    session = str(data.get('session'))
    
    teacher = staff_cache.get(sid)
    form = form_cache.get(f"C-{cid}")
    term = term_cache.get(session)
    
    if not (teacher and form and term):
        return False
        
    legacy_name = subject_code_map.get(legacy_code, "").strip()
    if not legacy_name:
        return False
        
    # Mapping table for subject normalization
    name_map = {
        "Mathematics": ["Mathematics", "Maths", "Numeracy"],
        "English Language": ["English Language", "Language and Literacy", "Language & Literacy"],
        "Science": ["Science", "Integrated Science"],
        "Social Studies": ["Social Studies"],
        "Computing": ["Computing", "I. C. T.", "I.C.T."],
        "French": ["French"],
        "Religious & Moral Education": ["R. M. E", "R. M. E.", "R.M.E", "Religious & Moral Education"],
        "Our World Our People": ["Our World Our People", "OWOP"],
        "Creative Arts": ["Creative Art", "Creative Arts", "Creative Art and Design", "B. D. T. (Visual Art)"],
        "Career Technology": ["Career Technology", "B. D. T. (Home  Economics)", "B. D. T. (PREITECH) "],
        "Ghanaian Language": ["Ghanaian Language", "Ghanaian Language (Ewe)", "Ghanaian Language (Twi)", "Ghanaian Language(TWI)", "Ghanaian Language(twi)", "Ghanaian Language(Ewe)"]
    }
    
    target_normalized_name = ""
    for norm_name, synonyms in name_map.items():
        if any(syn.lower() in legacy_name.lower() for syn in synonyms):
            target_normalized_name = norm_name
            break
    
    if not target_normalized_name:
        target_normalized_name = legacy_name.split('(')[0].strip()

    # Match by name and level (department)
    form_dept_name = form.department.name if form.department else ""
    
    subject = None
    # Try exact normalized name match within same level (department) first
    for s in subject_list:
        if target_normalized_name.lower() in s.name.lower():
            # Match level (JHS, PRIMARY, EARLY_GRADE)
            if form_dept_name:
                # PRIMARY matches both LOWER_PRIMARY and UPPER_PRIMARY in subject codes
                if form_dept_name == 'LOWER_PRIMARY' or form_dept_name == 'UPPER_PRIMARY':
                    if 'PRIMARY' in s.code:
                        subject = s
                        break
                elif form_dept_name in s.code:
                    subject = s
                    break
                
    if not subject:
        # Fallback to any name match
        for s in subject_list:
            if target_normalized_name.lower() in s.name.lower():
                subject = s
                break
                
    if subject:
        # Check if form belongs to subject
        if not subject.forms.filter(pk=form.pk).exists():
            subject.forms.add(form)
            
        obj, created = SubjectAssignmentToTeacher.unfiltered_objects.get_or_create(
            school=school,
            teacher=teacher,
            subject=subject,
            form=form,
            term=term
        )
        return created
    return False

def infer_department_choice(class_id):
    try:
        cid = int(class_id)
        if 18 <= cid <= 21: return Department.DepartmentChoices.EARLY_GRADE
        if 1 <= cid <= 6: return Department.DepartmentChoices.LOWER_PRIMARY
        if 7 <= cid <= 12: return Department.DepartmentChoices.UPPER_PRIMARY
        if 13 <= cid <= 17: return Department.DepartmentChoices.JHS
        return Department.DepartmentChoices.UPPER_PRIMARY
    except: return Department.DepartmentChoices.UPPER_PRIMARY

def sync_departments(school):
    teachers = TeacherProfile.unfiltered_objects.filter(school=school, department__isnull=True)
    count = 0
    for teacher in teachers:
        # Try to find a department from Class Assignments
        assignment = FormAssignmentToTeacher.unfiltered_objects.filter(teacher=teacher).first()
        if not assignment:
            # Try Subject Assignments
            s_assignment = SubjectAssignmentToTeacher.unfiltered_objects.filter(teacher=teacher).first()
            if s_assignment:
                dept = s_assignment.form.department
            else:
                dept = None
        else:
            dept = assignment.form.department
            
        if dept:
            teacher.department = dept
            teacher.save(update_fields=['department'])
            count += 1
            
    print(f"Updated department for {count} teachers.")

if __name__ == "__main__":
    # Adjust paths if necessary
    sql_path = "Website_Portal/schoolinfo.sql"
    if not os.path.exists(sql_path):
        sql_path = "schoolinfo.sql"
    run_recovery(sql_file=sql_path)
