from urllib.parse import urlencode

from django.contrib import messages
from django.core.exceptions import ValidationError
from django.db.models import Avg, Count, Q
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse

from .forms import PromotionDecisionFormSet
from .grade_context import department_grade_filter, form_grade_filter
from .integrity import build_integrity_report
from .models import (
    AcademicYear,
    AcademicTerm,
    ClassAttendanceSession,
    Department,
    GradeResult,
    PromotionDecision,
    SchoolForm,
    StudentAttendanceRecord,
    StudentEnrollment,
    StudentProfile,
    Subject,
    SubjectAssignmentToTeacher,
)
from .promotion import (
    apply_promotion_decisions,
    build_promotion_candidates,
    default_destination_academic_year,
    default_source_academic_year,
    save_promotion_decisions,
)


def _term_options():
    return AcademicTerm.objects.select_related('year').order_by('-is_active', '-id')


def _selected_term(request):
    term_choices = _term_options()
    selected_term = None
    term_id = request.GET.get('term')

    if term_id:
        selected_term = term_choices.filter(pk=term_id).first()

    if not selected_term:
        selected_term = term_choices.filter(is_active=True).first() or term_choices.first()

    return selected_term, term_choices


def _term_suffix(selected_term):
    if not selected_term:
        return ''
    return f'?{urlencode({"term": selected_term.pk})}'


def _with_term(url, selected_term):
    return f'{url}{_term_suffix(selected_term)}'


def _grades_for_term(selected_term, **filters):
    if not selected_term:
        return GradeResult.objects.none()
    return GradeResult.objects.filter(term=selected_term, **filters)


def _grades_for_form(selected_term, form, **filters):
    if not selected_term:
        return GradeResult.objects.none()
    return GradeResult.objects.filter(term=selected_term).filter(form_grade_filter(form), **filters)


def _grades_for_department(selected_term, department, **filters):
    if not selected_term:
        return GradeResult.objects.none()
    return GradeResult.objects.filter(term=selected_term).filter(department_grade_filter(department), **filters)


def _grade_summary(queryset):
    return queryset.aggregate(
        total_rows=Count('id'),
        completed_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
        in_progress_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
        empty_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.EMPTY)),
        average_score=Avg('total_score', filter=Q(total_score__isnull=False)),
    )


def _active_students_for_form(form):
    return StudentProfile.objects.filter(form=form, is_active=True, is_alumnus=False)


def _active_students_for_department(department):
    return StudentProfile.objects.filter(
        form__department=department,
        is_active=True,
        is_alumnus=False,
    ).distinct()


def _subject_ids_for_form_term(form, selected_term):
    assignment_qs = SubjectAssignmentToTeacher.objects.filter(form=form)
    grade_qs = GradeResult.objects.filter(form_grade_filter(form))

    if selected_term:
        assignment_qs = assignment_qs.filter(term=selected_term)
        grade_qs = grade_qs.filter(term=selected_term)

    return set(assignment_qs.values_list('subject_id', flat=True)) | set(
        grade_qs.values_list('subject_id', flat=True)
    )


def _subjects_for_form_term(form, selected_term):
    subject_ids = _subject_ids_for_form_term(form, selected_term)
    if not subject_ids:
        return Subject.objects.none()
    return Subject.objects.filter(pk__in=subject_ids).select_related('department').order_by('name')


def _subject_integrity_warnings(subject, form, department):
    warnings = []

    if subject.department_id != department.pk:
        current_department = subject.department.get_name_display() if subject.department else 'No department'
        warnings.append(
            f'This subject currently belongs to {current_department}, not {department.get_name_display()}.'
        )

    if not subject.forms.filter(pk=form.pk).exists():
        warnings.append('This subject is no longer linked to this form in the current curriculum setup.')

    return warnings


def _build_context(admin_site, request, *, title, subtitle, breadcrumbs, selected_term, term_choices, context_items=None):
    context = admin_site.each_context(request)
    context.update(
        {
            'title': title,
            'explorer_title': title,
            'explorer_subtitle': subtitle,
            'breadcrumbs': breadcrumbs,
            'selected_term': selected_term,
            'term_choices': term_choices,
            'context_items': context_items or [],
        }
    )
    return context


def _selected_department_and_form(request):
    department = None
    form = None
    department_id = request.GET.get('department')
    form_id = request.GET.get('form')

    if department_id:
        department = Department.objects.filter(pk=department_id).first()

    if form_id:
        form = SchoolForm.objects.select_related('department').filter(pk=form_id).first()
        if form and not department:
            department = form.department

    if form and department and form.department_id != department.pk:
        form = None

    return department, form


def grades_dashboard(request, admin_site):
    selected_term, term_choices = _selected_term(request)
    departments = Department.objects.order_by('name')
    department_cards = []

    for department in departments:
        department_subject_ids = set()
        for form in department.forms.all():
            department_subject_ids.update(_subject_ids_for_form_term(form, selected_term))

        grade_qs = _grades_for_department(selected_term, department)
        summary = _grade_summary(grade_qs)
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0

        department_cards.append(
            {
                'name': department.get_name_display(),
                'forms_count': department.forms.count(),
                'subjects_count': len(department_subject_ids),
                'students_count': _active_students_for_department(department).count(),
                'total_rows': total_rows,
                'completed_rows': completed_rows,
                'in_progress_rows': summary['in_progress_rows'] or 0,
                'empty_rows': summary['empty_rows'] or 0,
                'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
                'url': _with_term(
                    reverse('portal_admin:grades_department', args=[department.pk]),
                    selected_term,
                ),
            }
        )

    overall_qs = _grades_for_term(selected_term)
    overall_summary = _grade_summary(overall_qs)

    context = _build_context(
        admin_site,
        request,
        title='Departmental Grades',
        subtitle='Start with an academic department, then drill down by form, subject, and student.',
        breadcrumbs=[
            {'label': 'View Grades', 'url': reverse('portal_admin:grades_dashboard')},
            {'label': 'Departmental Grades'},
        ],
        selected_term=selected_term,
        term_choices=term_choices,
    )
    context.update(
        {
            'department_cards': department_cards,
            'overview': {
                'department_count': departments.count(),
                'form_count': SchoolForm.objects.count(),
                'student_count': StudentProfile.objects.filter(is_active=True, is_alumnus=False).count(),
                'completed_rows': overall_summary['completed_rows'] or 0,
            },
        }
    )
    return render(request, 'admin/grades_dashboard.html', context)


def grades_department(request, admin_site, department_id):
    selected_term, term_choices = _selected_term(request)
    department = get_object_or_404(Department, pk=department_id)
    forms = SchoolForm.objects.filter(department=department).order_by('name')
    form_cards = []

    for form in forms:
        form_subject_ids = _subject_ids_for_form_term(form, selected_term)
        grade_qs = _grades_for_form(selected_term, form)
        summary = _grade_summary(grade_qs)
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0

        form_cards.append(
            {
                'name': form.name,
                'code': form.code,
                'students_count': _active_students_for_form(form).count(),
                'subjects_count': len(form_subject_ids),
                'total_rows': total_rows,
                'completed_rows': completed_rows,
                'in_progress_rows': summary['in_progress_rows'] or 0,
                'empty_rows': summary['empty_rows'] or 0,
                'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
                'url': _with_term(
                    reverse('portal_admin:grades_form', args=[department.pk, form.pk]),
                    selected_term,
                ),
            }
        )

    department_qs = _grades_for_department(selected_term, department)
    department_summary = _grade_summary(department_qs)
    department_subject_ids = set()
    for form in forms:
        department_subject_ids.update(_subject_ids_for_form_term(form, selected_term))

    context = _build_context(
        admin_site,
        request,
        title='Form Grades',
        subtitle=f'{department.get_name_display()} department grade coverage by form.',
        breadcrumbs=[
            {'label': 'View Grades', 'url': reverse('portal_admin:grades_dashboard')},
            {'label': 'Departmental Grades', 'url': _with_term(reverse('portal_admin:grades_dashboard'), selected_term)},
            {'label': 'Form Grades'},
        ],
        selected_term=selected_term,
        term_choices=term_choices,
        context_items=[f'Department: {department.get_name_display()}'],
    )
    context.update(
        {
            'department': department,
            'form_cards': form_cards,
            'overview': {
                'form_count': forms.count(),
                'student_count': _active_students_for_department(department).count(),
                'subject_count': len(department_subject_ids),
                'completed_rows': department_summary['completed_rows'] or 0,
            },
        }
    )
    return render(request, 'admin/grades_department.html', context)


def grades_form(request, admin_site, department_id, form_id):
    selected_term, term_choices = _selected_term(request)
    department = get_object_or_404(Department, pk=department_id)
    form = get_object_or_404(SchoolForm.objects.select_related('department'), pk=form_id, department=department)
    subjects = _subjects_for_form_term(form, selected_term)
    subject_cards = []

    for subject in subjects:
        grade_qs = _grades_for_form(selected_term, form, subject=subject)
        summary = _grade_summary(grade_qs)
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0
        integrity_warnings = _subject_integrity_warnings(subject, form, department)

        subject_cards.append(
            {
                'name': subject.name,
                'code': subject.code,
                'student_rows': total_rows,
                'completed_rows': completed_rows,
                'in_progress_rows': summary['in_progress_rows'] or 0,
                'empty_rows': summary['empty_rows'] or 0,
                'average_score': summary['average_score'],
                'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
                'integrity_warnings': integrity_warnings,
                'url': _with_term(
                    reverse('portal_admin:grades_subject', args=[department.pk, form.pk, subject.pk]),
                    selected_term,
                ),
            }
        )

    form_qs = _grades_for_form(selected_term, form)
    form_summary = _grade_summary(form_qs)

    context = _build_context(
        admin_site,
        request,
        title='Subject Grades',
        subtitle=f'{form.name} grade overview by subject.',
        breadcrumbs=[
            {'label': 'View Grades', 'url': reverse('portal_admin:grades_dashboard')},
            {'label': 'Departmental Grades', 'url': _with_term(reverse('portal_admin:grades_dashboard'), selected_term)},
            {'label': 'Form Grades', 'url': _with_term(reverse('portal_admin:grades_department', args=[department.pk]), selected_term)},
            {'label': 'Subject Grades'},
        ],
        selected_term=selected_term,
        term_choices=term_choices,
        context_items=[f'Department: {department.get_name_display()}', f'Form: {form.name}'],
    )
    context.update(
        {
            'department': department,
            'form': form,
            'subject_cards': subject_cards,
            'overview': {
                'subject_count': subjects.count(),
                'student_count': _active_students_for_form(form).count(),
                'completed_rows': form_summary['completed_rows'] or 0,
                'average_score': form_summary['average_score'],
            },
        }
    )
    return render(request, 'admin/grades_form.html', context)


def grades_subject(request, admin_site, department_id, form_id, subject_id):
    selected_term, term_choices = _selected_term(request)
    department = get_object_or_404(Department, pk=department_id)
    form = get_object_or_404(SchoolForm.objects.select_related('department'), pk=form_id, department=department)
    available_subject_ids = _subject_ids_for_form_term(form, selected_term)
    if subject_id not in available_subject_ids:
        raise Http404('No grade data or assignment exists for this subject in the selected form/term.')
    subject = get_object_or_404(Subject.objects.select_related('department'), pk=subject_id)

    grade_rows = list(
        _grades_for_term(
            selected_term,
            subject=subject,
        )
        .filter(form_grade_filter(form))
        .select_related('student__user')
        .order_by('student__user__last_name', 'student__user__first_name', 'student__admission_number')
    )

    summary = _grade_summary(
        _grades_for_form(selected_term, form, subject=subject)
    )

    raw_filters = {
        'subject__id__exact': subject.pk,
        'assignment__form__id__exact': form.pk,
    }
    if selected_term:
        raw_filters['term__id__exact'] = selected_term.pk
    raw_grade_results_url = f"{reverse('portal_admin:portal_graderesult_changelist')}?{urlencode(raw_filters)}"

    context = _build_context(
        admin_site,
        request,
        title='Student Grades',
        subtitle=f'{subject.name} student gradebook for {form.name}.',
        breadcrumbs=[
            {'label': 'View Grades', 'url': reverse('portal_admin:grades_dashboard')},
            {'label': 'Departmental Grades', 'url': _with_term(reverse('portal_admin:grades_dashboard'), selected_term)},
            {'label': 'Form Grades', 'url': _with_term(reverse('portal_admin:grades_department', args=[department.pk]), selected_term)},
            {'label': 'Subject Grades', 'url': _with_term(reverse('portal_admin:grades_form', args=[department.pk, form.pk]), selected_term)},
            {'label': 'Student Grades'},
        ],
        selected_term=selected_term,
        term_choices=term_choices,
        context_items=[
            f'Department: {department.get_name_display()}',
            f'Form: {form.name}',
            f'Subject: {subject.name}',
        ],
    )
    context.update(
        {
            'department': department,
            'form': form,
            'subject': subject,
            'integrity_warnings': _subject_integrity_warnings(subject, form, department),
            'grade_rows': grade_rows,
            'overview': {
                'student_count': summary['total_rows'] or 0,
                'completed_rows': summary['completed_rows'] or 0,
                'in_progress_rows': summary['in_progress_rows'] or 0,
                'average_score': summary['average_score'],
            },
            'raw_grade_results_url': raw_grade_results_url,
        }
    )
    return render(request, 'admin/grades_subject.html', context)


def grades_integrity(request, admin_site):
    selected_term, term_choices = _selected_term(request)
    department, form = _selected_department_and_form(request)
    report = build_integrity_report(term=selected_term, department=department, form=form, limit=250)

    context_items = []
    if department:
        context_items.append(f'Department: {department.get_name_display()}')
    if form:
        context_items.append(f'Form: {form.name}')

    context = _build_context(
        admin_site,
        request,
        title='Grades Integrity',
        subtitle='Detect mismatched assignments, stale curriculum links, and grade rows that no longer align with the current academic structure.',
        breadcrumbs=[
            {'label': 'View Grades', 'url': reverse('portal_admin:grades_dashboard')},
            {'label': 'Integrity Report'},
        ],
        selected_term=selected_term,
        term_choices=term_choices,
        context_items=context_items,
    )
    context.update(
        {
            'report': report,
            'departments': Department.objects.order_by('name'),
            'forms': SchoolForm.objects.filter(department=department).order_by('name') if department else SchoolForm.objects.order_by('name'),
            'filter_department': department,
            'filter_form': form,
        }
    )
    return render(request, 'admin/grades_integrity.html', context)


# ============================================================================
# ACADEMIC YEAR VIEWS
# ============================================================================


def _year_grade_summary(year):
    """Aggregate grade stats for an entire academic year."""
    qs = GradeResult.objects.filter(term__year=year)
    return qs.aggregate(
        total_rows=Count('id'),
        completed_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
        in_progress_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
        average_score=Avg('total_score', filter=Q(total_score__isnull=False)),
    )


def _term_grade_summary(term):
    """Aggregate grade stats for a single term."""
    qs = GradeResult.objects.filter(term=term)
    return qs.aggregate(
        total_rows=Count('id'),
        completed_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.COMPLETE)),
        in_progress_rows=Count('id', filter=Q(entry_status=GradeResult.EntryStatus.IN_PROGRESS)),
        average_score=Avg('total_score', filter=Q(total_score__isnull=False)),
    )


def _grade_distribution(term):
    """Returns a dict of grade_letter -> count for completed grades in a term."""
    dist = {}
    grades = (
        GradeResult.objects.filter(
            term=term,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        .values('grade_letter')
        .annotate(count=Count('id'))
        .order_by('grade_letter')
    )
    for row in grades:
        if row['grade_letter']:
            dist[row['grade_letter']] = row['count']
    return dist


def _attendance_rate(term):
    """Overall attendance rate for a term as a percentage (0-100), or None."""
    total = StudentAttendanceRecord.objects.filter(
        session__term=term
    ).count()
    if not total:
        return None
    attended = StudentAttendanceRecord.objects.filter(
        session__term=term,
        attendance_status__in=['PRESENT', 'LATE'],
    ).count()
    return round((attended / total) * 100)


def _enrollment_summary(year):
    """
    Returns a list of dicts: department -> forms -> student count.
    """
    departments = Department.objects.order_by('name')
    result = []
    for dept in departments:
        forms_data = []
        for form in dept.forms.order_by('name'):
            count = StudentEnrollment.objects.filter(
                academic_year=year,
                form=form,
            ).count()
            forms_data.append({'form': form, 'count': count})
        dept_total = sum(f['count'] for f in forms_data)
        result.append({
            'department': dept,
            'forms': forms_data,
            'total': dept_total,
        })
    return result


def academic_year_list(request, admin_site):
    """Lists all academic years with summary stats and links to detail pages."""
    import json

    years = AcademicYear.objects.prefetch_related('terms').order_by('-year')
    year_cards = []

    for year in years:
        terms = list(year.terms.order_by('term'))
        summary = _year_grade_summary(year)
        total_enrolled = StudentEnrollment.objects.filter(academic_year=year).count()
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0

        year_cards.append({
            'year': year,
            'terms_count': len(terms),
            'active_terms': sum(1 for t in terms if t.is_active),
            'locked_terms': sum(1 for t in terms if t.is_locked),
            'total_enrolled': total_enrolled,
            'total_rows': total_rows,
            'completed_rows': completed_rows,
            'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
            'average_score': summary['average_score'],
            'url': reverse('portal_admin:academic_year_detail', args=[year.pk]),
        })

    context = admin_site.each_context(request)
    context.update({
        'title': 'Academic Years',
        'subtitle': 'View all academic years, their terms, enrollment, and grade statistics.',
        'year_cards': year_cards,
        'total_years': years.count(),
        'active_year': AcademicYear.objects.filter(is_active=True).first(),
    })
    return render(request, 'admin/academic_year_list.html', context)


def academic_year_detail(request, admin_site, year_id):
    """Dedicated page for a single academic year: terms, enrollment, grades, attendance."""
    import json

    year = get_object_or_404(AcademicYear, pk=year_id)
    terms = list(year.terms.order_by('term'))
    is_archived = year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED

    # ── Terms panel ─────────────────────────────────────────────────────────
    terms_data = []
    for term in terms:
        summary = _term_grade_summary(term)
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0
        dist = _grade_distribution(term)
        att_rate = _attendance_rate(term)

        terms_data.append({
            'term': term,
            'summary': summary,
            'total_rows': total_rows,
            'completed_rows': completed_rows,
            'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
            'average_score': summary['average_score'],
            'grade_distribution': json.dumps(dist),
            'grade_distribution_labels': json.dumps(list(dist.keys())),
            'grade_distribution_values': json.dumps(list(dist.values())),
            'attendance_rate': att_rate,
        })

    # ── Enrollment panel ─────────────────────────────────────────────────────
    enrollment_by_dept = _enrollment_summary(year)
    total_enrolled = sum(d['total'] for d in enrollment_by_dept)

    # ── Overall grade distribution for the whole year ─────────────────────
    all_grades_qs = (
        GradeResult.objects.filter(
            term__year=year,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        .values('grade_letter')
        .annotate(count=Count('id'))
        .order_by('grade_letter')
    )
    year_dist = {row['grade_letter']: row['count'] for row in all_grades_qs if row['grade_letter']}
    year_summary = _year_grade_summary(year)

    context = admin_site.each_context(request)
    context.update({
        'title': f'Academic Year {year.year}',
        'subtitle': 'Full academic year record: terms, enrollment, grades, and attendance.',
        'year': year,
        'is_archived': is_archived,
        'terms_data': terms_data,
        'enrollment_by_dept': enrollment_by_dept,
        'total_enrolled': total_enrolled,
        'year_summary': year_summary,
        'year_dist_labels': json.dumps(list(year_dist.keys())),
        'year_dist_values': json.dumps(list(year_dist.values())),
        'year_list_url': reverse('portal_admin:academic_year_list'),
        'breadcrumbs': [
            {'label': 'Academic Years', 'url': reverse('portal_admin:academic_year_list')},
            {'label': str(year.year)},
        ],
    })
    return render(request, 'admin/academic_year_detail.html', context)


def academic_year_terms(request, admin_site, year_id):
    """
    Filtered view showing only terms for a specific academic year.
    Entry point for managing terms in context.
    """
    import json
    year = get_object_or_404(AcademicYear, pk=year_id)
    terms = year.terms.order_by('term')
    
    terms_data = []
    for term in terms:
        summary = _term_grade_summary(term)
        total_rows = summary['total_rows'] or 0
        completed_rows = summary['completed_rows'] or 0
        
        terms_data.append({
            'term': term,
            'completed_rows': completed_rows,
            'total_rows': total_rows,
            'completion_rate': round((completed_rows / total_rows) * 100) if total_rows else 0,
            'average_score': summary['average_score'],
            'attendance_rate': _attendance_rate(term),
        })

    context = admin_site.each_context(request)
    context.update({
        'title': f'Manage Terms: {year.year}',
        'subtitle': f'Managing terms and sessions for the {year.year} academic year.',
        'year': year,
        'terms_data': terms_data,
        'breadcrumbs': [
            {'label': 'Academic Years', 'url': reverse('portal_admin:academic_year_list')},
            {'label': year.year, 'url': reverse('portal_admin:academic_year_detail', args=[year.pk])},
            {'label': 'Terms'},
        ],
        # Add URL for "Add Term" with pre-selected year
        'add_term_url': f"{reverse('portal_admin:academics_academicterm_add')}?year={year.pk}",
    })
    return render(request, 'admin/academic_year_terms.html', context)


def _promotion_years():
    source_year = default_source_academic_year()
    destination_year = default_destination_academic_year()
    return source_year, destination_year


def promotions_dashboard(request, admin_site):
    source_year, destination_year = _promotion_years()
    form_cards = []

    if source_year and destination_year:
        forms = (
            SchoolForm.objects.filter(student_enrollments__academic_year=source_year, student_enrollments__is_current=True)
            .select_related('department', 'next_form')
            .distinct()
            .order_by('name')
        )

        for form in forms:
            decisions = PromotionDecision.objects.filter(
                from_enrollment__academic_year=source_year,
                from_form=form,
                to_academic_year=destination_year,
            )
            candidate_count = StudentEnrollment.objects.filter(
                academic_year=source_year,
                form=form,
                is_current=True,
            ).count()
            draft_count = decisions.count()
            applied_count = decisions.filter(is_applied=True).count()
            if applied_count and applied_count == candidate_count and candidate_count:
                status_label = 'Applied'
            elif draft_count:
                status_label = 'Draft Saved'
            else:
                status_label = 'Not Started'

            form_cards.append(
                {
                    'form': form,
                    'candidate_count': candidate_count,
                    'draft_count': draft_count,
                    'applied_count': applied_count,
                    'status_label': status_label,
                    'url': reverse('portal_admin:promotions_form', args=[form.pk]),
                }
            )

    context = admin_site.each_context(request)
    context.update(
        {
            'title': 'Promotions',
            'subtitle': 'Review and apply annual promotion decisions one form at a time.',
            'source_year': source_year,
            'destination_year': destination_year,
            'form_cards': form_cards,
            'breadcrumbs': [
                {'label': 'Promotions'},
            ],
        }
    )
    return render(request, 'admin/promotions_dashboard.html', context)


def promotions_form(request, admin_site, form_id):
    source_year, destination_year = _promotion_years()
    form = get_object_or_404(SchoolForm.objects.select_related('department', 'next_form'), pk=form_id)

    try:
        candidates = build_promotion_candidates(source_year, form, destination_year)
    except ValidationError as exc:
        messages.error(request, '; '.join(exc.messages))
        return redirect('portal_admin:promotions_dashboard')

    form_choices = SchoolForm.objects.select_related('department').order_by('name')

    if request.method == 'POST':
        post_data = request.POST.copy()
        action = request.POST.get('action')

        if action == 'bulk_promote' and form.next_form_id:
            for index, row in enumerate(candidates):
                if row['is_applied'] or row['already_enrolled']:
                    continue
                post_data[f'promotion-{index}-decision'] = PromotionDecision.Decision.PROMOTE
                post_data[f'promotion-{index}-to_form'] = str(form.next_form_id)
            messages.info(request, f'Prefilled {form.name} with Promote -> {form.next_form.name}. Review and save when ready.')

        formset = PromotionDecisionFormSet(post_data, form_kwargs={'form_choices': form_choices}, prefix='promotion')
        if formset.is_valid():
            rows = [
                {
                    'enrollment_id': form_data['enrollment_id'],
                    'decision': form_data['decision'],
                    'to_form_id': form_data['to_form'].pk if form_data.get('to_form') else None,
                    'remarks': form_data.get('remarks', ''),
                }
                for form_data in formset.cleaned_data
            ]

            try:
                save_promotion_decisions(
                    form=form,
                    source_year=source_year,
                    destination_year=destination_year,
                    rows=rows,
                    decided_by=request.user,
                )
                messages.success(request, f'Promotion draft saved for {form.name}.')

                if action == 'bulk_promote':
                    candidate_rows = list(zip(candidates, formset.forms))
                    context = admin_site.each_context(request)
                    context.update(
                        {
                            'title': f'Promotions: {form.name}',
                            'subtitle': f'Review promotion decisions for {form.name} from {source_year.year} into {destination_year.year}.',
                            'form_obj': form,
                            'source_year': source_year,
                            'destination_year': destination_year,
                            'candidate_rows': candidate_rows,
                            'formset': formset,
                            'breadcrumbs': [
                                {'label': 'Promotions', 'url': reverse('portal_admin:promotions_dashboard')},
                                {'label': form.name},
                            ],
                        }
                    )
                    return render(request, 'admin/promotions_form.html', context)

                if action == 'apply':
                    summary = apply_promotion_decisions(
                        form=form,
                        source_year=source_year,
                        destination_year=destination_year,
                        decided_by=request.user,
                    )
                    summary_parts = []
                    for decision_key, label in PromotionDecision.Decision.choices:
                        count = summary.get(decision_key, 0)
                        if count:
                            summary_parts.append(f'{label}: {count}')
                    messages.success(
                        request,
                        f'Promotion applied for {form.name}. ' + (', '.join(summary_parts) if summary_parts else 'No new changes were needed.'),
                    )
                    return redirect('portal_admin:promotions_dashboard')

                return redirect('portal_admin:promotions_form', form.pk)
            except ValidationError as exc:
                messages.error(request, '; '.join(exc.messages))
    else:
        initial = [
            {
                'enrollment_id': row['enrollment'].pk,
                'decision': row['decision'],
                'to_form': row['to_form'].pk if row['to_form'] else None,
                'remarks': row['remarks'],
            }
            for row in candidates
        ]
        formset = PromotionDecisionFormSet(initial=initial, form_kwargs={'form_choices': form_choices}, prefix='promotion')

    candidate_rows = list(zip(candidates, formset.forms))
    context = admin_site.each_context(request)
    context.update(
        {
            'title': f'Promotions: {form.name}',
            'subtitle': f'Review promotion decisions for {form.name} from {source_year.year} into {destination_year.year}.',
            'form_obj': form,
            'source_year': source_year,
            'destination_year': destination_year,
            'candidate_rows': candidate_rows,
            'formset': formset,
            'breadcrumbs': [
                {'label': 'Promotions', 'url': reverse('portal_admin:promotions_dashboard')},
                {'label': form.name},
            ],
        }
    )
    return render(request, 'admin/promotions_form.html', context)
