"""
Teacher Portal Views
====================
Role-restricted views for teachers to manage assignments and enter grades.

Security layers:
1. @teacher_required: Verify role + attach audit context (IP, user_agent)
2. @active_term_required: Ensure active term exists
3. @term_not_locked: Prevent edits on frozen terms
4. Ownership verification: is_author_of_assignment() checks teacher ownership
5. Server-side recalculation: All grades recalculate BEFORE save
6. Audit logging: Create GradeAuditLog for every change (IP/device tracked)

No bulk operations; formset prefix='grades' prevents collision.
"""

import json
from collections import OrderedDict
from django.core.exceptions import ValidationError
from django.http import Http404, JsonResponse
from django.shortcuts import render, redirect, get_object_or_404
from django.contrib import messages
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.db.models import Q
from django.forms import formset_factory, modelformset_factory
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from .decorators import teacher_required, active_year_required, active_term_required, active_term_required_or_latest, term_not_locked
from .attendance import save_class_attendance_register
from .audit import create_grade_audit_log
from .class_teacher_context import (
    build_class_attendance_context,
    build_class_contacts_context,
    build_class_marks_context,
    build_class_overview,
    build_class_remarks_context,
    build_class_students_context,
    build_class_teacher_cards,
    build_class_teacher_overview,
)

from .forms import (
    ClassTeacherRemarkEntryForm,
    GradeEntryForm,
    TeacherProfileForm,
    TeacherPasswordChangeForm,
)
from .grade_context import ensure_assignment_grade_rows, get_assignment_students
from .models import (
    ClassTeacherRemark,
    FormAssignmentToTeacher,
    SubjectAssignmentToTeacher,
    GradeResult,
    GradeAuditLog,
    AcademicTerm,
)


def is_author_of_assignment(teacher_profile, assignment):
    """Verify that teacher is author of assignment."""
    return assignment.teacher == teacher_profile

def build_assignment_groups(assignments):
    grouped_assignments = OrderedDict()

    for assignment in assignments:
        grades = ensure_assignment_grade_rows(assignment)
        students = [grade.student for grade in grades]
        grade_rows = GradeResult.objects.filter(
            assignment=assignment,
            student__in=students,
        )
        grades_completed = grade_rows.filter(
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).count()
        grades_in_progress = grade_rows.filter(
            entry_status=GradeResult.EntryStatus.IN_PROGRESS
        ).count()
        student_count = len(students)

        group = grouped_assignments.setdefault(
            assignment.subject_id,
            {
                'subject': assignment.subject,
                'term': assignment.term,
                'assignments': [],
                'student_count': 0,
                'grades_completed': 0,
                'grades_in_progress': 0,
                'progress': 0,
            },
        )

        group['assignments'].append({
            'assignment': assignment,
            'form': assignment.form,
            'student_count': student_count,
            'grades_completed': grades_completed,
            'grades_in_progress': grades_in_progress,
            'progress': round((grades_completed / student_count * 100) if student_count > 0 else 0),
        })
        group['student_count'] += student_count
        group['grades_completed'] += grades_completed
        group['grades_in_progress'] += grades_in_progress

    for group in grouped_assignments.values():
        group['progress'] = round(
            (group['grades_completed'] / group['student_count'] * 100)
            if group['student_count'] > 0 else 0
        )

    return list(grouped_assignments.values())


@login_required
@teacher_required
@active_year_required
@active_term_required_or_latest
def teacher_dashboard(request):
    """
    Teacher Portal Dashboard
    
    Shows:
    - Current academic term
    - All active subject assignments
    - Quick stats: students assigned, grades entered
    - Links to grade entry, profile, password change
    
    Security:
    - @teacher_required enforces role
    - @active_year_required enforces active year
    - Filters assignments to request.teacher_profile only
    """
    teacher_profile = request.teacher_profile
    active_year = request.active_year
    active_term = request.active_term
    
    assignments = SubjectAssignmentToTeacher.objects.filter(
        teacher=teacher_profile,
        term=active_term
    ).select_related('subject', 'term', 'form')

    class_teacher_cards = build_class_teacher_cards(teacher_profile, active_year, active_term)
    
    context = {
        'active_year': active_year,
        'active_term': active_term,
        'class_teacher_cards': class_teacher_cards,
        'class_teacher_overview': build_class_teacher_overview(class_teacher_cards),
        'assignment_groups': build_assignment_groups(assignments),
        'term_locked': active_term.is_locked,
    }
    
    return render(request, 'portal/teacher/dashboard.html', context)


@login_required
@teacher_required
@active_year_required
@active_term_required_or_latest
def teacher_assignments(request):
    """Canonical teacher assignment list view."""
    teacher_profile = request.teacher_profile
    active_year = request.active_year
    active_term = request.active_term

    assignments = SubjectAssignmentToTeacher.objects.filter(
        teacher=teacher_profile,
        term=active_term
    ).select_related('subject', 'term', 'form')

    context = {
        'assignment_groups': build_assignment_groups(assignments),
        'active_year': active_year,
        'active_term': active_term,
        'term_locked': active_term.is_locked,
    }
    return render(request, 'portal/teacher/grades_list.html', context)


@login_required
@teacher_required
@active_term_required_or_latest
def class_overview(request, form_assignment_id):
    """Read-only overview for a teacher's assigned class in the active term."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        term=request.active_term,
        is_active=True,
    )

    context = {
        'active_term': request.active_term,
        'term_locked': request.active_term.is_locked,
        'class_overview': build_class_overview(form_assignment),
    }
    return render(request, 'portal/teacher/class_overview.html', context)


@login_required
@teacher_required
@active_term_required_or_latest
def class_students(request, form_assignment_id):
    """Read-only class register for a teacher's assigned class in the active term."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        term=request.active_term,
        is_active=True,
    )

    context = {
        'active_term': request.active_term,
        'term_locked': request.active_term.is_locked,
        'class_students': build_class_students_context(form_assignment),
    }
    return render(request, 'portal/teacher/class_students.html', context)


@login_required
@teacher_required
@active_term_required_or_latest
def class_contacts(request, form_assignment_id):
    """Read-only guardian contact view for a teacher's assigned class in the active term."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        term=request.active_term,
        is_active=True,
    )

    context = {
        'active_term': request.active_term,
        'term_locked': request.active_term.is_locked,
        'class_contacts': build_class_contacts_context(form_assignment),
    }
    return render(request, 'portal/teacher/class_contacts.html', context)


@login_required
@teacher_required
@active_term_required_or_latest
def class_marks(request, form_assignment_id):
    """Read-only marks coordination view for a teacher's assigned class in the active term."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        term=request.active_term,
        is_active=True,
    )

    context = {
        'active_term': request.active_term,
        'term_locked': request.active_term.is_locked,
        'class_marks': build_class_marks_context(form_assignment),
    }
    return render(request, 'portal/teacher/class_marks.html', context)


@login_required
@teacher_required
@require_http_methods(["GET", "POST"])
def class_attendance(request, form_assignment_id):
    """Class-teacher attendance register for the assigned class."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        is_active=True,
    )
    if not (form_assignment.term.is_active or form_assignment.term.is_locked):
        raise Http404('This class assignment is not available for attendance.')

    attendance_context = build_class_attendance_context(form_assignment)

    if request.method == 'POST':
        if form_assignment.term.is_locked:
            messages.error(request, f'Term {form_assignment.term.get_term_display()} is locked. Attendance is read-only.')
            return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)

        if not attendance_context['calendar_generated']:
            messages.error(request, 'Attendance calendar has not been generated for this term yet.')
            return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)

        editable_days = [
            day['calendar_day']
            for week in attendance_context['weeks']
            for day in week['days']
            if day['is_editable']
        ]
        enrollments = [row['enrollment'] for row in attendance_context['student_rows']]

        posted_values = {}
        for enrollment in enrollments:
            for calendar_day in editable_days:
                field_name = f'attendance-{enrollment.pk}-{calendar_day.pk}'
                posted_values[(enrollment.pk, calendar_day.pk)] = request.POST.get(field_name, '').strip()

        try:
            save_class_attendance_register(
                form_assignment=form_assignment,
                teacher_profile=request.teacher_profile,
                enrollments=enrollments,
                editable_days=editable_days,
                posted_values=posted_values,
                audit_context={
                    'ip_address': getattr(request, 'client_ip', None),
                    'user_agent': getattr(request, 'user_agent', None),
                }
            )
        except ValidationError as exc:
            messages.error(request, '; '.join(exc.messages))
            attendance_context = build_class_attendance_context(form_assignment)
        else:
            messages.success(request, f'Attendance register saved for {form_assignment.form.name}.')
            return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)

    context = {
        'active_term': form_assignment.term,
        'term_locked': form_assignment.term.is_locked,
        'class_attendance': attendance_context,
    }
    return render(request, 'portal/teacher/class_attendance.html', context)


@login_required
@teacher_required
@require_http_methods(["GET", "POST"])
def class_remarks(request, form_assignment_id):
    """Class-teacher remarks and conduct sheet for the active term."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user',
            'form__department',
            'term__year',
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        is_active=True,
    )
    if not (form_assignment.term.is_active or form_assignment.term.is_locked):
        raise Http404('This class assignment is not available for remarks.')

    remarks_context = build_class_remarks_context(form_assignment)
    RemarkFormSet = formset_factory(ClassTeacherRemarkEntryForm, extra=0)

    initial_data = [
        {
            'student_id': row['student'].pk,
            'enrollment_id': row['enrollment'].pk,
            'conduct_rating': row['conduct_rating'],
            'remark': row['remark_text'],
        }
        for row in remarks_context['remark_rows']
    ]

    if request.method == 'POST':
        if form_assignment.term.is_locked:
            messages.error(request, f'Term {form_assignment.term.term} is locked. Class remarks are read-only.')
            return redirect('teacher:class_remarks', form_assignment_id=form_assignment.pk)

        formset = RemarkFormSet(request.POST, prefix='remarks')
        allowed_rows = {row['enrollment'].pk: row for row in remarks_context['remark_rows']}

        if formset.is_valid():
            cleaned_forms = [form.cleaned_data for form in formset.forms if form.cleaned_data]
            resolved_rows = []

            for cleaned_data in cleaned_forms:
                row = allowed_rows.get(cleaned_data['enrollment_id'])
                if row is None or row['student'].pk != cleaned_data['student_id']:
                    messages.error(request, 'One or more submitted remark rows do not belong to this class.')
                    return redirect('teacher:class_remarks', form_assignment_id=form_assignment.pk)
                resolved_rows.append((cleaned_data, row))

            with transaction.atomic():
                for cleaned_data, row in resolved_rows:
                    conduct_rating = cleaned_data.get('conduct_rating', '')
                    remark_text = cleaned_data.get('remark', '')

                    if conduct_rating or remark_text:
                        ClassTeacherRemark.objects.update_or_create(
                            student=row['student'],
                            term=form_assignment.term,
                            defaults={
                                'enrollment': row['enrollment'],
                                'form_assignment': form_assignment,
                                'conduct_rating': conduct_rating,
                                'remark': remark_text,
                            },
                        )
                    else:
                        ClassTeacherRemark.objects.filter(
                            student=row['student'],
                            term=form_assignment.term,
                        ).delete()

            messages.success(request, f'Class teacher remarks saved for {form_assignment.form.name}.')
            return redirect('teacher:class_remarks', form_assignment_id=form_assignment.pk)

        messages.error(request, 'Please correct the errors below.')
    else:
        formset = RemarkFormSet(initial=initial_data, prefix='remarks')

    if form_assignment.term.is_locked:
        for form in formset.forms:
            form.fields['conduct_rating'].disabled = True
            form.fields['remark'].disabled = True

    context = {
        'active_term': form_assignment.term,
        'term_locked': form_assignment.term.is_locked,
        'class_remarks': remarks_context,
        'formset': formset,
        'remark_form_rows': [
            {
                'row': row,
                'form': form,
            }
            for row, form in zip(remarks_context['remark_rows'], formset.forms)
        ],
    }
    return render(request, 'portal/teacher/class_remarks.html', context)


@login_required
@teacher_required
@active_term_required
def assignment_detail(request, assignment_id):
    """
    Assignment Detail & Statistics
    
    Shows:
    - Subject: name, code
    - Form/class: name, students
    - Grade distribution: A1-F9 histogram
    - CA average, Exam average, Overall average
    - List of all students with their grades and progress %
    
    Security:
    - @teacher_required enforces role
    - Ownership check: is_author_of_assignment()
    - Read-only view (GET only)
    """
    teacher_profile = request.teacher_profile
    assignment = get_object_or_404(
        SubjectAssignmentToTeacher,
        pk=assignment_id,
        term=request.active_term
    )
    
    # Verify ownership
    if not is_author_of_assignment(teacher_profile, assignment):
        messages.error(request, 'You do not have permission to view this assignment.')
        return redirect('teacher:dashboard')
    
    grades = ensure_assignment_grade_rows(assignment)
    students = [grade.student for grade in grades]
    
    # Get all grades for this subject/term/forms
    grades = GradeResult.objects.filter(
        assignment=assignment,
        student__in=students,
    ).select_related('student__user').order_by(
        'student__user__last_name',
        'student__user__first_name',
        'student__admission_number',
    )
    
    # Build grade list with stats
    grade_list = []
    grade_distribution = {}
    ca_total = exam_total = overall_total = 0
    count = 0
    
    for grade in grades:
        grade_dict = {
            'student_name': f"{grade.student.user.first_name} {grade.student.user.last_name}",
            'status': grade.get_entry_status_display(),
            'status_code': grade.entry_status,
            'ca_score': grade.ca_subtotal if grade.has_any_scores else None,
            'ca_weighted': round(grade.ca_weighted, 2) if grade.ca_weighted is not None else None,
            'exam_score': grade.exam_score,
            'exam_weighted': round(grade.exam_weighted, 2) if grade.exam_weighted is not None else None,
            'total': grade.total_score,
            'grade': grade.grade_letter,
            'progress': grade.completion_percentage,
        }
        grade_list.append(grade_dict)
        
        # Update distribution
        if grade.is_complete:
            letter = grade.grade_letter
            grade_distribution[letter] = grade_distribution.get(letter, 0) + 1
        
        # Update totals
        if grade.is_complete:
            ca_total += grade.ca_subtotal
            exam_total += grade.exam_score
            overall_total += grade.total_score
            count += 1
    
    # Calculate averages
    ca_avg = round(ca_total / count, 2) if count > 0 else 0
    exam_avg = round(exam_total / count, 2) if count > 0 else 0
    overall_avg = round(overall_total / count, 2) if count > 0 else 0
    
    context = {
        'assignment': assignment,
        'grade_list': grade_list,
        'grade_distribution': json.dumps(grade_distribution),
        'ca_average': ca_avg,
        'exam_average': exam_avg,
        'overall_average': overall_avg,
        'total_students': len(students),
        'grades_entered': count,
        'term_locked': request.active_term.is_locked,
    }
    
    return render(request, 'portal/teacher/assignment_detail.html', context)


@login_required
@teacher_required
@active_term_required
@term_not_locked
@require_http_methods(["GET", "POST"])
def assignment_grade_entry(request, assignment_id):
    """
    Bulk Grade Entry (Formset)
    
    Spreadsheet-style form:
    - One row per student
    - Five CA fields + exam field per student
    - Auto-calculates totals client-side (preview only)
    - Server-side ALWAYS recalculates before save
    
    Security:
    - @teacher_required enforces role
    - @term_not_locked prevents edits on frozen terms
    - Ownership check: is_author_of_assignment()
    - Server-side recalculate_totals() called BEFORE save
    - Audit log created: GradeAuditLog records IP/device/change
    - Formset prefix='grades' prevents collision
    - @transaction.atomic() ensures all-or-nothing
    
    Flow:
    GET: Display form with current grades
    POST: Validate, recalculate, save, log, redirect with message
    """
    teacher_profile = request.teacher_profile
    assignment = get_object_or_404(
        SubjectAssignmentToTeacher,
        pk=assignment_id,
        term=request.active_term
    )
    
    # Verify ownership
    if not is_author_of_assignment(teacher_profile, assignment):
        messages.error(request, 'You do not have permission to edit this assignment.')
        return redirect('teacher:dashboard')
    
    grades = ensure_assignment_grade_rows(assignment)
    students = [grade.student for grade in grades]
    
    # Create formset
    GradeFormSet = modelformset_factory(
        GradeResult,
        form=GradeEntryForm,
        extra=0
    )
    
    if request.method == 'POST':
        formset = GradeFormSet(
            request.POST,
            queryset=GradeResult.objects.filter(pk__in=[g.pk for g in grades]),
            prefix='grades'
        )
        
        if formset.is_valid():
            with transaction.atomic():
                for form in formset.forms:
                    if form.changed_data:  # Only save changed forms
                        grade_result = form.save(commit=False)
                        
                        # Store audit changes
                        old_values = {}
                        for field in GradeResult.RAW_SCORE_FIELDS:
                            old_values[field] = form.initial.get(field)
                        
                        grade_result.assignment = assignment
                        if grade_result.enrollment_id is None:
                            original_grade = next((grade for grade in grades if grade.pk == grade_result.pk), None)
                            if original_grade and original_grade.enrollment_id:
                                grade_result.enrollment = original_grade.enrollment

                        # Save
                        grade_result.save()
                        
                        # Log each change
                        for field in form.changed_data:
                            if field in old_values:
                                create_grade_audit_log(
                                    grade_result=grade_result,
                                    assignment=assignment,
                                    term=request.active_term,
                                    teacher=teacher_profile,
                                    field_name=field,
                                    old_value=old_values.get(field),
                                    new_value=form.cleaned_data.get(field),
                                    ip_address=request.client_ip,
                                    user_agent=request.user_agent,
                                )
            
            messages.success(request, f'Grades saved successfully for {assignment.subject.name}.')
            return redirect('teacher:dashboard')
        else:
            messages.error(request, 'Please correct the errors below.')
    else:
        formset = GradeFormSet(
            queryset=GradeResult.objects.filter(pk__in=[g.pk for g in grades]),
            prefix='grades'
        )
    
    context = {
        'assignment': assignment,
        'formset': formset,
        'students': students,
        'grades': grades,
        'term_locked': request.active_term.is_locked,
    }
    
    return render(request, 'portal/teacher/grade_entry.html', context)


@login_required
@teacher_required
def teacher_profile(request):
    """
    View Teacher Profile
    
    Displays:
    - Email (read-only)
    - Name (read-only)
    - Employee number (read-only)
    - Department (read-only)
    - Links to change password
    
    Security:
    - @teacher_required enforces role
    - All fields read-only (display only)
    """
    teacher_profile = request.teacher_profile
    
    form = TeacherProfileForm(initial={
        'email': request.user.email,
        'first_name': request.user.first_name,
        'last_name': request.user.last_name,
        'employee_id': teacher_profile.employee_id or '',
        'department': teacher_profile.department.name if teacher_profile.department else '',
    })
    
    context = {
        'form': form,
        'teacher_profile': teacher_profile,
    }
    
    return render(request, 'portal/teacher/profile.html', context)


@login_required
@teacher_required
@require_http_methods(["GET", "POST"])
def change_password(request):
    """
    Change Password
    
    Security:
    - @teacher_required enforces role
    - Current password verification required
    - Passwords must match, min 8 chars
    - Session NOT invalidated (user stays logged in)
    
    Flow:
    GET: Display form
    POST: Validate current password, update, redirect with message
    """
    if request.method == 'POST':
        form = TeacherPasswordChangeForm(request.user, request.POST)
        
        if form.is_valid():
            user = form.save()
            update_session_auth_hash(request, user)

            messages.success(request, 'Password changed successfully.')
            return redirect('teacher:profile')
    else:
        form = TeacherPasswordChangeForm(request.user)
    
    context = {'form': form}
    return render(request, 'portal/teacher/change_password.html', context)


@login_required
@teacher_required
def audit_log_view(request):
    """
    View Teacher's Audit Log
    
    Shows all grade changes made by this teacher:
    - Date/time
    - Assignment
    - Field changed (test_1, exam_score, etc.)
    - Old value → New value
    - IP address, User agent
    - Reason (if provided)
    
    Security:
    - @teacher_required enforces role
    - Filtered to request.teacher_profile only
    - Read-only (no editing)
    - Sortable by date (most recent first)
    
    This helps teachers audit their own actions and dispute grade changes.
    """
    teacher_profile = request.teacher_profile
    
    # Query subject assignments to this teacher to capture admin overrides
    assigned_ids = SubjectAssignmentToTeacher.objects.filter(
        teacher=teacher_profile
    ).values_list('id', flat=True)
    
    audit_logs = GradeAuditLog.objects.filter(
        Q(teacher=teacher_profile) | Q(assignment_id__in=assigned_ids)
    ).select_related(
        'grade_result__student__user',
        'assignment__subject',
        'form_snapshot',
        'term'
    ).order_by('-changed_at')
    
    context = {
        'user_role': 'TEACHER',
        'audit_logs': audit_logs,
        'total_changes': audit_logs.count(),
    }
    
    return render(request, 'portal/teacher/audit_log.html', context)


@login_required
@teacher_required
def class_attendance_print(request, form_assignment_id):
    """Print-ready attendance register (PDF via browser print)."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user', 'form__department', 'term__year'
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        is_active=True,
    )
    
    attendance_context = build_class_attendance_context(form_assignment)
    
    context = {
        'class_attendance': attendance_context,
        'print_mode': True,
        'now': timezone.now(),
    }
    
    response = render(request, 'portal/teacher/class_attendance_print.html', context)
    response['X-Frame-Options'] = 'SAMEORIGIN'  # Allow print preview
    return response


@login_required
@teacher_required
@require_http_methods(["POST"])
def bulk_present_view(request, form_assignment_id):
    """Bulk mark selected students/days as PRESENT (field trips, corrections)."""
    form_assignment = get_object_or_404(
        FormAssignmentToTeacher.objects.select_related(
            'teacher__user', 'form__department', 'term__year'
        ),
        pk=form_assignment_id,
        teacher=request.teacher_profile,
        is_active=True,
    )
    
    if form_assignment.term.is_locked:
        messages.error(request, 'Cannot bulk edit locked term.')
        return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)
    
    student_ids = request.POST.getlist('student_ids[]')
    day_ids = request.POST.getlist('day_ids[]')
    
    if not student_ids or not day_ids:
        messages.error(request, 'Select students and days to mark present.')
        return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)
    
    from .attendance import bulk_mark_present
    try:
        result = bulk_mark_present(
            form_assignment=form_assignment,
            teacher_profile=request.teacher_profile,
            student_ids=[int(sid) for sid in student_ids],
            calendar_day_ids=[int(did) for did in day_ids],
        )
        messages.success(
            request,
            f'Bulk marked {result["marked_count"]} records as Present for {result["day_count"]} day{"s" if result["day_count"] != 1 else ""}.'
        )
    except ValidationError as exc:
        messages.error(request, f'Bulk present failed: {"; ".join(exc.messages)}')
    
    return redirect('teacher:class_attendance', form_assignment_id=form_assignment.pk)


@login_required
@teacher_required
@require_http_methods(["GET"])
def grade_statistics_api(request, assignment_id):
    """
    API Endpoint: Grade Statistics (JSON)
    
    Used by JavaScript for live chart updates.
    
    Returns:
    {
        "distribution": {"A1": 5, "B2": 10, "B3": 8, ...},
        "averages": {"ca": 45.3, "exam": 78.2, "overall": 61.75},
        "count": {"entered": 23, "total": 30}
    }
    
    Security:
    - @teacher_required enforces role
    - Ownership check: is_author_of_assignment()
    - GET only (read-only)
    """
    teacher_profile = request.teacher_profile
    assignment = get_object_or_404(
        SubjectAssignmentToTeacher,
        pk=assignment_id,
        term__is_active=True
    )
    
    # Verify ownership
    if not is_author_of_assignment(teacher_profile, assignment):
        return JsonResponse({'error': 'Unauthorized'}, status=403)
    
    # Get grades
    ensure_assignment_grade_rows(assignment)
    students = get_assignment_students(assignment)
    grades = GradeResult.objects.filter(
        assignment=assignment,
        student__in=students,
    )
    
    # Calculate stats
    distribution = {}
    ca_total = exam_total = overall_total = 0
    entered_count = 0
    
    for grade in grades:
        if grade.is_complete:
            letter = grade.grade_letter
            distribution[letter] = distribution.get(letter, 0) + 1
            
            ca_total += grade.ca_subtotal
            exam_total += grade.exam_score
            overall_total += grade.total_score
            entered_count += 1
    
    return JsonResponse({
        'distribution': distribution,
        'averages': {
            'ca': round(ca_total / entered_count, 2) if entered_count else 0,
            'exam': round(exam_total / entered_count, 2) if entered_count else 0,
            'overall': round(overall_total / entered_count, 2) if entered_count else 0,
        },
        'count': {
            'entered': entered_count,
            'total': len(students),
        }
    })
