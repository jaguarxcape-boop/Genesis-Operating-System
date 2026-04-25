from .models import Department, SchoolForm, Subject

def apply_ges_template(school):
    """
    Seeds the school with standard GES (Ghana Education Service) structure.
    """
    try:
        # 1. Departments
        depts_data = [
            ('EARLY_GRADE', 'Early Grade'),
            ('LOWER_PRIMARY', 'Lower Primary'),
            ('UPPER_PRIMARY', 'Upper Primary'),
            ('JHS', 'JHS'),
        ]
        departments = {}
        for code, label in depts_data:
            dept, _ = Department.objects.get_or_create(
                school=school, 
                name=code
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
            form, _ = SchoolForm.objects.get_or_create(
                school=school,
                name=name,
                code=code,
                department=departments[dept_code]
            )
            created_forms.append(form)

        # 3. Core Subjects & CCP (Common Core Programme for JHS)
        subjects_data = [
            # Primary Level Subjects
            ('Mathematics', 'MATH', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
            ('English Language', 'ENG', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
            ('Science', 'SCI', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
            ('Social Studies', 'SOC', ['UPPER_PRIMARY']),
            ('Religious & Moral Education', 'RME', ['LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS']),
            ('Our World Our People', 'OWOP', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
            ('Creative Arts', 'ARTS', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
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
            ('Physical and Health Education', 'PHE', ['JHS']),
        ]

        for name, code_base, dept_codes in subjects_data:
            for d_code in dept_codes:
                if d_code not in departments:
                    continue
                    
                subj, _ = Subject.objects.get_or_create(
                    school=school,
                    name=f"{name}",
                    code=f"{code_base}-{d_code}",
                    department=departments[d_code],
                    is_core=True
                )
                # Link to all forms in this department
                dept_forms = [f for f in created_forms if f.department == departments[d_code]]
                subj.forms.add(*dept_forms)

        return True, "GES Standard Template (JHS/Primary) applied successfully."
    except Exception as e:
        return False, str(e)
