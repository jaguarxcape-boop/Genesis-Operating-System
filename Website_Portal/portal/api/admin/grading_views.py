"""
portal/api/admin/grading_views.py
Admin API views for grading criteria management and incomplete grade monitoring.
"""

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404

from academics.models import AcademicTerm, GradingCriteria, Subject, ClassTeacherRemark, GradeResult
from students.models import StudentEnrollment, PromotionDecision
from academics.models import SchoolForm
from portal.tenant_context import get_current_school_id
from portal.api.permissions import HasRequiredPermission


class AdminGradingCriteriaView(APIView):
    """
    Administrative API for managing grading schemes.
    Allows creating, listing, and activating criteria.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'GET': 'academics.manage_grading',
        'POST': 'academics.manage_grading',
        'PATCH': 'academics.manage_grading',
    }
    
    def get(self, request):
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
                'pass_mark': float(c.pass_mark) if getattr(c, 'pass_mark', None) is not None else 50.0,
                'field_aliases': getattr(c, 'field_aliases', {}),
                'is_active': c.is_active,
                'created_at': c.created_at
            }
            for c in criteria
        ]
        return Response({'criteria': data})

    def post(self, request):
        data = request.data
        try:
            criteria = GradingCriteria.objects.create(
                school_id=get_current_school_id(),
                name=data.get('name'),
                test_1_max=data.get('test_1_max', 15.0),
                test_2_max=data.get('test_2_max', 15.0),
                group_work_max=data.get('group_work_max', 15.0),
                project_work_max=data.get('project_work_max', 15.0),
                exam_max=data.get('exam_max', 100.0),
                ca_weightage=data.get('ca_weightage', 50.0),
                exam_weightage=data.get('exam_weightage', 50.0),
                pass_mark=data.get('pass_mark', 50.0),
                field_aliases=data.get('field_aliases', {}),
                is_active=data.get('is_active', False)
            )
            return Response({'success': True, 'id': criteria.id})
        except Exception as e:
            return Response({'detail': str(e)}, status=400)

    def patch(self, request):
        """Used to activate or link criteria."""
        criteria_id = request.data.get('criteria_id')
        action = request.data.get('action')  # 'activate' or 'link_term'
        
        if action == 'activate':
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            criteria.is_active = True
            criteria.save()  # Trigger single-active logic
            return Response({'success': True})
        
        if action == 'update':
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            criteria.name = request.data.get('name', criteria.name)
            criteria.test_1_max = request.data.get('test_1_max', criteria.test_1_max)
            criteria.test_2_max = request.data.get('test_2_max', criteria.test_2_max)
            criteria.group_work_max = request.data.get('group_work_max', criteria.group_work_max)
            criteria.project_work_max = request.data.get('project_work_max', criteria.project_work_max)
            criteria.exam_max = request.data.get('exam_max', criteria.exam_max)
            criteria.ca_weightage = request.data.get('ca_weightage', criteria.ca_weightage)
            criteria.exam_weightage = request.data.get('exam_weightage', criteria.exam_weightage)
            criteria.pass_mark = request.data.get('pass_mark', getattr(criteria, 'pass_mark', 50.0))
            criteria.field_aliases = request.data.get('field_aliases', getattr(criteria, 'field_aliases', {}))
            criteria.is_active = request.data.get('is_active', criteria.is_active)
            criteria.save()
            return Response({'success': True})
        
        if action == 'link_term':
            term_id = request.data.get('term_id')
            term = get_object_or_404(AcademicTerm, pk=term_id)
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id) if criteria_id else None
            term.grading_criteria = criteria
            term.save()
            return Response({'success': True})
            
        return Response({'detail': 'Invalid action'}, status=400)


class AdminIncompleteGradesMonitorView(APIView):
    """
    GET /api/admin/academics/monitor/
    Returns a structured report of incomplete grading records for the active academic term.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'academics.manage_grading'}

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
                    teacher_id = -1  # A pseudo ID for grouping
                    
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
        total_expected_records = total_students * Subject.objects.count()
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

