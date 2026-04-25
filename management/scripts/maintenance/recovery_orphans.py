import os
import sys
import django
import re
import csv
from datetime import datetime

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from students.models import StudentProfile, StudentEnrollment
from academics.models import SchoolForm, AcademicYear, AcademicTerm, Department

SCHOOL_ID = 1
# Use relative paths for portability
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
SQL_PATH = os.path.join(BASE_DIR, 'Website_Portal/schoolinfo.sql')
REPORT_PATH = os.path.join(os.path.dirname(__file__), 'orphaned_students_report.csv')

def parse_sql_line(line):
    # Robust SQL value parser for (1, 'val', 2, NULL, ...)
    line = line.strip().rstrip(';,')
    if not line.startswith('('):
        return None
    line = line[1:-1] # Remove surrounding ()
    
    parts = []
    current = ""
    in_quotes = False
    for char in line:
        if char == "'" and (not current or not current.endswith('\\')):
            in_quotes = not in_quotes
            current += char
        elif char == "," and not in_quotes:
            parts.append(current.strip())
            current = ""
        else:
            current += char
    parts.append(current.strip())
    
    # Clean up parts (remove single quotes and handle NULL)
    cleaned = []
    for p in parts:
        if p.upper() == 'NULL':
            cleaned.append(None)
        elif p.startswith("'") and p.endswith("'"):
            cleaned.append(p[1:-1].replace("\\'", "'"))
        else:
            cleaned.append(p)
    return cleaned

def extract_legacy_mapping():
    print(f"Parsing {SQL_PATH}...")
    name_to_data = {}
    class_id_to_name = {}
    
    try:
        with open(SQL_PATH, 'r', encoding='latin-1', errors='ignore') as f:
            current_table = None
            for line in f:
                line = line.strip()
                if not line: continue
                
                if 'INSERT INTO `class`' in line:
                    current_table = 'class'
                    continue
                elif 'INSERT INTO `admission`' in line:
                    current_table = 'admission'
                    continue
                elif 'INSERT INTO `student_tb`' in line:
                    current_table = 'student_tb'
                    continue
                elif line.startswith('INSERT INTO'):
                    current_table = None
                    continue
                
                if current_table == 'class':
                    parts = parse_sql_line(line)
                    if parts and len(parts) >= 2:
                        class_id_to_name[int(parts[0])] = parts[1]
                        
                if current_table == 'admission':
                    parts = parse_sql_line(line)
                    if parts and len(parts) >= 9:
                        # (id, admno, regno, lname, mname, fname, doa, year, class_id)
                        lname = (parts[3] or "").strip().upper()
                        mname = (parts[4] or "").strip().upper()
                        fname = (parts[5] or "").strip().upper()
                        class_id = int(parts[8]) if parts[8] else None
                        regno = (parts[2] or "").strip()
                        
                        full_name = f"{fname} {lname}"
                        key_data = {'class_name': class_id_to_name.get(class_id), 'regno': regno}
                        name_to_data[full_name] = key_data
                        if mname:
                            name_to_data[f"{fname} {mname} {lname}"] = key_data
                        if regno:
                            name_to_data[regno] = key_data

                if current_table == 'student_tb':
                    parts = parse_sql_line(line)
                    if parts and len(parts) >= 13:
                        # (id, regno, title, lname, mname, fname, doa, doc, dob, religion, sex, entry_class, actual_class)
                        lname = (parts[3] or "").strip().upper()
                        mname = (parts[4] or "").strip().upper()
                        fname = (parts[5] or "").strip().upper()
                        class_id = int(parts[12]) if parts[12] else int(parts[11]) if parts[11] else None
                        regno = (parts[1] or "").strip()
                        
                        full_name = f"{fname} {lname}"
                        key_data = {'class_name': class_id_to_name.get(class_id), 'regno': regno}
                        
                        # Prioritize student_tb data for the name match
                        name_to_data[full_name] = key_data
                        if mname:
                            name_to_data[f"{fname} {mname} {lname}"] = key_data
                        if regno:
                            name_to_data[regno] = key_data

    except Exception as e:
        print(f"Error parsing SQL: {e}")

    return name_to_data

def run_recovery():
    legacy_map = extract_legacy_mapping()
    print(f"Legacy records found: {len(legacy_map)}")
    
    # Find orphans in SQLite (re-fetch current ones)
    orphans = StudentProfile.unfiltered_objects.filter(
        school_id=SCHOOL_ID, 
        department__isnull=True, 
        form__isnull=True
    ).select_related('user')
    
    total_orphans = orphans.count()
    print(f"Orphaned students found in system: {total_orphans}")
    
    results = []
    
    active_year = AcademicYear.unfiltered_objects.filter(school_id=SCHOOL_ID, is_active=True).first()
    
    found_count = 0
    for o in orphans:
        full_name = o.user.get_full_name().strip().upper()
        
        match = legacy_map.get(full_name)
        if not match and o.legacy_id:
            match = legacy_map.get(o.legacy_id)
            
        row = {
            'student_id': o.id,
            'name': full_name,
            'username': o.user.username,
            'legacy_regno': match['regno'] if match else 'NOT FOUND',
            'legacy_class_name': match['class_name'] if match else 'N/A',
            'status': 'MATCHED' if match else 'PENDING_MANUAL',
            'assigned_form': 'N/A'
        }
        
        if match and match['class_name']:
            legacy_name = match['class_name'].replace('.', '').replace(' ', '').upper()
            
            # Smart Mapping Logic
            # Handle PRIM -> Class transformation
            legacy_name = legacy_name.replace('PRIM', 'CLASS')
            legacy_name = legacy_name.replace('JHS', 'JUNIORHIGHSCHOOL')
            
            # Handle Creche encoding and variants
            if 'CR' in legacy_name and 'CHE' in legacy_name:
                legacy_name = 'CRECHE'
            elif 'CRA' in legacy_name and 'CHE' in legacy_name:
                legacy_name = 'CRECHE'
            
            # Handle Nursery Roman Numerals
            if legacy_name == 'NURSERYII': legacy_name = 'NURSERY2'
            if legacy_name == 'NURSERYI': legacy_name = 'NURSERY1'
            if legacy_name == 'NURSERY': legacy_name = 'NURSERY1'

            target_form = None
            forms_qs = list(SchoolForm.unfiltered_objects.filter(school_id=SCHOOL_ID))
            
            # Pass 1: Exact Normalized Match
            for f in forms_qs:
                new_name = f.name.replace('.', '').replace(' ', '').upper()
                if legacy_name == new_name:
                    target_form = f
                    break
            
            # Pass 2: Fuzzy Match (Partial)
            if not target_form:
                for f in forms_qs:
                    new_name = f.name.replace('.', '').replace(' ', '').upper()
                    if legacy_name in new_name or new_name in legacy_name:
                        target_form = f
                        break
            
            try:
                if target_form:
                    o.form = target_form
                    o.department = target_form.department
                    o.save()
                    
                    if active_year:
                        StudentEnrollment.objects.get_or_create(
                            student=o,
                            academic_year=active_year,
                            school_id=SCHOOL_ID,
                            defaults={
                                'form': target_form,
                                'department': target_form.department,
                                'is_current': True,
                                'status': 'ACTIVE'
                            }
                        )
                    row['assigned_form'] = target_form.name
                    found_count += 1
                else:
                    row['status'] = f"CLASS_NOT_FOUND: {match['class_name']}"
            except Exception as e:
                row['status'] = f"ASSIGN_ERROR: {str(e)}"
        
        results.append(row)

    with open(REPORT_PATH, 'w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=['student_id', 'name', 'username', 'legacy_regno', 'legacy_class_name', 'status', 'assigned_form'])
        writer.writeheader()
        writer.writerows(results)
    
    print(f"\n--- Recovery Dashboard ---")
    print(f"Total Orphans Analyzed: {total_orphans}")
    print(f"Successfully Resolved:  {found_count}")
    print(f"Remaining Manual Work:  {total_orphans - found_count}")
    print(f"Diagnostic Report:      {REPORT_PATH}")

if __name__ == "__main__":
    run_recovery()
