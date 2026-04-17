from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.utils.html import format_html
from django.urls import reverse
from django.utils.safestring import mark_safe
from django.utils import timezone
from django.db.models import Count
from django.db import models, transaction
from django import forms
from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404, redirect

from .academic_cycle import apply_academic_rollover, term_has_ended
from .attendance import generate_open_calendar_days
from .models import (
    AcademicTerm,
    AcademicYear,
    ClassAttendanceSession,
    Department,
    FormAssignmentToTeacher,
    GradeAuditLog,
    GradeResult,
    PromotionDecision,
    SchoolCalendarDay,
    SchoolForm,
    StudentAttendanceRecord,
    StudentEnrollment,
    StudentProfile,
    Subject,
    SubjectAssignmentToTeacher,
    TeacherProfile,
    User,
    GradingCriteria
)
from django.contrib.admin import AdminSite
from django.http import HttpResponseRedirect


class EnrollStudentWorkflowForm(forms.Form):
    username = forms.CharField(max_length=150, help_text="Required for student login.")
    email = forms.EmailField(required=False, help_text="Optional. Add if the student has an email address.")
    first_name = forms.CharField(max_length=150, label="First Name")
    last_name = forms.CharField(max_length=150, label="Surname")
    other_names = forms.CharField(max_length=100, required=False)
    password1 = forms.CharField(
        label="Password",
        widget=forms.PasswordInput,
        help_text="Set the student's first login password.",
    )
    password2 = forms.CharField(
        label="Confirm Password",
        widget=forms.PasswordInput,
    )
    form = forms.ModelChoiceField(
        queryset=SchoolForm.objects.select_related('department').order_by('name'),
        label="Current Class / Form",
    )
    admission_date = forms.DateField(
        required=False,
        widget=forms.DateInput(attrs={'type': 'date'}),
    )

    def clean_username(self):
        username = self.cleaned_data['username'].strip()
        if User.objects.filter(username=username).exists():
            raise forms.ValidationError("This username is already in use.")
        return username

    def clean_password2(self):
        password1 = self.cleaned_data.get('password1')
        password2 = self.cleaned_data.get('password2')
        if password1 and password2 and password1 != password2:
            raise forms.ValidationError("The two password fields must match.")
        return password2

    def clean_form(self):
        selected_form = self.cleaned_data['form']
        if not selected_form.department_id:
            raise forms.ValidationError("The selected form must belong to a department before enrollment.")
        return selected_form

    def clean(self):
        cleaned_data = super().clean()
        if AcademicYear.objects.filter(is_active=True).count() != 1:
            raise forms.ValidationError(
                "Student enrollment requires exactly one active academic year. Fix academic setup before continuing."
            )
        return cleaned_data

    def save(self):
        with transaction.atomic():
            user = User.objects.create_user(
                username=self.cleaned_data['username'],
                email=self.cleaned_data.get('email', ''),
                password=self.cleaned_data['password1'],
                role=User.Role.STUDENT,
                first_name=self.cleaned_data['first_name'],
                last_name=self.cleaned_data['last_name'],
                other_names=self.cleaned_data.get('other_names') or None,
                is_approved=True,
            )

            profile = user.student_profile
            selected_form = self.cleaned_data['form']
            profile.form = selected_form
            profile.department = selected_form.department
            profile.admission_date = self.cleaned_data.get('admission_date')
            profile.save()

        return user


class EnrollTeacherForm(forms.Form):
    """
    Unified teacher enrollment form - mirrors EnrollStudentWorkflowForm.
    Creates: User + TeacherProfile in atomic transaction.
    Replaces: 3 separate admin pages (user/add, teacherprofile, subjectassignmenttoeteacher).
    
    Validation:
    - Username uniqueness
    - Password match
    - Department exists
    """
    # User fields
    username = forms.CharField(
        max_length=150,
        help_text="Unique login name. e.g., joseph.owusu"
    )
    email = forms.EmailField(
        required=True,
        help_text="Teacher's email address"
    )
    first_name = forms.CharField(
        max_length=150,
        label="First Name"
    )
    last_name = forms.CharField(
        max_length=150,
        label="Last Name (Surname)"
    )
    password1 = forms.CharField(
        label="Password",
        widget=forms.PasswordInput,
        help_text="Set the teacher's first login password",
    )
    password2 = forms.CharField(
        label="Confirm Password",
        widget=forms.PasswordInput,
    )
    
    # Teacher Profile fields
    department = forms.ModelChoiceField(
        queryset=Department.objects.all().order_by('name'),
        label="Department",
        help_text="Which department will this teacher work in?"
    )
    qualification = forms.ChoiceField(
        choices=TeacherProfile.TeacherQualification.choices,
        label="Qualification",
        help_text="Highest education level"
    )
    specialization = forms.ChoiceField(
        choices=TeacherProfile.TeacherSpecialization.choices,
        label="Specialization / Subject Area",
        help_text="Primary subject or area of expertise"
    )

    def clean_username(self):
        """Check username uniqueness"""
        username = self.cleaned_data['username'].strip()
        if User.objects.filter(username=username).exists():
            raise forms.ValidationError("This username is already in use.")
        return username

    def clean_password2(self):
        """Check passwords match"""
        password1 = self.cleaned_data.get('password1')
        password2 = self.cleaned_data.get('password2')
        if password1 and password2 and password1 != password2:
            raise forms.ValidationError("The two password fields must match.")
        return password2

    def clean_department(self):
        """Verify department exists"""
        department = self.cleaned_data['department']
        if not department:
            raise forms.ValidationError("Please select a valid department.")
        return department

    def save(self):
        """Create User + TeacherProfile in atomic transaction"""
        with transaction.atomic():
            # Create User with TEACHER role
            user = User.objects.create_user(
                username=self.cleaned_data['username'],
                email=self.cleaned_data['email'],
                password=self.cleaned_data['password1'],
                role=User.Role.TEACHER,
                first_name=self.cleaned_data['first_name'],
                last_name=self.cleaned_data['last_name'],
                is_approved=True,  # Teachers approved on creation
            )

            # Signal auto-creates TeacherProfile, now populate it
            profile = user.teacher_profile
            profile.department = self.cleaned_data['department']
            profile.qualification = self.cleaned_data['qualification']
            profile.specialization = self.cleaned_data['specialization']
            profile.save()  # Generates employee_id

        return user


class AcademicYearAdminForm(forms.ModelForm):
    class Meta:
        model = AcademicYear
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if 'starts_at' in self.fields:
            # Allow toggling active years without forcing a date edit; model will infer if blank.
            self.fields['starts_at'].required = False


class ArchivedTermMixin:
    """
    Ensures that any record tied to an inactive term or year is strictly Read-Only.
    """
    def _is_archived(self, obj):
        if not obj: return False
        
        # 1. Is it an AcademicYear?
        if hasattr(obj, 'year_status'):
            return not obj.is_active
            
        # 2. Is it an AcademicTerm?
        if hasattr(obj, 'term_status') and hasattr(obj, 'year'):
            return (not obj.is_active) or (obj.year and not obj.year.is_active)
            
        # 3. Is it tied to an AcademicTerm?
        if hasattr(obj, 'term') and obj.term:
            return (not obj.term.is_active) or (obj.term.year and not obj.term.year.is_active)

        # 4. Is it tied to an AcademicYear?
        if hasattr(obj, 'academic_year') and obj.academic_year:
            return not obj.academic_year.is_active
            
        return False

    def has_change_permission(self, request, obj=None):
        if self._is_archived(obj):
            return False
        if hasattr(super(), 'has_change_permission'):
            return super().has_change_permission(request, obj)
        return True

    def has_delete_permission(self, request, obj=None):
        if self._is_archived(obj):
            return False
        if hasattr(super(), 'has_delete_permission'):
            return super().has_delete_permission(request, obj)
        return True

class PortalAdminSite(AdminSite):
    site_header = "St. Francis' Complex School"
    site_title = "School Portal | Admin Dashboard"
    index_title = "Welcome, School Administrator"

    def has_permission(self, request):
        """
        Only allow superusers to access the admin site.
        """
        return request.user.is_active and request.user.is_superuser

    def each_context(self, request):
        context = super().each_context(request)
        context['sf_school_subtitle'] = "Jasikan — School Management Portal"
        return context

    def each_context(self, request):
        context = super().each_context(request)
        rollover_status = getattr(request, 'academic_rollover_status', None)
        if rollover_status is None and request.user.is_authenticated and request.user.is_staff:
            rollover_status = apply_academic_rollover()
            request.academic_rollover_status = rollover_status
        context['academic_rollover_status'] = rollover_status
        context['sf_school_subtitle'] = "Jasikan - School Management Portal"
        return context

    def get_urls(self):
        from django.urls import path
        urls = super().get_urls()
        custom_urls = [
            path('setup-wizard/', self.admin_view(self.setup_wizard), name='setup_wizard'),
            path('students/enroll/', self.admin_view(self.enroll_student_view), name='enroll_student'),
            path('teachers/enroll/', self.admin_view(self.enroll_teacher_view), name='enroll_teacher'),
            path('grades/', self.admin_view(self.grades_dashboard_view), name='grades_dashboard'),
            path('grades/integrity/', self.admin_view(self.grades_integrity_view), name='grades_integrity'),
            path(
                'grades/department/<int:department_id>/',
                self.admin_view(self.grades_department_view),
                name='grades_department',
            ),
            path(
                'grades/department/<int:department_id>/form/<int:form_id>/',
                self.admin_view(self.grades_form_view),
                name='grades_form',
            ),
            path(
                'grades/department/<int:department_id>/form/<int:form_id>/subject/<int:subject_id>/',
                self.admin_view(self.grades_subject_view),
                name='grades_subject',
            ),
            path('academic-years/', self.admin_view(self.academic_year_list_view), name='academic_year_list'),
            path(
                'academic-years/<int:year_id>/',
                self.admin_view(self.academic_year_detail_view),
                name='academic_year_detail',
            ),
            path(
                'academic-years/<int:year_id>/terms/',
                self.admin_view(self.academic_year_terms_view),
                name='academic_year_terms',
            ),
            path('promotions/', self.admin_view(self.promotions_dashboard_view), name='promotions_dashboard'),
            path(
                'promotions/<int:form_id>/',
                self.admin_view(self.promotions_form_view),
                name='promotions_form',
            ),
        ]
        return custom_urls + urls

    def enroll_student_view(self, request):
        from django.shortcuts import redirect, render

        if request.method == 'POST':
            form = EnrollStudentWorkflowForm(request.POST)
            if form.is_valid():
                user = form.save()
                student = user.student_profile
                messages.success(
                    request,
                    f"Student {user.get_full_name() or user.username} enrolled successfully and placed in {student.form}.",
                )
                return redirect('portal_admin:students_studentprofile_change', student.pk)
        else:
            form = EnrollStudentWorkflowForm()

        context = self.each_context(request)
        context.update({
            'title': 'Enroll Student',
            'subtitle': 'Create the student account and assign the current class in one step.',
            'form': form,
        })
        return render(request, 'admin/enroll_student.html', context)

    def enroll_teacher_view(self, request):
        """
        Unified teacher enrollment view - mirrors enroll_student_view.
        GET: Display EnrollTeacherForm
        POST: Validate + save + message + redirect to profile
        """
        from django.shortcuts import redirect, render

        if request.method == 'POST':
            form = EnrollTeacherForm(request.POST)
            if form.is_valid():
                user = form.save()
                teacher = user.teacher_profile
                messages.success(
                    request,
                    f"Teacher {user.get_full_name() or user.username} (ID: {teacher.employee_id}) enrolled successfully in {teacher.department}.",
                )
                return redirect('portal_admin:staff_teacherprofile_change', teacher.pk)
        else:
            form = EnrollTeacherForm()

        context = self.each_context(request)
        context.update({
            'title': 'Enroll Teacher',
            'subtitle': 'Create the teacher account and assign department, qualification, and specialization in one step.',
            'form': form,
        })
        return render(request, 'admin/enroll_teacher.html', context)

    def grades_dashboard_view(self, request):
        from . import views_admin

        return views_admin.grades_dashboard(request, self)

    def grades_integrity_view(self, request):
        from . import views_admin

        return views_admin.grades_integrity(request, self)

    def grades_department_view(self, request, department_id):
        from . import views_admin

        return views_admin.grades_department(request, self, department_id)

    def grades_form_view(self, request, department_id, form_id):
        from . import views_admin

        return views_admin.grades_form(request, self, department_id, form_id)

    def grades_subject_view(self, request, department_id, form_id, subject_id):
        from . import views_admin

        return views_admin.grades_subject(request, self, department_id, form_id, subject_id)

    def academic_year_list_view(self, request):
        from . import views_admin

        return views_admin.academic_year_list(request, self)

    def academic_year_detail_view(self, request, year_id):
        from . import views_admin

        return views_admin.academic_year_detail(request, self, year_id)

    def academic_year_terms_view(self, request, year_id):
        from . import views_admin

        return views_admin.academic_year_terms(request, self, year_id)

    def promotions_dashboard_view(self, request):
        from . import views_admin

        return views_admin.promotions_dashboard(request, self)

    def promotions_form_view(self, request, form_id):
        from . import views_admin

        return views_admin.promotions_form(request, self, form_id)

    def setup_wizard(self, request):
        from django.shortcuts import render, redirect
        from django.contrib import messages
        from .models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject

        rollover_status = getattr(request, 'academic_rollover_status', None)
        if rollover_status is None and request.user.is_authenticated and request.user.is_staff:
            rollover_status = apply_academic_rollover()
            request.academic_rollover_status = rollover_status
        
        has_active_year = AcademicYear.objects.filter(is_active=True).exists()
        has_active_term = AcademicTerm.objects.filter(is_active=True).exists()
        has_dept = Department.objects.exists()
        has_form = SchoolForm.objects.exists()
        has_subject = Subject.objects.exists()

        if all([has_active_year, has_active_term, has_dept, has_form, has_subject]):
            messages.success(request, "Setup complete! Welcome to the portal.")
            return redirect('portal_admin:index')

        if request.method == "POST":
            step = request.POST.get('step')
            if step == 'year' and not has_active_year:
                year_val = request.POST.get('year')
                if year_val:
                    normalized_year = AcademicYear.normalize_year_label(year_val)
                    existing_year = AcademicYear.objects.filter(year=normalized_year).first()
                    if existing_year:
                        if existing_year.is_active:
                            messages.info(
                                request,
                                f"Academic Year {normalized_year} already exists and is already active.",
                            )
                            return redirect('portal_admin:setup_wizard')

                        if existing_year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED or existing_year.is_ended:
                            messages.error(
                                request,
                                f"Academic Year {normalized_year} already exists and has been closed. "
                                "Open the existing record if you need to review it, or create the next academic year instead.",
                            )
                            return redirect('portal_admin:academics_academicyear_change', existing_year.pk)

                        existing_year.is_active = True
                        existing_year.save()
                        messages.success(
                            request,
                            f"Academic Year {normalized_year} already existed and has been activated instead of creating a duplicate.",
                        )
                        return redirect('portal_admin:setup_wizard')

                    AcademicYear.objects.create(
                        year=normalized_year,
                        starts_at=AcademicYear.infer_start_date(normalized_year),
                        year_status=AcademicYear.AcademicYearStatus.ACTIVE,
                        is_active=True,
                    )
                    messages.success(request, f"Academic Year {normalized_year} created and activated.")
                    return redirect('portal_admin:setup_wizard')
            elif step == 'term' and has_active_year and not has_active_term:
                active_year = AcademicYear.objects.filter(is_active=True).first()

                # Recovery Path 1: Explicit re-activation via ID (e.g. from a "Restore" button)
                activate_id = request.POST.get('activate_term_id')
                if activate_id:
                    term_obj = get_object_or_404(AcademicTerm, id=activate_id, year=active_year)
                    if term_has_ended(term_obj):
                        messages.error(
                            request,
                            f"{term_obj.get_term_display()} has already ended and cannot be re-activated from the setup wizard.",
                        )
                        return redirect('portal_admin:setup_wizard')
                    term_obj.is_active = True
                    term_obj.save()
                    messages.success(request, f"{term_obj.get_term_display()} has been re-activated.")
                    return redirect('portal_admin:academic_year_terms', term_obj.year.pk)

                # Recovery Path 2: Handle duplicate name selection in the dropdown
                term_val = request.POST.get('term')
                if term_val:
                    existing = AcademicTerm.objects.filter(year=active_year, term=term_val).first()
                    if existing:
                        if term_has_ended(existing):
                            messages.error(
                                request,
                                f"{existing.get_term_display()} has already ended and cannot be re-activated from the setup wizard.",
                            )
                            return redirect('portal_admin:setup_wizard')
                        existing.is_active = True
                        existing.save()
                        messages.success(request, f"{existing.get_term_display()} was already in the system and has been re-activated.")
                        return redirect('portal_admin:academic_year_terms', existing.year.pk)
                    else:
                        AcademicTerm.objects.create(year=active_year, term=term_val, term_status=AcademicTerm.AcademicTermStatus.ACTIVE, is_active=True)
                        messages.success(request, f"{term_val} created and activated.")
                        return redirect('portal_admin:setup_wizard')
            elif step == 'dept' and has_active_term and not has_dept:
                dept_vals = request.POST.getlist('dept[]')
                if dept_vals:
                    count = 0
                    for dv in dept_vals:
                        Department.objects.get_or_create(name=dv)
                        count += 1
                    messages.success(request, f"{count} Department(s) created.")
                    return redirect('portal_admin:setup_wizard')
            elif step == 'form' and has_dept and not has_form:
                from django.db import IntegrityError
                form_names = request.POST.getlist('form_name[]')
                form_codes = request.POST.getlist('form_code[]')
                form_depts = request.POST.getlist('form_dept[]') # Per-row department
                if form_names and form_codes and form_depts:
                    # ➕ Phase 2: Pre-validate all rows before creating any
                    errors = []
                    
                    # Check for duplicates within the submitted batch
                    seen_names = set()
                    seen_codes = set()
                    for n, c in zip(form_names, form_codes):
                        n_clean = n.strip()
                        c_clean = c.strip()
                        
                        if n_clean and c_clean:
                            # Case-insensitive comparison
                            n_upper = n_clean.upper()
                            c_upper = c_clean.upper()
                            
                            if n_upper in seen_names:
                                errors.append(f"Duplicate class name: '{n_clean}'")
                            if c_upper in seen_codes:
                                errors.append(f"Duplicate class code: '{c_clean}'")
                            seen_names.add(n_upper)
                            seen_codes.add(c_upper)
                    
                    # Check for duplicates in database
                    for n, c in zip(form_names, form_codes):
                        n_clean = n.strip()
                        c_clean = c.strip()
                        if n_clean and c_clean:
                            if SchoolForm.objects.filter(name=n_clean).exists():
                                errors.append(f"Class name '{n_clean}' already exists in the system")
                            if SchoolForm.objects.filter(code=c_clean).exists():
                                errors.append(f"Class code '{c_clean}' already exists in the system")
                    
                    if errors:
                        messages.error(request, f"Cannot create forms due to the following issues:\n- " + "\n- ".join(errors))
                        return redirect('portal_admin:setup_wizard')
                    
                    # ✅ Now safe to create all rows
                    count = 0
                    creation_errors = []
                    for n, c, did in zip(form_names, form_codes, form_depts):
                        if n.strip() and c.strip() and did:
                            try:
                                dept = Department.objects.get(id=did)
                                SchoolForm.objects.create(name=n.strip(), code=c.strip(), department=dept)
                                count += 1
                            except Department.DoesNotExist:
                                creation_errors.append(f"Department with ID {did} not found")
                            except IntegrityError as e:
                                creation_errors.append(f"Error creating form '{n.strip()}': {str(e)}")
                    
                    if creation_errors:
                        messages.error(request, f"Some forms could not be created:\n- " + "\n- ".join(creation_errors))
                        return redirect('portal_admin:setup_wizard')
                    
                    messages.success(request, f"{count} Form(s) created successfully.")
                    return redirect('portal_admin:setup_wizard')
            elif step == 'subject' and has_form and not has_subject:
                import json
                try:
                    subject_data = request.POST.get('subject_data', '[]')
                    groups = json.loads(subject_data)
                    count = 0
                    for group in groups:
                        dept_id = group.get('dept_id')
                        form_ids = group.get('form_ids', [])
                        subjects = group.get('subjects', [])
                        
                        if dept_id and form_ids and subjects:
                            dept = Department.objects.get(id=dept_id)
                            for s in subjects:
                                name = s.get('name', '').strip()
                                code = s.get('code', '').strip()
                                if name and code:
                                    # Ensure uniqueness: Look for existsing subject by name & department pair
                                    subj, created = Subject.objects.get_or_create(
                                        name=name, 
                                        department=dept,
                                        defaults={'code': code}
                                    )
                                    # Link to multiple forms
                                    for fid in form_ids:
                                        subj.forms.add(SchoolForm.objects.get(id=fid))
                                    count += 1
                    messages.success(request, f"Setup Complete! {count} Subject(s) created and assigned.")
                    return redirect('portal_admin:setup_wizard')
                except (json.JSONDecodeError, Exception) as e:
                    messages.error(request, f"Error processing subjects: {str(e)}")
                    return redirect('portal_admin:setup_wizard')

        context = self.each_context(request)
        context.update({
            'title': 'Portal Setup Wizard',
            'has_active_year': has_active_year,
            'has_active_term': has_active_term,
            'has_dept': has_dept,
            'has_form': has_form,
            'has_subject': has_subject,
            'year_choices': AcademicYear.get_year_suggestions(),
            'term_choices': AcademicTerm.AcademicTermChoices.choices,
            'inactive_terms': AcademicTerm.objects.filter(year__is_active=True, is_active=False),
            'dept_choices': Department.DepartmentChoices.choices,
            # ⬆️ REMOVED: 'subj_choices' - no longer needed as Subject.name is now free-form
            'departments': Department.objects.all(),
            'forms_list': SchoolForm.objects.all(),
        })
        return render(request, 'admin/setup_wizard.html', context)

    def app_index(self, request, app_label, extra_context=None):
        """
        Intercept requests to the app-specific index (e.g., /admin/portal/) 
        and safely route them to the single unified root dashboard.
        """
        from django.shortcuts import redirect
        return redirect('portal_admin:index')

    def index(self, request, extra_context=None):
        # --- Live stats for dashboard ---
        extra_context = extra_context or {}

        # Counts
        extra_context['total_students'] = StudentProfile.objects.filter(is_active=True).count()
        extra_context['total_teachers'] = TeacherProfile.objects.filter(is_active=True).count()
        extra_context['total_admins'] = User.objects.filter(role=User.Role.ADMIN).count()
        extra_context['total_departments'] = Department.objects.count()

        # Pending approvals
        extra_context['pending_users'] = User.objects.filter(is_approved=False, is_superuser=False).order_by('-date_joined')[:5]
        extra_context['pending_count'] = User.objects.filter(is_approved=False, is_superuser=False).count()

        # Active term
        extra_context['active_year'] = AcademicYear.objects.filter(is_active=True).first()
        extra_context['active_term'] = AcademicTerm.objects.filter(is_active=True).first()

        # Enrollment by department
        departments = Department.objects.annotate(student_count=Count('students')).order_by('name')
        max_students = max((d.student_count for d in departments), default=1)
        extra_context['department_enrollment'] = [
            {
                'name': d.get_name_display(),
                'count': d.student_count,
                'pct': round((d.student_count / max_students) * 100) if max_students > 0 else 0,
            }
            for d in departments
        ]

        return super().index(request, extra_context)

    def get_app_list(self, request, fill_fields=None):
        """
        Customizes the order of models on the admin index page.
        """
        app_list = super().get_app_list(request, fill_fields)
        
        # Define your logical order here
        ordering = {
            "AcademicYear": 1,
            "AcademicTerm": 2,
            "SchoolCalendarDay": 3,
            "SchoolForm": 4,
            "Department": 5,
            "Subject": 6,
            "User": 7,
            "StudentProfile": 8,
            "StudentEnrollment": 9,
            "TeacherProfile": 10,
            "SubjectAssignmentToTeacher": 11,
            "FormAssignmentToTeacher": 12,
            "ClassAttendanceSession": 13,
            "StudentAttendanceRecord": 14,
            "GradeResult": 15,
            "GradeAuditLog": 16,
            "GradingCriteria": 17,
        }

        for app in app_list:
            if app['app_label'] == 'portal':
                # Filter out AcademicTerm to enforce nested management via Academic Years
                app['models'] = [m for m in app['models'] if m['object_name'] != 'AcademicTerm']
                app['models'].sort(key=lambda x: ordering.get(x['object_name'], 99))
        
        return app_list

# Instantiate the custom site
admin_site = PortalAdminSite(name='portal_admin')

# admin_site.register(User)
# admin_site.register(StudentProfile)
# admin_site.register(Subject) # Replaced by @admin.register below


@admin.register(SchoolForm, site=admin_site)
class SchoolFormAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'department', 'next_form')
    search_fields = ('name', 'code')
    list_filter = ('department',)

@admin.register(AcademicYear, site=admin_site)
class AcademicYearAdmin(admin.ModelAdmin):
    form = AcademicYearAdminForm
    list_display = ('year', 'year_status', 'is_active', 'created_at')
    search_fields = ('year',)
    list_filter = ('is_active', 'year_status')
    readonly_fields = ('year_status',)
    list_per_page = 25

@admin.register(AcademicTerm, site=admin_site)
class AcademicTermAdmin(admin.ModelAdmin):
    list_display = ('term', 'year', 'grading_criteria', 'starts_on', 'ends_on', 'term_status', 'is_active', 'is_locked')
    list_filter = ('year', 'grading_criteria', 'is_active', 'is_locked')
    search_fields = ('year__year', 'term')
    readonly_fields = ('term_status', 'attendance_calendar_status', 'attendance_calendar_tools')
    actions = ('generate_calendar_days_action',)
    list_per_page = 25

    def has_add_permission(self, request):
        if not super().has_add_permission(request):
            return False
        return AcademicYear.objects.filter(is_active=True).exists()

    def add_view(self, request, form_url='', extra_context=None):
        if not AcademicYear.objects.filter(is_active=True).exists():
            messages.error(
                request,
                'Create and activate a new academic year before adding a new term.',
            )
            return redirect('portal_admin:setup_wizard')
        return super().add_view(request, form_url=form_url, extra_context=extra_context)

    def response_add(self, request, obj, post_url_continue=None):
        """Redirect back to nested year terms list if coming from there."""
        if "_continue" not in request.POST and "year" in request.GET:
            return HttpResponseRedirect(reverse('portal_admin:academic_year_terms', args=[request.GET['year']]))
        return super().response_add(request, obj, post_url_continue)

    def response_change(self, request, obj):
        """Redirect back to nested year terms list if coming from there."""
        if "_continue" not in request.POST and "year" in request.GET:
            return HttpResponseRedirect(reverse('portal_admin:academic_year_terms', args=[request.GET['year']]))
        return super().response_change(request, obj)

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        """Pre-select the year if passed in the query string."""
        if db_field.name == "year":
            year_id = request.GET.get('year')
            if year_id:
                kwargs["initial"] = year_id
        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    fieldsets = (
        ('Term Setup', {
            'fields': ('year', 'term', 'grading_criteria', 'starts_on', 'ends_on', 'ended_at', 'is_active', 'is_locked', 'term_status'),
        }),
        ('Attendance Calendar', {
            'fields': ('attendance_calendar_status', 'attendance_calendar_tools'),
            'description': 'Generate or review the term calendar days used by the class attendance register.',
        }),
    )

    def get_urls(self):
        from django.urls import path

        urls = super().get_urls()
        custom_urls = [
            path(
                '<path:object_id>/generate-calendar/',
                self.admin_site.admin_view(self.generate_calendar_days_view),
                name='portal_academicterm_generate_calendar',
            ),
        ]
        return custom_urls + urls

    def _run_calendar_generation(self, request, terms):
        created_total = 0
        updated_total = 0
        preserved_total = 0
        errors = []

        for term in terms:
            try:
                summary = generate_open_calendar_days(term)
            except ValidationError as exc:
                error_text = '; '.join(exc.messages)
                errors.append(f'{term}: {error_text}')
                continue

            created_total += summary['created_count']
            updated_total += summary['updated_count']
            preserved_total += summary['preserved_exception_count']

        if created_total or updated_total or preserved_total:
            self.message_user(
                request,
                (
                    f'Attendance calendar updated: {created_total} new weekdays, '
                    f'{updated_total} week-number refreshes, '
                    f'{preserved_total} existing holiday/closure days preserved.'
                ),
                level=messages.SUCCESS,
            )

        for error in errors:
            self.message_user(request, error, level=messages.WARNING)

    @admin.action(description='Generate Monday-Friday school calendar days for selected terms')
    def generate_calendar_days_action(self, request, queryset):
        self._run_calendar_generation(request, queryset)

    def generate_calendar_days_view(self, request, object_id):
        term = get_object_or_404(AcademicTerm, pk=object_id)
        self._run_calendar_generation(request, [term])
        return HttpResponseRedirect(
            reverse('portal_admin:academics_academicterm_change', args=[term.pk])
        )

    def attendance_calendar_tools(self, obj):
        if not obj or not obj.pk:
            return 'Save this term first, then generate its calendar days here.'

        generate_url = reverse('portal_admin:academics_academicterm_generate_calendar', args=[obj.pk])
        calendar_url = (
            reverse('portal_admin:portal_schoolcalendarday_changelist')
            + f'?term__id__exact={obj.pk}'
        )

        return format_html(
            '<div style="display:flex;flex-wrap:wrap;gap:10px;">'
            '<a class="button" href="{}">Generate Calendar Days</a>'
            '<a class="button" href="{}">View Calendar Days</a>'
            '</div>'
            '<p style="margin:8px 0 0;color:#6b7280;">'
            'This generates Monday-Friday school days from the term start and end dates, while preserving existing holidays and closures.'
            '</p>',
            generate_url,
            calendar_url,
        )
    attendance_calendar_tools.short_description = 'Calendar Tools'

    def attendance_calendar_status(self, obj):
        if not obj or not obj.pk:
            return 'Save this term first to view attendance-calendar status.'

        calendar_days = SchoolCalendarDay.objects.filter(term=obj).order_by('date')
        if not calendar_days.exists():
            return mark_safe(
                '<div style="padding:10px 12px;border-radius:10px;background:#fff7ed;border:1px solid #fdba74;color:#9a3412;">'
                '<strong>Not generated yet.</strong> No calendar days exist for this term yet.'
                '</div>'
            )

        total_days = calendar_days.count()
        open_days = calendar_days.filter(day_status=SchoolCalendarDay.DayStatus.OPEN).count()
        exception_days = total_days - open_days
        first_day = calendar_days.first().date
        last_day = calendar_days.last().date

        return format_html(
            '<div style="padding:10px 12px;border-radius:10px;background:#ecfdf5;border:1px solid #86efac;color:#166534;">'
            '<strong>Generated.</strong> {}</div>'
            '<div style="margin-top:8px;color:#475569;">'
            'Open school days: <strong>{}</strong> &nbsp;|&nbsp; '
            'Holiday / closure days: <strong>{}</strong> &nbsp;|&nbsp; '
            'Coverage: <strong>{}</strong> to <strong>{}</strong>'
            '</div>',
            f'{total_days} calendar day{"s" if total_days != 1 else ""} currently exist for this term.',
            open_days,
            exception_days,
            first_day,
            last_day,
        )
    attendance_calendar_status.short_description = 'Calendar Status'


@admin.register(SchoolCalendarDay, site=admin_site)
class SchoolCalendarDayAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = ('date', 'get_weekday_label', 'term', 'week_number', 'day_status', 'label')
    list_filter = ('term', 'day_status', 'week_number')
    search_fields = ('label', 'notes', 'term__year__year', 'term__term')
    readonly_fields = ('week_number', 'created_at', 'updated_at')
    list_select_related = ('term__year',)
    list_per_page = 50

    def get_weekday_label(self, obj):
        return obj.date.strftime('%A')
    get_weekday_label.short_description = 'Weekday'


@admin.register(ClassAttendanceSession, site=admin_site)
class ClassAttendanceSessionAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = ('calendar_day', 'form_assignment', 'marked_by', 'is_submitted', 'submitted_at')
    list_filter = ('term', 'is_submitted', 'form_assignment__form')
    search_fields = (
        'form_assignment__form__name',
        'form_assignment__teacher__user__first_name',
        'form_assignment__teacher__user__last_name',
        'calendar_day__label',
    )
    readonly_fields = ('created_at', 'updated_at')
    list_select_related = ('calendar_day', 'form_assignment__form', 'marked_by__user', 'term')
    list_per_page = 50


@admin.register(StudentAttendanceRecord, site=admin_site)
class StudentAttendanceRecordAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = ('student', 'session', 'attendance_status', 'remark')
    list_filter = ('attendance_status', 'session__term', 'session__form_assignment__form')
    search_fields = (
        'student__user__first_name',
        'student__user__last_name',
        'student__admission_number',
        'remark',
    )
    readonly_fields = ('created_at', 'updated_at')
    list_select_related = ('student__user', 'session__calendar_day', 'session__form_assignment__form')
    list_per_page = 100

@admin.register(Subject, site=admin_site)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'department', 'is_core', 'is_elective', 'get_forms')
    list_filter = ('department', 'forms', 'is_core', 'is_elective')
    filter_horizontal = ('forms',)
    search_fields = ('name', 'code')

    def get_forms(self, obj):
        return ", ".join([f.code for f in obj.forms.all()])
    get_forms.short_description = 'Assigned Levels'

    def formfield_for_manytomany(self, db_field, request, **kwargs):
        """
        Smart Filtering: If the subject has a department, only show forms for that department.
        """
        if db_field.name == "forms":
            # If we are editing an existing subject
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                subject = self.get_object(request, obj_id)
                if subject and subject.department:
                    kwargs["queryset"] = SchoolForm.objects.filter(department=subject.department)
        return super().formfield_for_manytomany(db_field, request, **kwargs)

    class Media:
        js = ('admin/js/subject_form_filter.js',)
@admin.register(User, site=admin_site)
class UserAdmin(BaseUserAdmin):
    list_display = ('username', 'email', 'first_name', 'last_name', 'role', 'is_staff')
    list_filter = ('role', 'is_staff', 'is_superuser', 'is_active', 'groups')
    fieldsets = BaseUserAdmin.fieldsets + (
        (None, {'fields': ('role', 'is_approved', 'other_names')}),
    )
    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        (None, {'fields': ('role', 'is_approved', 'other_names')}),
    )

class GradeResultInline(admin.TabularInline):
    model = GradeResult
    extra = 0
    fields = ('subject', 'test_1', 'group_work', 'test_2', 'project_work', 'exam_score', 'total_score', 'grade_letter')
    readonly_fields = fields
    can_delete = False
    show_change_link = True

    def get_queryset(self, request):
        """Only display grades for the current active term to avoid UI clutter."""
        qs = super().get_queryset(request)
        return qs.filter(term__is_active=True)

    class Media:
        js = ('admin/js/grade_limits.js',)

    formfield_overrides = {
        models.DecimalField: {
            'widget': forms.TextInput(attrs={
                'style': 'width: 70px; text-align: center;', 
                'inputmode': 'decimal',
                'pattern': r'^[0-9]+(\.[0-9]+)?$',
                'title': 'Positive numbers and decimals only'
            })
        },
        models.ForeignKey: {'widget': forms.Select(attrs={'style': 'min-width: 160px; max-width: 250px;'})},
    }

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        """
        Smart Filtering: Only show subjects that belong to the student's department.
        """
        if db_field.name == "subject":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                student = StudentProfile.objects.filter(pk=obj_id).first()
                if student and student.department:
                    kwargs["queryset"] = Subject.objects.filter(department=student.department)
        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def formfield_for_dbfield(self, db_field, request, **kwargs):
        formfield = super().formfield_for_dbfield(db_field, request, **kwargs)
        # Disable all related add/change/view/delete icons to keep the grading table clean
        if formfield and hasattr(formfield.widget, 'can_add_related'):
            formfield.widget.can_add_related = False
            formfield.widget.can_change_related = False
            formfield.widget.can_delete_related = False
            formfield.widget.can_view_related = False
        return formfield

    def has_add_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

@admin.register(StudentProfile, site=admin_site)
class StudentProfileAdmin(admin.ModelAdmin):
    list_display = ('admission_number', 'get_full_name', 'get_form_badge', 'get_department_badge', 'get_gender_badge', 'get_status_badge')
    list_filter = ('department', 'form', 'gender', 'is_active', 'is_alumnus')
    search_fields = ('admission_number', 'user__first_name', 'user__last_name', 'user__username')
    readonly_fields = (
        'admission_number',
        'get_current_enrollment_summary',
        'get_enrollment_history_link',
        'get_assigned_subjects',
        'created_at',
        'updated_at',
    )
    filter_horizontal = ('elective_subjects',)
    list_per_page = 25

    fieldsets = (
        ('🪪 Account Info', {
            'fields': ('user', 'admission_number', 'is_active', 'is_alumnus')
        }),
        ('🎓 Academic Details', {
            'fields': (
                'form',
                'department',
                'get_current_enrollment_summary',
                'get_enrollment_history_link',
                'elective_subjects',
                'get_assigned_subjects',
                'admission_date',
                'previous_school',
            )
        }),
        ('👤 Personal Details', {
            'fields': ('gender', 'date_of_birth', 'nationality', 'religion', 'blood_group', 'profile_picture')
        }),
        ('🏠 Contact & Guardian', {
            'fields': ('residential_address', 'gps_address', 'guardian_title', 'guardian_name', 'guardian_relationship', 'guardian_phone', 'guardian_email', 'guardian_occupation')
        }),
        ('🏥 Medical Info', {
            'fields': ('allergies', 'medical_conditions'),
            'classes': ('collapse',)
        }),
        ('🕐 Metadata', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )

    inlines = [GradeResultInline]
    # ── List Display Badges ──

    def get_full_name(self, obj):
        return obj.user.get_full_name() or obj.user.username
    get_full_name.short_description = 'Student Name'
    get_full_name.admin_order_field = 'user__last_name'

    def get_form_badge(self, obj):
        if obj.form:
            return format_html(
                '<span style="background:#e8f0fe;color:#1a3a5c;padding:3px 10px;border-radius:99px;'
                'font-size:11px;font-weight:700;letter-spacing:0.3px;">{}</span>',
                obj.form.code
            )
        return mark_safe('<span style="color:#999;font-size:12px;">—</span>')
    get_form_badge.short_description = 'Form'

    def get_department_badge(self, obj):
        colors = {
            'JHS':           ('#1a3a5c', '#dbeafe'),
            'UPPER_PRIMARY': ('#065f46', '#d1fae5'),
            'LOWER_PRIMARY': ('#92400e', '#fef3c7'),
            'EARLY_GRADE':   ('#6b21a8', '#f3e8ff'),
        }
        if obj.department:
            code = obj.department.name
            fg, bg = colors.get(code, ('#374151', '#f3f4f6'))
            return format_html(
                '<span style="background:{};color:{};padding:3px 10px;border-radius:99px;'
                'font-size:11px;font-weight:700;">{}</span>',
                bg, fg, obj.department.get_name_display()
            )
        return mark_safe('<span style="color:#999;font-size:12px;">—</span>')
    get_department_badge.short_description = 'Department'

    def get_gender_badge(self, obj):
        if obj.gender == 'MALE':
            return mark_safe('<span style="color:#1d4ed8;font-size:13px;">♂</span> Male')
        elif obj.gender == 'FEMALE':
            return mark_safe('<span style="color:#be185d;font-size:13px;">♀</span> Female')
        return '—'
    get_gender_badge.short_description = 'Gender'

    def get_status_badge(self, obj):
        if obj.is_alumnus:
            return mark_safe('<span style="background:#f3f4f6;color:#6b7280;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:600;">Alumnus</span>')
        if obj.is_active:
            return mark_safe('<span style="background:#d1fae5;color:#065f46;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:600;">Active</span>')
        return mark_safe('<span style="background:#fee2e2;color:#991b1b;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:600;">Inactive</span>')
    get_status_badge.short_description = 'Status'

    def get_assigned_subjects(self, obj):
        if not obj.form or not obj.department:
            return "No Form/Department assigned"
        
        # 1. Get All Core subjects for this Form/Dept
        core_subjects = Subject.objects.filter(
            forms=obj.form,
            department=obj.department,
            is_elective=False
        ).distinct()
        
        # 2. Get the student's specifically selected electives
        elective_subjects = obj.elective_subjects.all()

        combined_subjects = list(core_subjects) + list(elective_subjects)
        
        if not combined_subjects:
            return "No subjects linked to this student"
            
        links = []
        for s in combined_subjects:
            # URL to GradeResult changelist filtered by student and subject
            url = reverse('portal_admin:portal_graderesult_changelist') + f"?student__id__exact={obj.id}&subject__id__exact={s.id}"
            links.append(format_html('<li><a href="{}">{}</a></li>', url, s.name))
            
        return format_html('<ul style="margin: 0; padding-left: 20px;">{}</ul>', mark_safe("".join(links)))

    def formfield_for_manytomany(self, db_field, request, **kwargs):
        """
        Smart Filtering for Electives: Only show elective subjects from the student's department.
        """
        if db_field.name == "elective_subjects":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                student = StudentProfile.objects.filter(pk=obj_id).first()
                if student and student.department:
                    kwargs["queryset"] = Subject.objects.filter(
                        department=student.department,
                        is_elective=True
                    )
            else:
                # If creating new student, just show all electives
                kwargs["queryset"] = Subject.objects.filter(is_elective=True)
        return super().formfield_for_manytomany(db_field, request, **kwargs)
    
    get_assigned_subjects.short_description = "Assigned Subjects (Click to View Grades)"

    def get_current_enrollment_summary(self, obj):
        enrollment = obj.current_enrollment
        if not enrollment:
            return "No current enrollment record"

        return format_html(
            '<strong>{}</strong> in {} ({})',
            enrollment.academic_year.year,
            enrollment.form.name,
            enrollment.department.get_name_display(),
        )
    get_current_enrollment_summary.short_description = "Current Enrollment"

    def get_enrollment_history_link(self, obj):
        url = (
            reverse('portal_admin:students_studentenrollment_changelist')
            + f'?student__id__exact={obj.id}'
        )
        count = obj.enrollments.count()
        label = "View Enrollment History" if count else "Open Enrollment Ledger"
        return format_html(
            '<a class="button" href="{}">{} ({})</a>',
            url,
            label,
            count,
        )
    get_enrollment_history_link.short_description = "Enrollment History"


@admin.register(StudentEnrollment, site=admin_site)
class StudentEnrollmentAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = (
        'student',
        'academic_year',
        'form',
        'department',
        'status',
        'is_current',
        'started_at',
        'ended_at',
    )
    list_filter = ('academic_year', 'department', 'form', 'status', 'is_current')
    search_fields = (
        'student__user__first_name',
        'student__user__last_name',
        'student__admission_number',
        'form__name',
        'academic_year__year',
    )
    readonly_fields = ('created_at', 'updated_at')
    list_select_related = ('student__user', 'academic_year', 'form', 'department')
    list_per_page = 25

@admin.register(TeacherProfile, site=admin_site)
class TeacherProfileAdmin(admin.ModelAdmin):
    list_display = ('employee_id', 'get_full_name', 'department', 'specialization', 'is_active')
    list_filter = ('department', 'qualification', 'specialization', 'is_active')
    search_fields = ('employee_id', 'user__first_name', 'user__last_name')
    readonly_fields = ('employee_id', 'get_assigned_subjects', 'created_at', 'updated_at')
    list_per_page = 25

    fieldsets = (
        ('Account Info', {
            'fields': ('user', 'employee_id', 'is_active')
        }),
        ('Professional Details', {
            'fields': ('department', 'qualification', 'specialization', 'hire_date', 'get_assigned_subjects')
        }),
        ('Contact Information', {
            'fields': ('phone_number', 'address', 'gps_address', 'house_number')
        }),
        ('Banking Details', {
            'fields': ('account_provider_name', 'account_number', 'account_holder_name'),
            'classes': ('collapse',)
        }),
        ('Metadata', {
            'fields': ('created_at', 'updated_at'),
            'classes': ('collapse',)
        }),
    )

    def get_form(self, request, obj=None, change=False, **kwargs):
        """
        Hide Add, Change, Delete, and View buttons for User and Department fields.
        Modifying the base_fields' widgets is the most robust way to suppress
        related object management icons (Plus, Pencil, Trash, Eye).
        """
        form = super().get_form(request, obj, change, **kwargs)
        for field_name in ['user', 'department']:
            if field_name in form.base_fields:
                widget = form.base_fields[field_name].widget
                # Disable all related action icons
                widget.can_add_related = False
                widget.can_change_related = False
                widget.can_delete_related = False
                widget.can_view_related = False
        return form

    def add_view(self, request, form_url='', extra_context=None):
        """
        Add a guidance message informing the user to enroll the teacher first
        before creating a profile.
        """
        enroll_url = reverse('portal_admin:enroll_teacher')
        messages.info(
            request,
            mark_safe(
                f'Before you can create a profile for a teacher, you must '
                f'<a href="{enroll_url}" style="font-weight: bold; text-decoration: underline;">enroll the teacher first</a> '
                f'to create their user account.'
            )
        )
        return super().add_view(request, form_url, extra_context)

    def get_full_name(self, obj):
        return obj.user.get_full_name()
    get_full_name.short_description = 'Full Name'
    get_full_name.admin_order_field = 'user__last_name'

    def get_assigned_subjects(self, obj):
        if not obj or not obj.pk:
            return "Save the profile to see assignments."

        assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher=obj
        ).select_related('subject', 'form', 'term__year').order_by('-term__year__year', '-term__term', 'subject__name')
        
        if not assignments.exists():
            return mark_safe('<span style="color: #64748b; font-style: italic;">No subjects assigned yet.</span>')
            
        items = []
        for a in assignments:
            term_label = f"{a.term.get_term_display()} ({a.term.year.year})"
            url = reverse('portal_admin:staff_subjectassignmenttoteacher_change', args=[a.pk])
            
            # Styling for active vs historical terms
            active_style = 'font-weight: bold; color: #166534;' if a.term.is_active else 'color: #64748b;'
            border_color = '#22c55e' if a.term.is_active else '#cbd5e1'
            bg_color = '#f0fdf4' if a.term.is_active else 'transparent'
            
            items.append(format_html(
                '<li style="margin-bottom: 8px; list-style-type: none; border-left: 4px solid {}; padding: 4px 12px; background: {}; border-radius: 0 4px 4px 0;">'
                '<span style="font-size: 0.85em; {}">{}</span><br>'
                '<strong style="color: #1a3a5c;">{}</strong> — <a href="{}" style="text-decoration: underline;">{}</a>'
                '</li>',
                border_color, bg_color, active_style, term_label, a.form.name, url, a.subject.name
            ))
            
        return format_html(
            '<ul style="margin: 0; padding: 0; max-height: 300px; overflow-y: auto; border: 1px solid #e2e8f0; padding: 10px; border-radius: 8px; background: #fafafa;">{}</ul>', 
            mark_safe("".join(items))
        )
    get_assigned_subjects.short_description = 'Subjects & Classes Taught'


class BaseSubjectAssignmentAdminForm(forms.ModelForm):
    class Meta:
        model = SubjectAssignmentToTeacher
        fields = ('teacher', 'subject', 'term', 'form')

    def _selected_subject(self):
        subject = getattr(self, 'cleaned_data', {}).get('subject')
        if subject:
            return subject

        subject_id = self.data.get('subject') or self.initial.get('subject')
        if subject_id:
            return Subject.objects.filter(pk=subject_id).first()
        return None

    def _selected_teacher(self):
        teacher = getattr(self, 'cleaned_data', {}).get('teacher')
        if teacher:
            return teacher

        teacher_id = self.data.get('teacher') or self.initial.get('teacher')
        if teacher_id:
            return TeacherProfile.objects.filter(pk=teacher_id).first()
        return None

    def _candidate_forms_queryset(self):
        subject = self._selected_subject()
        if subject:
            return subject.forms.order_by('name')
        return SchoolForm.objects.order_by('name')

    def _validate_assignment(self, teacher, subject, term, form_obj):
        conflict = SubjectAssignmentToTeacher.objects.filter(
            subject=subject,
            form=form_obj,
            term=term,
        )
        if self.instance.pk:
            conflict = conflict.exclude(pk=self.instance.pk)

        existing = conflict.select_related('teacher__user').first()
        if existing:
            teacher_name = existing.teacher.user.get_full_name() or existing.teacher.user.username
            raise forms.ValidationError(
                f'{form_obj.name} is already assigned to {teacher_name} for this subject and term.'
            )

        candidate = SubjectAssignmentToTeacher(
            teacher=teacher,
            subject=subject,
            form=form_obj,
            term=term,
        )
        if self.instance.pk:
            candidate.pk = self.instance.pk
        candidate.full_clean()


class SubjectAssignmentAdminAddForm(BaseSubjectAssignmentAdminForm):
    forms_to_assign = forms.ModelMultipleChoiceField(
        queryset=SchoolForm.objects.none(),
        required=True,
        help_text='Select one or more forms. The admin will create one assignment row per form.',
    )

    class Meta(BaseSubjectAssignmentAdminForm.Meta):
        fields = ('teacher', 'subject', 'term')

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields['forms_to_assign'].queryset = self._candidate_forms_queryset()

    def clean(self):
        cleaned_data = super().clean()
        teacher = cleaned_data.get('teacher')
        subject = cleaned_data.get('subject')
        term = cleaned_data.get('term')
        forms_to_assign = cleaned_data.get('forms_to_assign')

        if not teacher or not subject or not term or not forms_to_assign:
            return cleaned_data

        for form_obj in forms_to_assign:
            try:
                self._validate_assignment(teacher, subject, term, form_obj)
            except forms.ValidationError as exc:
                self.add_error('forms_to_assign', exc)

        return cleaned_data


class SubjectAssignmentAdminChangeForm(BaseSubjectAssignmentAdminForm):
    class Meta(BaseSubjectAssignmentAdminForm.Meta):
        fields = ('teacher', 'subject', 'form', 'term')

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if 'form' in self.fields:
            self.fields['form'].queryset = self._candidate_forms_queryset()

    def clean(self):
        cleaned_data = super().clean()
        teacher = cleaned_data.get('teacher')
        subject = cleaned_data.get('subject')
        term = cleaned_data.get('term')
        form_obj = cleaned_data.get('form')

        if teacher and subject and term and form_obj:
            self._validate_assignment(teacher, subject, term, form_obj)

        return cleaned_data


@admin.register(SubjectAssignmentToTeacher, site=admin_site)
class SubjectAssignmentAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = ('teacher', 'subject', 'form', 'term')
    list_filter = ('form', 'term', 'subject__department')
    search_fields = ('teacher__user__first_name', 'teacher__user__last_name', 'subject__code', 'subject__name')

    def get_form(self, request, obj=None, **kwargs):
        kwargs['form'] = SubjectAssignmentAdminChangeForm if obj else SubjectAssignmentAdminAddForm
        return super().get_form(request, obj, **kwargs)

    def get_fields(self, request, obj=None):
        if obj:
            return ('teacher', 'subject', 'form', 'term')
        return ('teacher', 'subject', 'term', 'forms_to_assign')

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        """
        Filters the 'subject' dropdown based on the teacher's department.
        """
        if db_field.name == "subject":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                assignment = self.get_object(request, obj_id)
                if assignment and assignment.teacher and assignment.teacher.department:
                    kwargs["queryset"] = Subject.objects.filter(department=assignment.teacher.department)
            else:
                teacher_id = request.POST.get('teacher') or request.GET.get('teacher')
                if teacher_id:
                    teacher = TeacherProfile.objects.filter(pk=teacher_id).first()
                    if teacher and teacher.department:
                        kwargs["queryset"] = Subject.objects.filter(department=teacher.department)

        if db_field.name == "form":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                assignment = self.get_object(request, obj_id)
                if assignment and assignment.subject:
                    kwargs["queryset"] = assignment.subject.forms.order_by('name')

        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def save_model(self, request, obj, form, change):
        if change:
            return super().save_model(request, obj, form, change)

        selected_forms = list(form.cleaned_data['forms_to_assign'])
        obj.form = selected_forms[0]
        super().save_model(request, obj, form, change)

        for form_obj in selected_forms[1:]:
            SubjectAssignmentToTeacher.objects.create(
                teacher=obj.teacher,
                subject=obj.subject,
                form=form_obj,
                term=obj.term,
            )

        request._assignment_bulk_count = len(selected_forms)

    def response_add(self, request, obj, post_url_continue=None):
        created_count = getattr(request, '_assignment_bulk_count', 1)
        if created_count > 1:
            self.message_user(
                request,
                f'Created {created_count} teacher assignments, one for each selected form.',
                level=messages.SUCCESS,
            )
        return super().response_add(request, obj, post_url_continue=post_url_continue)


@admin.register(FormAssignmentToTeacher, site=admin_site)
class FormAssignmentAdmin(ArchivedTermMixin, admin.ModelAdmin):
    """
    Admin for assigning Form Tutors (Class Advisors) to forms.
    
    A Form Tutor has read-only access to ALL grades in their form but write access only to subjects they teach.
    """
    list_display = ('teacher', 'form', 'term', 'is_active', 'assigned_date')
    list_filter = ('is_active', 'form__department', 'form', 'term')
    search_fields = ('teacher__user__first_name', 'teacher__user__last_name', 'form__name', 'form__code')
    readonly_fields = ('assigned_date', 'removed_date')
    date_hierarchy = 'assigned_date'

    fieldsets = (
        ('Assignment', {
            'fields': ('teacher', 'form', 'term')
        }),
        ('Status', {
            'fields': ('is_active', 'assigned_date', 'removed_date'),
            'classes': ('collapse',)
        }),
    )

    def get_queryset(self, request):
        """Show active assignments first, then inactive (historical)"""
        qs = super().get_queryset(request)
        return qs.order_by('-is_active', '-assigned_date')

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        """
        Smart filtering:
        - Form dropdown: only forms in teacher's department
        - Teacher dropdown: only teachers with that form's department
        """
        if db_field.name == "form":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                assignment = self.get_object(request, obj_id)
                if assignment and assignment.teacher and assignment.teacher.department:
                    kwargs["queryset"] = SchoolForm.objects.filter(department=assignment.teacher.department)
            else:
                teacher_id = request.POST.get('teacher') or request.GET.get('teacher')
                if teacher_id:
                    teacher = TeacherProfile.objects.filter(pk=teacher_id).first()
                    if teacher and teacher.department:
                        kwargs["queryset"] = SchoolForm.objects.filter(department=teacher.department)

        if db_field.name == "teacher":
            obj_id = request.resolver_match.kwargs.get('object_id')
            if obj_id:
                assignment = self.get_object(request, obj_id)
                if assignment and assignment.form and assignment.form.department:
                    kwargs["queryset"] = TeacherProfile.objects.filter(department=assignment.form.department)
            else:
                form_id = request.POST.get('form') or request.GET.get('form')
                if form_id:
                    form = SchoolForm.objects.filter(pk=form_id).first()
                    if form and form.department:
                        kwargs["queryset"] = TeacherProfile.objects.filter(department=form.department)

        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def save_model(self, request, obj, form, change):
        """When deactivating, set removed_date"""
        if change and not obj.is_active and not obj.removed_date:
            obj.removed_date = timezone.now()
        super().save_model(request, obj, form, change)
        
        if not change:
            self.message_user(
                request,
                f'{obj.teacher} assigned as form tutor for {obj.form} in {obj.term}.',
                level=messages.SUCCESS,
            )


@admin.register(GradeResult, site=admin_site)
class GradeResultAdmin(ArchivedTermMixin, admin.ModelAdmin):
    list_display = ('student', 'subject', 'term', 'assignment', 'enrollment', 'total_score', 'grade_letter')
    list_filter = ('term', 'assignment__form__department', 'assignment__form', 'subject')
    search_fields = ('student__user__first_name', 'student__user__last_name', 'student__admission_number')
    readonly_fields = (
        'student',
        'subject',
        'term',
        'assignment',
        'enrollment',
        'test_1',
        'group_work',
        'test_2',
        'project_work',
        'exam_score',
        'entry_status',
        'ca_weighted',
        'exam_weighted',
        'total_score',
        'grade_letter',
    )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

class SchoolFormInline(admin.TabularInline):
    model = SchoolForm
    extra = 1
    can_delete = False
    fields = ('name', 'code')

class SubjectInline(admin.TabularInline):
    model = Subject
    extra = 1
    can_delete = False
    fields = ('name', 'code', 'is_core', 'is_elective')

@admin.register(Department, site=admin_site)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ('get_name_display', 'get_total_forms', 'get_total_subjects', 'get_total_teachers')
    inlines = [SchoolFormInline, SubjectInline]
    
    fieldsets = (
        ('🏢 Department Info', {
            'fields': ('name',),
        }),
    )

    def get_total_forms(self, obj):
        return obj.forms.count()
    get_total_forms.short_description = 'Forms'

    def get_total_subjects(self, obj):
        return obj.subjects.count()
    get_total_subjects.short_description = 'Subjects'

    def get_total_teachers(self, obj):
        return obj.teachers.count()
    get_total_teachers.short_description = 'Teachers'

    def change_view(self, request, object_id, form_url='', extra_context=None):
        extra_context = extra_context or {}
        if object_id:
            from .models import Department
            dept = self.get_object(request, object_id)
            if dept:
                extra_context['overview_students'] = dept.students.count()
                extra_context['overview_teachers'] = dept.teachers.count()
                extra_context['overview_subjects'] = dept.subjects.count()
                extra_context['overview_forms'] = dept.forms.count()
                hod = getattr(dept, 'head_of_department', None)
                extra_context['overview_hod'] = hod.user.get_full_name() if hod and hod.user else "Not Assigned"
        return super().change_view(request, object_id, form_url, extra_context=extra_context)


@admin.register(GradeAuditLog, site=admin_site)
class GradeAuditLogAdmin(admin.ModelAdmin):
    """
    Read-only admin for Grade Audit Logs.
    
    CRITICAL: Do NOT allow add, change, or delete operations.
    Audit logs are immutable records for compliance and dispute resolution.
    """
    list_display = (
        'teacher_name_snapshot',
        'student_name_snapshot',
        'subject_name_snapshot',
        'form_name_snapshot',
        'field_name',
        'old_value',
        'new_value',
        'changed_at',
    )
    list_filter = ('teacher', 'term', 'form_snapshot', 'field_name', 'changed_at')
    search_fields = (
        'teacher__user__first_name',
        'teacher__user__last_name',
        'teacher_name_snapshot',
        'student_name_snapshot',
        'student_admission_number_snapshot',
        'subject_name_snapshot',
        'subject_code_snapshot',
        'form_name_snapshot',
        'form_code_snapshot',
    )
    readonly_fields = (
        'grade_result', 'assignment', 'term', 'teacher', 'form_snapshot',
        'student_name_snapshot', 'student_admission_number_snapshot',
        'subject_name_snapshot', 'subject_code_snapshot',
        'teacher_name_snapshot', 'teacher_employee_id_snapshot',
        'form_name_snapshot', 'form_code_snapshot',
        'term_name_snapshot', 'academic_year_snapshot',
        'field_name', 'old_value', 'new_value', 'ip_address',
        'user_agent', 'reason', 'changed_at',
    )
    
    def has_add_permission(self, request):
        """Admins cannot manually add audit logs."""
        return False
    
    def has_delete_permission(self, request, obj=None):
        """Admins cannot delete audit logs (immutable)."""
        return False
    
    def has_change_permission(self, request, obj=None):
        """Admins can only view, not edit audit logs."""
        return False


@admin.register(PromotionDecision, site=admin_site)
class PromotionDecisionAdmin(admin.ModelAdmin):
    list_display = ('student', 'from_form', 'to_academic_year', 'decision', 'to_form', 'is_applied')
    list_filter = ('decision', 'to_academic_year', 'is_applied', 'from_form')
    search_fields = (
        'student__user__first_name',
        'student__user__last_name',
        'student__admission_number',
        'remarks',
    )
    readonly_fields = ('created_at', 'updated_at', 'applied_at')
@admin.register(GradingCriteria, site=admin_site)
class GradingCriteriaAdmin(admin.ModelAdmin):
    list_display = ('name', 'is_active', 'ca_max', 'exam_max', 'ca_weightage', 'exam_weightage')
    list_filter = ('is_active',)
    search_fields = ('name',)
    
    def ca_max(self, obj):
        return obj.test_1_max + obj.test_2_max + obj.group_work_max + obj.project_work_max
    ca_max.short_description = "CA Total Max"
