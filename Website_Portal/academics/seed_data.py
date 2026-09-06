from .models import Department, SchoolForm, Subject
from django.db import transaction

def apply_ges_template(school):
    """
    Seeds the school with standard GES (Ghana Education Service) structure.
    Wrapped in transaction.atomic() to batch DB operations and avoid partial states.
    Uses unfiltered_objects to heal/restore soft-deleted records and avoid UniqueConstraint violations.
    """
    try:
        with transaction.atomic():
            # 1. Departments (Academic vs Administrative categorized accurately)
            depts_data = [
                ('EARLY_GRADE', 'Early Grade', Department.DepartmentCategory.ACADEMIC),
                ('LOWER_PRIMARY', 'Lower Primary', Department.DepartmentCategory.ACADEMIC),
                ('UPPER_PRIMARY', 'Upper Primary', Department.DepartmentCategory.ACADEMIC),
                ('JHS', 'JHS', Department.DepartmentCategory.ACADEMIC),
                ('ADMINISTRATION', 'Administration', Department.DepartmentCategory.ADMINISTRATIVE),
                ('MAINTENANCE', 'Maintenance & Grounds', Department.DepartmentCategory.ADMINISTRATIVE),
                ('SECURITY', 'Security', Department.DepartmentCategory.ADMINISTRATIVE),
                ('TRANSPORT', 'Transport', Department.DepartmentCategory.ADMINISTRATIVE),
                ('KITCHEN', 'Kitchen & Cafeteria', Department.DepartmentCategory.ADMINISTRATIVE),
            ]
            departments = {}
            for code, label, category in depts_data:
                dept = Department.unfiltered_objects.filter(school=school, name=code).first()
                if dept:
                    if dept.is_deleted:
                        dept.is_deleted = False
                        dept.deleted_at = None
                        dept.category = category
                        dept.save(update_fields=['is_deleted', 'deleted_at', 'category'])
                    departments[code] = dept
                else:
                    dept = Department.objects.create(
                        school=school,
                        name=code,
                        category=category
                    )
                    departments[code] = dept

            # 2. Forms (Classes)
            forms_data = [
                ('KG 1', 'KG1', 'EARLY_GRADE'),
                ('KG 2', 'KG2', 'EARLY_GRADE'),
                ('Basic 1', 'B1', 'LOWER_PRIMARY'),
                ('Basic 2', 'B2', 'LOWER_PRIMARY'),
                ('Basic 3', 'B3', 'LOWER_PRIMARY'),
                ('Basic 4', 'B4', 'UPPER_PRIMARY'),
                ('Basic 5', 'B5', 'UPPER_PRIMARY'),
                ('Basic 6', 'B6', 'UPPER_PRIMARY'),
                ('JHS 1', 'JHS1', 'JHS'),
                ('JHS 2', 'JHS2', 'JHS'),
                ('JHS 3', 'JHS3', 'JHS'),
            ]
            
            created_forms = []
            for name, code, dept_code in forms_data:
                target_dept = departments[dept_code]
                form = SchoolForm.unfiltered_objects.filter(school=school, code=code).first()
                if form:
                    if form.is_deleted or form.department_id != target_dept.id or form.name != name:
                        form.is_deleted = False
                        form.deleted_at = None
                        form.name = name
                        form.department = target_dept
                        form.save(update_fields=['is_deleted', 'deleted_at', 'name', 'department'])
                else:
                    form = SchoolForm.objects.create(
                        school=school,
                        name=name,
                        code=code,
                        department=target_dept
                    )
                created_forms.append(form)

            # 3. Core Subjects & CCP (Common Core Programme for JHS)
            subjects_data = [
                # Early Grade Subjects (NaCCA aligned)
                ('Language & Literacy', 'LANG', ['EARLY_GRADE']),
                ('Numeracy', 'NUM', ['EARLY_GRADE']),
                ('Creative Arts', 'ARTS', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY']),
                ('Our World Our People', 'OWOP', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY']),
                ('Religious & Moral Education', 'RME', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS']),
                
                # Primary Level Subjects
                ('Mathematics', 'MATH', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
                ('English Language', 'ENG', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
                ('Science', 'SCI', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
                ('Social Studies', 'SOC', ['UPPER_PRIMARY']),
                ('Computing', 'COMP', ['UPPER_PRIMARY']),
                ('Ghanaian Language', 'GHL', ['LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS']),
                
                # JHS Common Core Programme (CCP)
                ('Mathematics', 'JHS-MATH', ['JHS']),
                ('English Language', 'JHS-ENG', ['JHS']),
                ('Science', 'JHS-SCI', ['JHS']),
                ('Social Studies', 'JHS-SOC', ['JHS']),
                ('Computing', 'JHS-COMP', ['JHS']),
                ('Career Technology', 'CA-TECH', ['JHS']),
                ('Creative Arts and Design', 'CAD', ['JHS']),
                ('Physical and Health Education', 'PHE', ['EARLY_GRADE', 'JHS']),
            ]

            # Index created forms by department ID in memory to eliminate N+1 queries in loop
            forms_by_dept_id = {}
            for f in created_forms:
                forms_by_dept_id.setdefault(f.department_id, []).append(f)

            for name, code_base, dept_codes in subjects_data:
                for d_code in dept_codes:
                    if d_code not in departments:
                        continue
                    
                    dept_obj = departments[d_code]
                    subj_code = f"{code_base}-{d_code}"
                    
                    subj = Subject.unfiltered_objects.filter(
                        school=school,
                        code=subj_code,
                        department=dept_obj
                    ).first()

                    if subj:
                        if subj.is_deleted or not subj.is_core:
                            subj.is_deleted = False
                            subj.deleted_at = None
                            subj.is_core = True
                            subj.save(update_fields=['is_deleted', 'deleted_at', 'is_core'])
                    else:
                        subj = Subject.objects.create(
                            school=school,
                            name=f"{name}",
                            code=subj_code,
                            department=dept_obj,
                            is_core=True
                        )

                    # Link to all forms in this department
                    dept_forms = forms_by_dept_id.get(dept_obj.id, [])
                    if dept_forms:
                        subj.forms.add(*dept_forms)

        return True, "GES basic education template applied successfully across KG-JHS departments."
    except Exception as e:
        return False, str(e)
