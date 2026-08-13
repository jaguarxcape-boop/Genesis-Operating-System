
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, GradeResult, GradeAuditLog, Subject, Timetable, ClassTeacherRemark
from staff.models import StaffProfile, FormAssignment, SubjectAssignment
from students.models import StudentEnrollment, StudentProfile, DisciplinaryIncident, PromotionDecision
from attendance.models import StudentAttendanceRecord
from accounts.models import SecurityAuditLog
from django.db import models
from django.db.models import Q, Count
from django.db.models.functions import TruncMonth
from portal.tenant_context import get_current_school_id

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from django.utils import timezone
from django.shortcuts import get_object_or_404
from academics.models import GradingCriteria, AcademicTerm


class AdminReportCardTemplatesView(APIView):
    """Admin API: list available report card templates (tenant-scoped).

    Current implementation is placeholder/template-only until a persistent
    template registry is introduced.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = get_current_school_id()

        # Placeholder set; should be replaced by DB-backed template registry.
        # Shape is aligned with PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.jsx.
        templates = [
            {
                "id": "standard-classic",
                "name": "Standard Classic",
                "description": "Traditional Ghana Basic School report card.",
                "badge": "Most Used",
                "category": "Classic",
                "curriculum": "National",
                "orientation": "Portrait",
                "paperSize": "A4",
                "pages": 2,
                "suitableFor": ["Basic School", "Public School"],
                "features": [
                    "Student Picture",
                    "QR Code",
                    "Remarks",
                    "Signatures",
                    "Attendance",
                ],
                "colors": ["#1d4ed8", "#0f766e", "#dbeafe"],
                "rating": 4.9,
                "popularity": "Most Used",
                "tags": ["National", "Public School", "Classic"],
                "section": "official",
                "accent": "blue",
            },
            {
                "id": "student-modern",
                "name": "Student Portal Modern",
                "description": "The exact layout dynamically rendered on the student portal.",
                "badge": "New",
                "category": "Modern",
                "curriculum": "National",
                "orientation": "Portrait",
                "paperSize": "A4",
                "pages": 1,
                "suitableFor": ["Basic School", "Public School", "Private School"],
                "features": [
                    "Class Score",
                    "Exams Score",
                    "Total Score",
                    "Grading Scale",
                    "Finance Summary",
                ],
                "colors": ["#0d9488", "#1e293b", "#f8fafc"],
                "rating": 5.0,
                "popularity": "Trending",
                "tags": ["Modern", "Student Portal", "Premium"],
                "section": "official",
                "accent": "teal",
            },
        ]

        return Response(
            {
                "school_id": school_id,
                "generated_at": timezone.now().isoformat(),
                "templates": templates,
            }
        )


class AdminReportCardTemplatePreviewView(APIView):
    """Admin API: return a preview payload for a selected template.

    Payload is currently a layout-capabilities schema + optional compiled
    data placeholders.

    Query params:
      - template_id (required)
      - student_id (optional)
      - term_id (optional)
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = get_current_school_id()
        template_id = request.query_params.get("template_id")
        student_id = request.query_params.get("student_id")
        term_id = request.query_params.get("term_id")

        if not template_id:
            return Response({"detail": "template_id is required"}, status=400)

        # Find template from the same placeholder registry.
        from portal.api.admin_views import (
            AdminReportCardTemplatesView,
        )  # self import safe in runtime

        # Reuse static registry by calling the view method's template list indirectly.
        # Since we can't call the view easily without a request, we duplicate the minimal lookup.
        # (In a follow-up we should extract a shared registry module.)
        #
        # For now: minimal capabilities based on known template ids.
        capability_map = {
            "standard-classic": [
                "student_picture",
                "qr_code",
                "remarks",
                "signatures",
                "attendance",
            ],
            "student-modern": [
                "student_picture",
                "remarks",
                "attendance",
                "finance",
                "grade_scale",
                "position",
            ],
            "ges-modern": [
                "student_picture",
                "remarks",
                "position",
                "grade_scale",
                "promotion_status",
            ],
            "basic-compact": ["remarks", "attendance", "grade_scale", "watermark"],
            "basic-detailed": [
                "student_picture",
                "remarks",
                "signatures",
                "attendance",
                "position",
                "promotion_status",
            ],
            "international-school": [
                "student_picture",
                "qr_code",
                "remarks",
                "school_logo",
                "watermark",
            ],
            "cambridge-curriculum": [
                "remarks",
                "signatures",
                "attendance",
                "position",
                "grade_scale",
            ],
            "montessori": ["student_picture", "remarks", "attendance", "school_logo"],
            "continuous-assessment": [
                "attendance",
                "position",
                "grade_scale",
                "promotion_status",
                "watermark",
            ],
            "blank-template": ["school_logo", "watermark", "remarks"],
        }

        capabilities = capability_map.get(template_id, [])

        preview = {
            "template_id": template_id,
            "school_id": school_id,
            "term_id": int(term_id) if str(term_id).isdigit() else None,
            "student_id": int(student_id) if str(student_id).isdigit() else None,
            "capabilities": capabilities,
            "schema": {
                "placeholders": {
                    "student_name": "{student.name}",
                    "admission_number": "{student.admission_number}",
                    "term_label": "{term.label}",
                    "year": "{term.year}",
                    "overall_rank": "{ranking.overall_rank}",
                    "total_average": "{ranking.total_average}",
                }
            },
            "generated_at": timezone.now().isoformat(),
        }

        # OPTIONAL: if student_id + term_id are provided, include compiled report-card data.
        # This is intentionally lightweight now; can be expanded once designer consumes it.
        if student_id and term_id:
            try:
                from academics.engine import ResultAggregator

                compiled = ResultAggregator.get_report_card_data(
                    student_id=int(student_id), term_id=int(term_id)
                )
                preview["compiled_sample"] = compiled
            except Exception:
                preview["compiled_sample"] = None

        return Response(preview)


class AdminSetReportCardTemplateView(APIView):
    """Admin API: Persists the chosen template id to the school record.
    Body: { "template_id": "student-modern" }
    """
    permission_classes = [IsAuthenticated]

    VALID_TEMPLATES = {'standard-classic', 'student-modern'}

    def patch(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Forbidden.'}, status=403)
            
        template_id = request.data.get('template_id')
        if template_id not in self.VALID_TEMPLATES:
            return Response({'detail': f'Unknown template_id: {template_id}'}, status=400)
            
        school_id = get_current_school_id()
        from accounts.models import School
        School.objects.filter(pk=school_id).update(report_card_template=template_id)
        
        return Response({'success': True, 'template_id': template_id})


class AdminGradingCriteriaView(APIView):
    """
    Administrative API for managing grading schemes.
    Allows creating, listing, and activating criteria.
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        criteria = GradingCriteria.objects.all()
        data = [
            {
                'id': c.id,
                'name': c.name,
                'test_1_max': float(c.test_1_max),
                'test_2_max': float(c.test_2_max),
                'group_work_max': float(c.group_work_max),
                'project_work_max': float(c.project_work_max),
                'exam_max': float(c.exam_max),
                'ca_weightage': float(c.ca_weightage),
                'exam_weightage': float(c.exam_weightage),
                'is_active': c.is_active,
                'created_at': c.created_at
            }
            for c in criteria
        ]
        return Response({'criteria': data})

    def post(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        data = request.data
        try:
            criteria = GradingCriteria.objects.create(
                name=data.get('name'),
                test_1_max=data.get('test_1_max', 15.0),
                test_2_max=data.get('test_2_max', 15.0),
                group_work_max=data.get('group_work_max', 15.0),
                project_work_max=data.get('project_work_max', 15.0),
                exam_max=data.get('exam_max', 100.0),
                ca_weightage=data.get('ca_weightage', 50.0),
                exam_weightage=data.get('exam_weightage', 50.0),
                is_active=data.get('is_active', False)
            )
            return Response({'success': True, 'id': criteria.id})
        except Exception as e:
            return Response({'detail': str(e)}, status=400)

    def patch(self, request):
        """Used to activate or link criteria."""
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        criteria_id = request.data.get('criteria_id')
        action = request.data.get('action') # 'activate' or 'link_term'
        
        if action == 'activate':
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            criteria.is_active = True
            criteria.save() # Trigger single-active logic
            return Response({'success': True})
        
        if action == 'link_term':
            term_id = request.data.get('term_id')
            term = get_object_or_404(AcademicTerm, pk=term_id)
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id) if criteria_id else None
            term.grading_criteria = criteria
            term.save()
            return Response({'success': True})
            
        return Response({'detail': 'Invalid action'}, status=400)


class AdminGradingMonitorView(APIView):
    """
    GET /api/teacher/vp-grading-monitor/
    Returns teacher-level grading sheet progress for the active academic term.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role = getattr(request.user, 'role', None)
        has_access = (
            role == 'ADMIN' or 
            request.user.has_perm('academics.manage_grades') or
            request.user.has_perm('academics.manage_curriculum')
        )
        if not has_access:
            return Response({'detail': 'You do not have permission to access this resource.'}, status=403)
        school_id = get_current_school_id()
        if not school_id:
            return Response({'detail': 'No school context.'}, status=400)
        active_year = AcademicYear.objects.filter(
            school_id=school_id,
            is_active=True,
        ).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(
            school_id=school_id,
            is_active=True,
            year=active_year,
        ).order_by('-updated_at', '-pk').first() if active_year else None

        if not active_term:
            return Response({'detail': 'No active term set.'}, status=400)

        assignments = SubjectAssignment.objects.filter(
            school_id=school_id,
            term=active_term,
        ).select_related(
            'teacher__user',
            'teacher__department',
            'subject',
            'form',
            'form__department',
        ).order_by(
            'teacher__user__last_name',
            'teacher__user__first_name',
            'form__name',
            'subject__name',
        )

        teacher_map = {}
        department_map = {}
        forms = set()
        summary = {
            'total': 0,
            'complete': 0,
            'in_progress': 0,
            'empty': 0,
            'completion_pct': 0.0,
        }

        for assignment in assignments:
            teacher = assignment.teacher
            user = teacher.user if teacher else None
            department_name = (
                teacher.department.name
                if teacher and teacher.department
                else assignment.form.department.name
                if assignment.form and assignment.form.department
                else 'Unassigned'
            )
            teacher_key = teacher.pk if teacher else f'unassigned-{assignment.pk}'
            teacher_row = teacher_map.setdefault(
                teacher_key,
                {
                    'id': teacher.pk if teacher else None,
                    'uuid': str(teacher.uuid) if teacher else f'unassigned-{assignment.pk}',
                    'name': user.get_full_name() if user else 'Unassigned Teacher',
                    'employee_id': teacher.employee_id if teacher else '-',
                    'department': department_name,
                    'forms': set(),
                    'subjects': set(),
                    'total': 0,
                    'complete': 0,
                    'in_progress': 0,
                    'empty': 0,
                    'last_submitted_at': None,
                    'status': 'NOT_STARTED',
                },
            )

            form_name = assignment.form.name if assignment.form else 'Unassigned Form'
            subject_name = assignment.subject.name if assignment.subject else 'Unassigned Subject'
            teacher_row['forms'].add(form_name)
            teacher_row['subjects'].add(subject_name)
            forms.add(form_name)

            enrollments = StudentEnrollment.objects.filter(
                school_id=school_id,
                form=assignment.form,
                academic_year=active_year,
                is_current=True,
            ).values_list('student_id', flat=True)
            student_ids = list(enrollments)

            grade_qs = GradeResult.objects.filter(
                school_id=school_id,
                term=active_term,
                subject=assignment.subject,
                student_id__in=student_ids,
            ).filter(
                Q(assignment=assignment) | Q(assignment__isnull=True)
            )

            expected_count = len(student_ids)
            complete_count = grade_qs.filter(entry_status=GradeResult.EntryStatus.COMPLETE).count()
            started_qs = grade_qs.exclude(entry_status=GradeResult.EntryStatus.EMPTY)
            has_started = started_qs.exists()

            if expected_count > 0 and complete_count >= expected_count:
                status_field = 'complete'
            elif has_started:
                status_field = 'in_progress'
            else:
                status_field = 'empty'

            last_submitted_at = GradeAuditLog.objects.filter(
                school_id=school_id,
                assignment=assignment,
                term=active_term,
            ).aggregate(last=models.Max('changed_at'))['last']

            teacher_row['total'] += 1
            teacher_row[status_field] += 1
            if last_submitted_at and (
                teacher_row['last_submitted_at'] is None
                or last_submitted_at > teacher_row['last_submitted_at']
            ):
                teacher_row['last_submitted_at'] = last_submitted_at

            summary['total'] += 1
            summary[status_field] += 1

            dept_row = department_map.setdefault(
                department_name,
                {
                    'name': department_name,
                    'complete': 0,
                    'in_progress': 0,
                    'empty': 0,
                    'total': 0,
                    'completion_pct': 0.0,
                },
            )
            dept_row['total'] += 1
            dept_row[status_field] += 1

        for row in teacher_map.values():
            if row['complete'] == row['total'] and row['total'] > 0:
                row['status'] = 'COMPLETE'
            elif row['in_progress'] > 0 or row['complete'] > 0:
                row['status'] = 'IN_PROGRESS'
            else:
                row['status'] = 'NOT_STARTED'

            row['forms'] = sorted(row['forms'])
            row['subjects'] = sorted(row['subjects'])
            row['last_submitted_at'] = (
                row['last_submitted_at'].isoformat()
                if row['last_submitted_at']
                else None
            )

        for row in department_map.values():
            row['completion_pct'] = round((row['complete'] / row['total'] * 100), 1) if row['total'] else 0.0

        summary['completion_pct'] = round((summary['complete'] / summary['total'] * 100), 1) if summary['total'] else 0.0

        return Response({
            'active_year': active_year.year if active_year else 'N/A',
            'active_term': active_term.get_term_display(),
            'summary': summary,
            'teachers': list(teacher_map.values()),
            'departments': sorted(department_map.values(), key=lambda row: row['name']),
            'forms': sorted(forms),
            'generated_at': timezone.now().isoformat(),
        })




class AdminAssignmentDeficitMonitorView(APIView):
    """
    GET /api/teacher/vp-assignment-deficits/
    Returns subject-class teacher assignment coverage for the active academic term.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role = getattr(request.user, 'role', None)
        has_access = (
            role == 'ADMIN' or 
            request.user.has_perm('staff.manage_staff_assignments') or
            request.user.has_perm('academics.manage_curriculum') or
            request.user.has_perm('academics.manage_grades')
        )
        if not has_access:
            return Response({'detail': 'You do not have permission to access this resource.'}, status=403)
        school_id = get_current_school_id()
        if not school_id:
            return Response({'detail': 'No school context.'}, status=400)
        active_year = AcademicYear.objects.filter(
            school_id=school_id,
            is_active=True,
        ).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(
            school_id=school_id,
            is_active=True,
            year=active_year,
        ).order_by('-updated_at', '-pk').first() if active_year else None

        if not active_term:
            return Response({'detail': 'No active term set.'}, status=400)

        department_id = request.query_params.get('department_id')
        form_id = request.query_params.get('form_id')

        # Get ALL active forms in the school to check coverage of all subject-form combinations.
        # This ensures we capture deficits for:
        # 1. Forms with ZERO assignments (completely unassigned classes like Early Grade)
        # 2. Forms with incomplete assignments (some subjects assigned, others missing)
        # Note: TenantAwareManager automatically filters out soft-deleted forms (is_deleted=False)
        assignment_form_ids = list(
            SchoolForm.objects.filter(
                school_id=school_id,
            ).values_list('id', flat=True)
        )

        # Apply filters at the form-id level
        filter_form_ids = assignment_form_ids
        if department_id and department_id != 'ALL':
            filter_form_ids = [
                fid for fid in filter_form_ids
                if str(SchoolForm.objects.filter(id=fid, school_id=school_id).values_list('department_id', flat=True).first() or '') == str(department_id)
            ]

        if form_id and form_id != 'ALL':
            filter_form_ids = [int(form_id)] if str(form_id).isdigit() else []

        # Student counts are still based on current enrollments
        enrollment_counts = {
            row['form_id']: row['student_count']
            for row in StudentEnrollment.objects.filter(
                school_id=school_id,
                academic_year=active_year,
                is_current=True,
                form__isnull=False,
                form_id__in=filter_form_ids,
            ).values('form_id').annotate(student_count=models.Count('id'))
        }

        all_active_forms = list(SchoolForm.objects.filter(
            school_id=school_id,
            id__in=filter_form_ids,
        ).select_related('department').order_by('department__name', 'name'))

        forms_qs = SchoolForm.objects.filter(
            school_id=school_id,
            id__in=filter_form_ids,
        ).select_related('department').prefetch_related('subjects').order_by('department__name', 'name')

        assignments = {
            (assignment.form_id, assignment.subject_id): assignment
            for assignment in SubjectAssignment.objects.filter(
                school_id=school_id,
                term=active_term,
                form_id__in=filter_form_ids,
            ).select_related('teacher__user', 'teacher__department', 'subject', 'form')
        }

        eligible_teacher_counts = {}
        for row in StaffProfile.objects.filter(
            school_id=school_id,
            is_active=True,
            status='ACTIVE',
        ).values('department_id').annotate(count=models.Count('id')):
            eligible_teacher_counts[row['department_id']] = row['count']

        rows = []
        department_map = {}
        affected_form_ids = set()
        summary = {
            'expected': 0,
            'assigned': 0,
            'deficit': 0,
            'missing': 0,
            'inactive_teacher': 0,
            'coverage_pct': 0.0,
            'affected_students': 0,
        }

        for form in forms_qs:
            subjects = sorted(form.subjects.all(), key=lambda subject: subject.name)
            student_count = enrollment_counts.get(form.id, 0)
            department_name = form.department.name if form.department else 'Unassigned'

            dept_row = department_map.setdefault(
                department_name,
                {
                    'name': department_name,
                    'expected': 0,
                    'assigned': 0,
                    'deficit': 0,
                    'coverage_pct': 0.0,
                },
            )

            for subject in subjects:
                assignment = assignments.get((form.id, subject.id))
                teacher = assignment.teacher if assignment else None
                teacher_active = bool(
                    teacher
                    and teacher.is_active
                    and teacher.status == StaffProfile.EmploymentStatus.ACTIVE
                )

                if assignment is None:
                    row_status = 'MISSING_ASSIGNMENT'
                    summary['missing'] += 1
                elif not teacher_active:
                    row_status = 'INACTIVE_TEACHER'
                    summary['inactive_teacher'] += 1
                else:
                    row_status = 'COVERED'

                is_deficit = row_status != 'COVERED'
                if is_deficit:
                    affected_form_ids.add(form.id)

                summary['expected'] += 1
                dept_row['expected'] += 1
                if is_deficit:
                    summary['deficit'] += 1
                    dept_row['deficit'] += 1
                else:
                    summary['assigned'] += 1
                    dept_row['assigned'] += 1

                rows.append({
                    'id': f'{form.id}-{subject.id}',
                    'department_id': form.department_id,
                    'department': department_name,
                    'form_id': form.id,
                    'form': form.name,
                    'form_code': form.code,
                    'subject_id': subject.id,
                    'subject': subject.name,
                    'subject_code': subject.code,
                    'student_count': student_count,
                    'status': row_status,
                    'teacher': {
                        'id': teacher.id,
                        'uuid': str(teacher.uuid),
                        'name': teacher.user.get_full_name() if teacher.user else 'Unknown Teacher',
                        'employee_id': teacher.employee_id,
                        'status': teacher.status,
                    } if teacher else None,
                    'assignment_id': assignment.id if assignment else None,
                    'eligible_teacher_count': eligible_teacher_counts.get(form.department_id, 0),
                })

        for row in department_map.values():
            row['coverage_pct'] = round((row['assigned'] / row['expected'] * 100), 1) if row['expected'] else 0.0

        summary['coverage_pct'] = round((summary['assigned'] / summary['expected'] * 100), 1) if summary['expected'] else 0.0
        summary['affected_students'] = sum(enrollment_counts.get(form_id, 0) for form_id in affected_form_ids)

        department_options = {}
        for form in all_active_forms:
            if form.department_id and form.department_id not in department_options:
                department_options[form.department_id] = {
                    'id': form.department_id,
                    'name': form.department.name,
                }

        form_options = [
            {
                'id': form.id,
                'name': form.name,
                'code': form.code,
                'department_id': form.department_id,
                'department': form.department.name if form.department else 'Unassigned',
            }
            for form in all_active_forms
        ]

        # --- Form Tutor (Class Teacher) Assignments ---
        form_assignments = {
            assignment.form_id: assignment
            for assignment in FormAssignment.objects.filter(
                school_id=school_id,
                term=active_term,
                is_active=True,
                form_id__in=filter_form_ids,
            ).select_related('teacher__user', 'teacher__department', 'form')
        }

        form_tutor_summary = {
            'expected': 0,
            'assigned': 0,
            'deficit': 0,
            'missing': 0,
            'inactive_teacher': 0,
            'coverage_pct': 0.0,
            'affected_students': 0,
        }
        
        form_tutor_rows = []
        affected_tutor_form_ids = set()

        for form in all_active_forms:
            student_count = enrollment_counts.get(form.id, 0)
            department_name = form.department.name if form.department else 'Unassigned'
            
            assignment = form_assignments.get(form.id)
            teacher = assignment.teacher if assignment else None
            teacher_active = bool(
                teacher
                and teacher.is_active
                and teacher.status == StaffProfile.EmploymentStatus.ACTIVE
            )
            
            if assignment is None:
                row_status = 'MISSING_ASSIGNMENT'
                form_tutor_summary['missing'] += 1
            elif not teacher_active:
                row_status = 'INACTIVE_TEACHER'
                form_tutor_summary['inactive_teacher'] += 1
            else:
                row_status = 'COVERED'
                
            is_deficit = row_status != 'COVERED'
            if is_deficit:
                affected_tutor_form_ids.add(form.id)
                form_tutor_summary['deficit'] += 1
            else:
                form_tutor_summary['assigned'] += 1
                
            form_tutor_summary['expected'] += 1
            
            form_tutor_rows.append({
                'id': f'tutor-{form.id}',
                'department_id': form.department_id,
                'department': department_name,
                'form_id': form.id,
                'form': form.name,
                'form_code': form.code,
                'student_count': student_count,
                'status': row_status,
                'teacher': {
                    'id': teacher.id,
                    'uuid': str(teacher.uuid),
                    'name': teacher.user.get_full_name() if teacher.user else 'Unknown Teacher',
                    'employee_id': teacher.employee_id,
                    'status': teacher.status,
                } if teacher else None,
                'assignment_id': assignment.id if assignment else None,
            })
            
        form_tutor_summary['coverage_pct'] = round((form_tutor_summary['assigned'] / form_tutor_summary['expected'] * 100), 1) if form_tutor_summary['expected'] else 0.0
        form_tutor_summary['affected_students'] = sum(enrollment_counts.get(form_id, 0) for form_id in affected_tutor_form_ids)

        return Response({
            'active_year': active_year.year if active_year else 'N/A',
            'active_term': active_term.get_term_display() if active_term else 'N/A',
            'summary': summary,
            'deficits': rows,
            'form_tutor_summary': form_tutor_summary,
            'form_tutor_deficits': form_tutor_rows,
            'departments': sorted(department_map.values(), key=lambda row: row['name']),
            'forms': sorted({row['form'] for row in rows}),
            'filter_options': {
                'departments': sorted(department_options.values(), key=lambda row: row['name']),
                'forms': form_options,
            },
            'generated_at': timezone.now().isoformat(),
        })

class AdminOversightDashboardView(APIView):
    """
    GET /api/staff/vp-dashboard/
    Restored oversight endpoint returning rich payload for the SaaS redesign.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = getattr(user, 'role', None)
        
        has_access = (
            role == 'ADMIN' or 
            user.has_perm('academics.manage_curriculum') or 
            user.has_perm('accounts.manage_users_roles')
        )
        if not has_access:
            return Response({'detail': 'You do not have permission to access the Oversight Dashboard.'}, status=403)
            
        school_id = get_current_school_id()
        if not school_id:
            return Response({'detail': 'No school context.'}, status=400)
            
        active_year = AcademicYear.objects.filter(school_id=school_id, is_active=True).order_by('-updated_at').first()
        active_term = AcademicTerm.objects.filter(school_id=school_id, is_active=True, year=active_year).order_by('-updated_at').first() if active_year else None

        # Institution Summary
        students_count = StudentProfile.objects.filter(school_id=school_id).count()
        teachers_count = StaffProfile.objects.filter(school_id=school_id, is_active=True).count()
        departments_count = Department.objects.filter(school_id=school_id).count()
        forms_count = SchoolForm.objects.filter(school_id=school_id).count()
        
        # Dynamic Metrics
        pending_approvals = DisciplinaryIncident.objects.filter(school_id=school_id, status='PENDING').count()
        
        # Admissions in the last 12 months
        one_year_ago = timezone.now() - timezone.timedelta(days=365)
        admissions = StudentProfile.objects.filter(school_id=school_id, created_at__gte=one_year_ago).count()

        # Grading Health
        grading_complete = 0
        grading_total = 0
        deficit_count = 0
        
        if active_term:
            assignments = SubjectAssignment.objects.filter(school_id=school_id, term=active_term)
            for assignment in assignments:
                enrollments_count = StudentEnrollment.objects.filter(
                    school_id=school_id, form=assignment.form, academic_year=active_year, is_current=True
                ).count()
                grading_total += enrollments_count
                
                complete_count = GradeResult.objects.filter(
                    school_id=school_id, term=active_term, subject=assignment.subject, entry_status='COMPLETE',
                    student__enrollments__form=assignment.form, student__enrollments__is_current=True, student__enrollments__academic_year=active_year
                ).count()
                grading_complete += complete_count

            all_forms = SchoolForm.objects.filter(school_id=school_id)
            for form in all_forms:
                required_subjects = Subject.objects.filter(school_id=school_id, department=form.department) if form.department else []
                for subject in required_subjects:
                    has_assignment = SubjectAssignment.objects.filter(school_id=school_id, term=active_term, form=form, subject=subject).exists()
                    if not has_assignment:
                        deficit_count += 1
                        
        # Form Tutor (Class Teacher) Deficits
        form_tutor_deficit_count = 0
        if active_term:
            all_forms = SchoolForm.objects.filter(school_id=school_id)
            for form in all_forms:
                has_tutor = FormAssignment.objects.filter(school_id=school_id, term=active_term, form=form, is_active=True).exists()
                if not has_tutor:
                    form_tutor_deficit_count += 1

        grading_completion_pct = (grading_complete / grading_total * 100) if grading_total > 0 else 0

        # Dynamic Attendance
        attendance_pct = 0
        if active_term:
            total_att = StudentAttendanceRecord.objects.filter(session__term=active_term, session__school_id=school_id).count()
            if total_att > 0:
                present_att = StudentAttendanceRecord.objects.filter(
                    session__term=active_term, 
                    session__school_id=school_id, 
                    status__in=['PRESENT', 'LATE']
                ).count()
                attendance_pct = (present_att / total_att) * 100

        # Dynamic Health Metrics
        active_students_count = StudentProfile.objects.filter(school_id=school_id, is_active=True).count()
        enrollment_health = (active_students_count / students_count * 100) if students_count > 0 else 0
        
        last_year = timezone.now() - timezone.timedelta(days=730)
        admissions_last_year = StudentProfile.objects.filter(school_id=school_id, created_at__gte=last_year, created_at__lt=one_year_ago).count()
        admissions_progress = min(100, (admissions / admissions_last_year * 100)) if admissions_last_year > 0 else (100 if admissions > 0 else 0)
        
        # Dynamic Analytics
        import calendar
        six_months_ago = timezone.now() - timezone.timedelta(days=180)
        
        enrollment_qs = StudentProfile.objects.filter(school_id=school_id, created_at__gte=six_months_ago) \
            .annotate(month=TruncMonth('created_at')) \
            .values('month') \
            .annotate(value=Count('id')) \
            .order_by('month')
            
        enrollment_trend = []
        for e in enrollment_qs:
            if e['month']:
                month_name = calendar.month_abbr[e['month'].month]
                enrollment_trend.append({'month': month_name, 'value': e['value']})
                
        # Fill missing months if empty
        if not enrollment_trend:
            enrollment_trend = [{'month': calendar.month_abbr[(timezone.now().month - i - 1) % 12 + 1], 'value': 0} for i in range(5, -1, -1)]
        
        analytics = {
            'enrollment_trend': enrollment_trend,
            'admissions_by_month': enrollment_trend, # Same base metric mapped for now
            'students_by_department': [],
            'staff_distribution': [],
            'grade_completion': [
                {'name': 'Complete', 'value': int(grading_completion_pct)},
                {'name': 'Incomplete', 'value': 100 - int(grading_completion_pct)}
            ]
        }

        # Populate students by department based on real departments
        departments = Department.objects.filter(school_id=school_id)
        for dept in departments:
            count = StudentProfile.objects.filter(school_id=school_id, department=dept).count()
            analytics['students_by_department'].append({'name': dept.name, 'value': count})
            staff_count = StaffProfile.objects.filter(school_id=school_id, department=dept).count()
            analytics['staff_distribution'].append({'name': dept.name, 'value': staff_count})
            
        # Dynamic Recent Activity
        recent_activity = []
        try:
            from django.utils.timesince import timesince
            logs = SecurityAuditLog.objects.filter(school_id=school_id).order_by('-created_at')[:5]
            for log in logs:
                recent_activity.append({
                    'id': log.id,
                    'type': log.get_event_type_display() if hasattr(log, 'get_event_type_display') else log.event_type,
                    'desc': f"User performed {log.event_type}",
                    'time': f"{timesince(log.created_at)} ago",
                    'status': 'success' if log.outcome == 'SUCCESS' else 'danger'
                })
        except Exception:
            pass # Graceful fallback if audit log lacks school_id or structure differs
            
        if not recent_activity:
            recent_activity = [
                {'id': 1, 'type': 'System Initialized', 'desc': 'Genesis OS setup completed', 'time': 'Recently', 'status': 'success'}
            ]
        
        upcoming_tasks = []
        if deficit_count > 0:
            upcoming_tasks.append({'id': 'deficits', 'title': f'{deficit_count} Unassigned Subjects', 'type': 'Assignment Deficits', 'badge': 'High'})
        if form_tutor_deficit_count > 0:
            upcoming_tasks.append({'id': 'tutor_deficits', 'title': f'{form_tutor_deficit_count} Unassigned Classes', 'type': 'Class Tutors', 'badge': 'High'})
        if grading_total > 0 and grading_completion_pct < 100:
            upcoming_tasks.append({'id': 'grades', 'title': f'Incomplete Grading ({round(100 - grading_completion_pct)}%)', 'type': 'Grading', 'badge': 'Medium'})
            
        # --- Operational Governance Checks ---
        all_forms = SchoolForm.objects.filter(school_id=school_id)

        # 1. Classes Without Class Teacher
        classes_without_teacher = []
        for form in all_forms:
            has_tutor = FormAssignment.objects.filter(
                school_id=school_id, term=active_term, form=form, is_active=True
            ).exists() if active_term else FormAssignment.objects.filter(
                school_id=school_id, form=form, is_active=True
            ).exists()
            if not has_tutor:
                classes_without_teacher.append({'id': form.id, 'name': form.name})

        # 2. Subjects Without Assigned Teacher
        subjects_without_teacher = []
        for form in all_forms:
            req_subjects = Subject.objects.filter(school_id=school_id, department=form.department) if form.department else Subject.objects.filter(school_id=school_id)
            for subject in req_subjects:
                has_assignment = SubjectAssignment.objects.filter(
                    school_id=school_id, term=active_term, form=form, subject=subject
                ).exists() if active_term else SubjectAssignment.objects.filter(
                    school_id=school_id, form=form, subject=subject
                ).exists()
                if not has_assignment:
                    subjects_without_teacher.append({
                        'class_name': form.name,
                        'subject_name': subject.name
                    })

        # 3. Students Without Class Placement
        students_without_class = []
        unplaced_students = StudentProfile.objects.filter(school_id=school_id, is_active=True, form__isnull=True)
        for student in unplaced_students:
            s_name = f"{student.user.first_name} {student.user.last_name}".strip() if student.user else f"Student #{student.id}"
            students_without_class.append({
                'id': student.id,
                'name': s_name if s_name else f"Student #{student.id}"
            })

        # 4. Teachers Without Department
        teachers_without_department = []
        unassigned_dept_teachers = StaffProfile.objects.filter(
            school_id=school_id, is_active=True, staff_category='TEACHING', department__isnull=True
        )
        for teacher in unassigned_dept_teachers:
            t_name = f"{teacher.user.first_name} {teacher.user.last_name}".strip() if teacher.user else f"Teacher #{teacher.id}"
            teachers_without_department.append({
                'id': teacher.id,
                'name': t_name if t_name else f"Teacher #{teacher.id}"
            })

        # 5. Teachers Without Teaching Assignment
        teachers_without_assignment = []
        all_teachers = StaffProfile.objects.filter(school_id=school_id, is_active=True, staff_category='TEACHING')
        for teacher in all_teachers:
            has_teach_assignment = SubjectAssignment.objects.filter(
                school_id=school_id, teacher=teacher, term=active_term
            ).exists() if active_term else SubjectAssignment.objects.filter(
                school_id=school_id, teacher=teacher
            ).exists()
            if not has_teach_assignment:
                t_name = f"{teacher.user.first_name} {teacher.user.last_name}".strip() if teacher.user else f"Teacher #{teacher.id}"
                teachers_without_assignment.append({
                    'id': teacher.id,
                    'name': t_name if t_name else f"Teacher #{teacher.id}"
                })

        # 6. Classes Without Timetable
        classes_without_timetable = []
        for form in all_forms:
            has_tt = Timetable.objects.filter(
                school_id=school_id, term=active_term, form=form
            ).exists() if active_term else Timetable.objects.filter(
                school_id=school_id, form=form
            ).exists()
            if not has_tt:
                classes_without_timetable.append({
                    'id': form.id,
                    'name': form.name
                })

        # 7. Subjects Without Grading Structure
        subjects_without_grading = []
        has_grading_config = GradingCriteria.objects.filter(school_id=school_id).exists()
        if active_term and active_term.grading_criteria:
            has_grading_config = True
        if not has_grading_config:
            for form in all_forms:
                req_subjects = Subject.objects.filter(school_id=school_id, department=form.department) if form.department else Subject.objects.filter(school_id=school_id)
                for subject in req_subjects:
                    subjects_without_grading.append({
                        'class_name': form.name,
                        'subject_name': subject.name
                    })

        # 8. Admissions Awaiting Approval
        pending_admissions = []
        from accounts.models import User as AccountUser
        unapproved_users = AccountUser.objects.filter(school_id=school_id, is_approved=False, role='STUDENT')
        for user_obj in unapproved_users:
            u_name = f"{user_obj.first_name} {user_obj.last_name}".strip() or user_obj.username
            pending_admissions.append({
                'id': user_obj.id,
                'applicant': u_name
            })

        operational_governance = {
            "classes_without_teacher": classes_without_teacher,
            "subjects_without_teacher": subjects_without_teacher,
            "students_without_class": students_without_class,
            "teachers_without_department": teachers_without_department,
            "teachers_without_assignment": teachers_without_assignment,
            "classes_without_timetable": classes_without_timetable,
            "subjects_without_grading": subjects_without_grading,
            "pending_admissions": pending_admissions,
        }

        # Dynamic Trends (Aligned with Governance)
        # 1. Students Trend
        students_this_term = StudentProfile.objects.filter(school_id=school_id, created_at__gte=active_term.starts_on).count() if active_term and active_term.starts_on else 0
        if students_this_term > 0:
            students_trend_text = f"+{students_this_term} this term"
            students_trend_dir = "up"
        elif len(students_without_class) > 0:
            students_trend_text = f"{len(students_without_class)} unplaced"
            students_trend_dir = "down"
        else:
            students_trend_text = "No new enrollments"
            students_trend_dir = "neutral"

        # 2. Admissions Trend (Growth vs Last Year)
        admissions_growth = ((admissions - admissions_last_year) / admissions_last_year * 100) if admissions_last_year > 0 else (100 if admissions > 0 else 0)
        admissions_growth_text = f"{'+' if admissions_growth > 0 else ''}{int(admissions_growth)}% vs last year"
        admissions_trend_dir = "up" if admissions_growth > 0 else ("down" if admissions_growth < 0 else "neutral")

        # 3. Staff Trend (Governance Aligned)
        if len(teachers_without_assignment) > 0:
            staff_trend_text = f"{len(teachers_without_assignment)} unassigned"
            staff_trend_dir = "down"
        elif len(teachers_without_department) > 0:
            staff_trend_text = f"{len(teachers_without_department)} no dept"
            staff_trend_dir = "down"
        else:
            staff_on_leave = StaffProfile.objects.filter(school_id=school_id, status='ON_LEAVE').count()
            if staff_on_leave > 0:
                staff_trend_text = f"{staff_on_leave} on leave"
                staff_trend_dir = "down"
            else:
                new_hires_this_year = StaffProfile.objects.filter(school_id=school_id, created_at__gte=active_year.starts_at).count() if active_year and active_year.starts_at else 0
                if new_hires_this_year > 0:
                    staff_trend_text = f"+{new_hires_this_year} new hires"
                    staff_trend_dir = "up"
                else:
                    staff_trend_text = "Fully assigned"
                    staff_trend_dir = "neutral"

        # 4. Approvals Trend
        approvals_trend_text = f"{pending_approvals} pending" if pending_approvals > 0 else "All caught up"
        approvals_trend_dir = "neutral" if pending_approvals > 0 else "up"

        # 5. Departments Trend (Governance Aligned)
        inactive_depts = Department.objects.filter(school_id=school_id, is_active=False).count() if hasattr(Department, 'is_active') else 0
        if len(teachers_without_department) > 0:
            depts_trend_text = f"{len(teachers_without_department)} staff missing dept"
            depts_trend_dir = "down"
        elif inactive_depts > 0:
            depts_trend_text = f"{inactive_depts} inactive"
            depts_trend_dir = "down"
        else:
            depts_trend_text = "All active"
            depts_trend_dir = "up"

        # 6. Forms Trend (Governance Aligned)
        if len(classes_without_teacher) > 0:
            forms_trend_text = f"{len(classes_without_teacher)} missing tutor"
            forms_trend_dir = "down"
        elif len(classes_without_timetable) > 0:
            forms_trend_text = f"{len(classes_without_timetable)} no timetable"
            forms_trend_dir = "down"
        else:
            forms_trend_text = "All active"
            forms_trend_dir = "up"
            
        trends = {
            'students': {'text': students_trend_text, 'dir': students_trend_dir},
            'admissions': {'text': admissions_growth_text, 'dir': admissions_trend_dir},
            'teachers': {'text': staff_trend_text, 'dir': staff_trend_dir},
            'approvals': {'text': approvals_trend_text, 'dir': approvals_trend_dir},
            'departments': {'text': depts_trend_text, 'dir': depts_trend_dir},
            'forms': {'text': forms_trend_text, 'dir': forms_trend_dir},
        }

        return Response({
            'institution_summary': {
                'students': students_count,
                'teachers': teachers_count,
                'departments': departments_count,
                'admissions': admissions,
                'pending_approvals': pending_approvals,
                'forms': forms_count,
            },
            'trends': trends,
            'institution_health': {
                'enrollment_health': round(enrollment_health),
                'admissions_progress': round(admissions_progress),
                'attendance': round(attendance_pct),
                'grading_completion': round(grading_completion_pct)
            },
            'analytics': analytics,
            'recent_activity': recent_activity,
            'upcoming_tasks': upcoming_tasks,
            'operational_governance': operational_governance
        })

class AdminIncompleteGradesMonitorView(APIView):
    """
    GET /api/admin/academics/monitor/
    Returns a structured report of incomplete grading records for the active academic term.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        school_id = get_current_school_id()
        if not school_id:
            return Response({"error": "No active school context."}, status=400)

        active_term = AcademicTerm.objects.filter(school_id=school_id, is_active=True).first()
        if not active_term:
            return Response({"error": "No active academic term found."}, status=400)

        # 1. Fetch criteria and identify required fields
        criteria = GradingCriteria.objects.filter(school_id=school_id, is_active=True).first()
        if not criteria:
            return Response({"error": "No active grading criteria found."}, status=400)

        required_fields = []
        if criteria.test_1_max > 0: required_fields.append(('test_1', 'Test 1'))
        if criteria.test_2_max > 0: required_fields.append(('test_2', 'Test 2'))
        if criteria.group_work_max > 0: required_fields.append(('group_work', 'Group Work'))
        if criteria.project_work_max > 0: required_fields.append(('project_work', 'Project Work'))
        if criteria.exam_max > 0: required_fields.append(('exam_score', 'Exam'))

        # 2. Fetch all GradeResults for active term
        results = GradeResult.objects.filter(
            term=active_term
        ).select_related('student', 'subject', 'assignment__teacher__user', 'enrollment__form')

        # To know total students enrolled in the term for progress tracking
        total_students = StudentEnrollment.objects.filter(
            academic_year=active_term.year, 
            status='ACTIVE'
        ).count()

        # Build data structures
        classes_data = {}      # form_id -> dict
        teachers_data = {}     # teacher_id -> dict
        
        total_missing = 0
        
        for res in results:
            if not res.enrollment or not res.enrollment.form:
                continue
                
            form = res.enrollment.form
            form_id = form.id
            form_name = form.name
            
            subject = res.subject
            subject_id = subject.id
            subject_name = subject.name
            
            teacher_name = "Unassigned"
            teacher_id = None
            if res.assignment and res.assignment.teacher:
                teacher = res.assignment.teacher
                teacher_id = teacher.id
                teacher_name = f"{teacher.user.first_name} {teacher.user.last_name}" if teacher.user else "Unknown"

            # Check missing components
            missing_components = []
            for field, label in required_fields:
                val = getattr(res, field, None)
                if val is None:
                    missing_components.append(label)
                    
            if not missing_components:
                continue
                
            total_missing += 1
            
            # --- Class Aggregation ---
            class_key = f"{form_id}_{subject_id}"
            if class_key not in classes_data:
                classes_data[class_key] = {
                    'class_name': form_name,
                    'subject_name': subject_name,
                    'teacher_name': teacher_name,
                    'teacher_id': teacher_id,
                    'incomplete_count': 0,
                    'students': [],
                    'issue_type': 'Grades'
                }
            
            classes_data[class_key]['incomplete_count'] += 1
            classes_data[class_key]['students'].append({
                'student_name': f"{res.student.user.first_name} {res.student.user.last_name}" if res.student.user else f"Student #{res.student.id}",
                'missing': missing_components
            })
            
            # --- Teacher Aggregation ---
            if teacher_id:
                if teacher_id not in teachers_data:
                    teachers_data[teacher_id] = {
                        'teacher_name': teacher_name,
                        'incomplete_count': 0,
                        'classes_affected': set(),
                        'subjects': set(),
                        'details': []
                    }
                
                teachers_data[teacher_id]['incomplete_count'] += 1
                teachers_data[teacher_id]['classes_affected'].add(form_name)
                teachers_data[teacher_id]['subjects'].add(subject_name)
                teachers_data[teacher_id]['details'].append({
                    'class_name': form_name,
                    'subject_name': subject_name,
                    'student_name': f"{res.student.user.first_name} {res.student.user.last_name}" if res.student.user else f"Student #{res.student.id}",
                    'missing': missing_components,
                    'issue_type': 'Grades'
                })

        # 3. Fetch Remarks
        remarks = ClassTeacherRemark.objects.filter(
            term=active_term
        ).select_related('student__user', 'enrollment__form', 'form_assignment__teacher__user').exclude(status='COMPLETE')

        for rm in remarks:
            if not rm.enrollment or not rm.enrollment.form:
                continue
            
            form = rm.enrollment.form
            form_id = form.id
            form_name = form.name
            
            subject_name = "Form Master Remarks"
            subject_id = "REMARKS"
            
            teacher_name = "Unassigned"
            teacher_id = None
            if rm.form_assignment and rm.form_assignment.teacher:
                teacher = rm.form_assignment.teacher
                teacher_id = teacher.id
                teacher_name = f"{teacher.user.first_name} {teacher.user.last_name}" if teacher.user else "Unknown"

            missing_components = []
            if not rm.conduct_rating: missing_components.append("Conduct")
            if not rm.interest: missing_components.append("Interest")
            if not rm.remark: missing_components.append("Remark Text")
            if not missing_components:
                missing_components.append("Final Approval")

            total_missing += 1
            
            class_key = f"{form_id}_{subject_id}"
            if class_key not in classes_data:
                classes_data[class_key] = {
                    'class_name': form_name,
                    'subject_name': subject_name,
                    'teacher_name': teacher_name,
                    'teacher_id': teacher_id,
                    'incomplete_count': 0,
                    'students': [],
                    'issue_type': 'Remarks'
                }
            
            classes_data[class_key]['incomplete_count'] += 1
            classes_data[class_key]['students'].append({
                'student_name': f"{rm.student.user.first_name} {rm.student.user.last_name}" if rm.student.user else f"Student #{rm.student.id}",
                'missing': missing_components
            })
            
            if teacher_id:
                if teacher_id not in teachers_data:
                    teachers_data[teacher_id] = {
                        'teacher_name': teacher_name,
                        'incomplete_count': 0,
                        'classes_affected': set(),
                        'subjects': set(),
                        'details': []
                    }
                
                teachers_data[teacher_id]['incomplete_count'] += 1
                teachers_data[teacher_id]['classes_affected'].add(form_name)
                teachers_data[teacher_id]['subjects'].add(subject_name)
                teachers_data[teacher_id]['details'].append({
                    'class_name': form_name,
                    'subject_name': subject_name,
                    'student_name': f"{rm.student.user.first_name} {rm.student.user.last_name}" if rm.student.user else f"Student #{rm.student.id}",
                    'missing': missing_components,
                    'issue_type': 'Remarks'
                })

        # 4. Promotions (Third Term Only)
        if active_term.term == 'THIRD_TERM':
            active_enrollments = StudentEnrollment.objects.filter(
                academic_year=active_term.year,
                status='ACTIVE'
            ).select_related('student__user', 'form')
            
            for enrollment in active_enrollments:
                has_decision = PromotionDecision.objects.filter(
                    from_enrollment=enrollment
                ).exists()
                
                if not has_decision:
                    form = enrollment.form
                    form_id = form.id
                    form_name = form.name
                    
                    subject_name = "Promotion Decisions"
                    subject_id = "PROMOTIONS"
                    
                    teacher_name = "Form Master / Admin"
                    teacher_id = -1 # A pseudo ID for grouping
                    
                    missing_components = ["Promotion Decision"]
                    total_missing += 1
                    
                    class_key = f"{form_id}_{subject_id}"
                    if class_key not in classes_data:
                        classes_data[class_key] = {
                            'class_name': form_name,
                            'subject_name': subject_name,
                            'teacher_name': teacher_name,
                            'teacher_id': teacher_id,
                            'incomplete_count': 0,
                            'students': [],
                            'issue_type': 'Promotions'
                        }
                    
                    classes_data[class_key]['incomplete_count'] += 1
                    classes_data[class_key]['students'].append({
                        'student_name': f"{enrollment.student.user.first_name} {enrollment.student.user.last_name}" if enrollment.student.user else f"Student #{enrollment.student.id}",
                        'missing': missing_components
                    })
                    
                    if teacher_id not in teachers_data:
                        teachers_data[teacher_id] = {
                            'teacher_name': teacher_name,
                            'incomplete_count': 0,
                            'classes_affected': set(),
                            'subjects': set(),
                            'details': []
                        }
                    
                    teachers_data[teacher_id]['incomplete_count'] += 1
                    teachers_data[teacher_id]['classes_affected'].add(form_name)
                    teachers_data[teacher_id]['subjects'].add(subject_name)
                    teachers_data[teacher_id]['details'].append({
                        'class_name': form_name,
                        'subject_name': subject_name,
                        'student_name': f"{enrollment.student.user.first_name} {enrollment.student.user.last_name}" if enrollment.student.user else f"Student #{enrollment.student.id}",
                        'missing': missing_components,
                        'issue_type': 'Promotions'
                    })

        # Finalize and format
        by_class = list(classes_data.values())
        by_class.sort(key=lambda x: x['incomplete_count'], reverse=True)
        
        by_teacher = []
        for t_id, t_data in teachers_data.items():
            by_teacher.append({
                'teacher_id': t_id,
                'teacher_name': t_data['teacher_name'],
                'incomplete_count': t_data['incomplete_count'],
                'classes_affected': len(t_data['classes_affected']),
                'subjects': list(t_data['subjects']),
                'details': t_data['details']
            })
        by_teacher.sort(key=lambda x: x['incomplete_count'], reverse=True)

        # Overview Stats
        total_active_classes = SchoolForm.objects.count()
        classes_with_issues = len(set([k.split('_')[0] for k in classes_data.keys()]))
        classes_complete = total_active_classes - classes_with_issues
        
        # Calculate roughly what % of expected grades are complete. 
        # (Very naive calculation for dashboard representation)
        total_expected_records = total_students * Subject.objects.count() # Just an approximation for UI, accurate calculation requires knowing exactly how many subjects each student takes.
        completion_pct = 100
        if total_expected_records > 0:
            completion_pct = max(0, min(100, int(((total_expected_records - total_missing) / total_expected_records) * 100)))

        return Response({
            "overview": {
                "total_classes": total_active_classes,
                "classes_complete": classes_complete,
                "classes_attention": classes_with_issues,
                "total_students": total_students,
                "completion_pct": completion_pct,
                "total_missing_grades": total_missing
            },
            "by_class": by_class,
            "by_teacher": by_teacher
        })
from rest_framework.pagination import PageNumberPagination

class AdminSecurityLogsPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 100

class AdminSecurityLogsView(APIView):
    """
    GET /api/admin/security-logs/
    Returns a paginated list of security audit logs for the current tenant.
    Restricted to ADMIN users.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, 'role', None) != 'ADMIN' and not request.user.is_superuser:
            return Response({"detail": "Admin access required."}, status=403)
            
        school_id = get_current_school_id()
        queryset = SecurityAuditLog.objects.filter(school_id=school_id).order_by('-created_at')

        # Optional filtering
        search = request.query_params.get('search', '')
        if search:
            from accounts.models import User
            # Avoid cross-database JOINs by resolving IDs first
            matching_user_ids = User.objects.filter(
                Q(username__icontains=search) | Q(email__icontains=search)
            ).values_list('id', flat=True)

            queryset = queryset.filter(
                Q(identifier__icontains=search) | 
                Q(description__icontains=search) |
                Q(user_id__in=matching_user_ids)
            )
            
        event_type = request.query_params.get('event_type', '')
        if event_type:
            queryset = queryset.filter(event_type=event_type)

        # Pagination
        paginator = AdminSecurityLogsPagination()
        paginated_logs = paginator.paginate_queryset(queryset, request)
        
        data = []
        for log in paginated_logs:
            data.append({
                "id": log.id,
                "event_type": log.get_event_type_display() if hasattr(log, 'get_event_type_display') else log.event_type,
                "event_type_raw": log.event_type,
                "outcome": log.outcome,
                "identifier": log.identifier,
                "user_name": log.user.get_full_name() if log.user else None,
                "ip_address": log.ip_address,
                "description": log.description,
                "created_at": log.created_at,
            })
            
        return paginator.get_paginated_response(data)
