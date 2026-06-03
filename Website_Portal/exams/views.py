import openpyxl
import gc  # ADD: Explicit garbage collection
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db import transaction
from django.db.models import Q, Avg, Count

from .models import MockExamination, MockResult, MockGradingScale, MockGradingSystem
from .serializers import (
    MockExaminationSerializer, MockResultSerializer, 
    MockGradingScaleSerializer, MockGradingSystemSerializer
)
from academics.models import Subject, SchoolForm
from students.models import StudentProfile, StudentEnrollment
from portal.api.permissions import IsAdminOrVPReadOnly


class IsAdminOrTeacherReadOnly(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, 'role', '')
        if role == 'ADMIN':
            return True
        if role == 'TEACHER' and request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        return False

class MockGradingSystemViewSet(viewsets.ModelViewSet):
    serializer_class = MockGradingSystemSerializer
    
    def get_queryset(self):
        return MockGradingSystem.objects.all()

class MockGradingScaleViewSet(viewsets.ModelViewSet):
    serializer_class = MockGradingScaleSerializer
    
    def get_queryset(self):
        queryset = MockGradingScale.objects.all()
        system_id = self.request.query_params.get('system_id')
        if system_id:
            queryset = queryset.filter(system_id=system_id)
        return queryset

class MockExaminationViewSet(viewsets.ModelViewSet):
    serializer_class = MockExaminationSerializer
    permission_classes = [IsAdminOrVPReadOnly]
    
    def get_queryset(self):
        user = self.request.user
        queryset = MockExamination.objects.all()
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                
                q_filter = Q(target_form_id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(target_form__department=teacher_dept)
                queryset = queryset.filter(q_filter)
            except AttributeError:
                queryset = queryset.none()
        return queryset

    @action(detail=True, methods=['post'])
    def recalculate_grades(self, request, pk=None):
        mock_exam = self.get_object()
        if not mock_exam.grading_system:
            return Response({'detail': 'No grading system linked to this mock session.'}, status=400)
        
        results = MockResult.objects.filter(mock_exam=mock_exam)
        count = 0
        
        with transaction.atomic():
            for result in results:
                # Reset grade to force re-calculation in save()
                result.grade = None
                result.save()
                count += 1
                
        return Response({'success': True, 'count': count})

    def create(self, request, *args, **kwargs):
        # Support an array of target_form_ids
        target_form_ids = request.data.get('target_form_ids', [])
        if not target_form_ids:
            # Fallback if a single form was provided
            target_form_id = request.data.get('target_form')
            if target_form_id:
                target_form_ids = [target_form_id]

        if not target_form_ids:
            return Response({'detail': 'At least one target class must be selected.'}, status=400)
        
        created_exams = []
        errors = []
        
        base_data = request.data.copy()
        base_data.pop('target_form_ids', None)
        base_data.pop('target_form', None)
        
        from academics.models import SchoolForm
        from portal.tenant_context import get_current_school_id
        
        school_id = get_current_school_id()
        
        for form_id in target_form_ids:
            try:
                form = SchoolForm.objects.get(pk=form_id)
            except SchoolForm.DoesNotExist:
                errors.append(f"Form ID {form_id} not found.")
                continue
                
            data = base_data.copy()
            data['target_form'] = form.id
            # Automatically append class name to the mock name for better distinction
            original_name = base_data.get('name', 'Mock Session')
            data['name'] = f"{original_name} — {form.name}"
            
            serializer = self.get_serializer(data=data)
            if serializer.is_valid():
                # Check for uniqueness manually because serializer might just fail with a generic message
                exists = MockExamination.objects.filter(
                    school_id=school_id, 
                    academic_year_id=data.get('academic_year'),
                    target_form_id=form.id,
                    name=data.get('name')
                ).exists()
                
                if exists:
                    errors.append(f"Session '{data.get('name')}' already exists for {form.name}.")
                else:
                    serializer.save(school_id=school_id)
                    created_exams.append(serializer.data)
            else:
                errors.append(f"Form {form.name}: {serializer.errors}")
                
        if not created_exams and errors:
            return Response({'detail': 'Failed to create sessions.', 'errors': errors}, status=400)
            
        return Response({
            'success': True, 
            'created': created_exams, 
            'errors': errors
        }, status=status.HTTP_201_CREATED)

class MockResultViewSet(viewsets.ModelViewSet):
    serializer_class = MockResultSerializer
    permission_classes = [IsAdminOrVPReadOnly]
    
    def get_queryset(self):
        queryset = MockResult.objects.all()
        user = self.request.user
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                
                q_filter = Q(mock_exam__target_form_id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(mock_exam__target_form__department=teacher_dept)
                queryset = queryset.filter(q_filter)
            except AttributeError:
                queryset = queryset.none()

        mock_id = self.request.query_params.get('mock_id')
        if mock_id:
            queryset = queryset.filter(mock_exam_id=mock_id)
        return queryset

    @action(detail=False, methods=['get'], url_path='download-template')
    def download_template(self, request):
        from django.http import HttpResponse
        import openpyxl
        
        form_id = request.query_params.get('form_id')
        subject_id = request.query_params.get('subject_id')
        year_id = request.query_params.get('year_id')
        year_label = "Active_Year"
        if year_id:
            try:
                from academics.models import AcademicYear
                ay = AcademicYear.objects.get(pk=year_id)
                year_label = ay.year.replace('/', '-')
            except: pass

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = f"Mock Results ({year_label})"
        
        # 1. Determine Headers
        headers = ['Admission Number', 'Student Name']
        filename_suffix = "All_Subjects"
        
        if subject_id and subject_id != 'all':
            try:
                subject = Subject.objects.get(pk=subject_id)
                headers.append(f"{subject.name}")
                filename_suffix = subject.name.replace(' ', '_')
            except:
                headers.append("Score")
        else:
            # Multi-subject mode: Include subjects for this class
            if form_id:
                subjects = Subject.objects.filter(forms__id=form_id).distinct()
            else:
                subjects = Subject.objects.all()
                
            for sub in subjects:
                headers.append(sub.name)
        
        ws.append(headers)
        
        # 2. Pre-populate Students if Form is selected
        if form_id:
            year_id = request.query_params.get('year_id')
            
            enrollment_filter = {
                'form_id': form_id,
                'status': 'ACTIVE'
            }
            
            if year_id:
                enrollment_filter['academic_year_id'] = year_id
            else:
                enrollment_filter['academic_year__is_active'] = True
                
            enrollments = StudentEnrollment.objects.filter(**enrollment_filter).select_related('student__user')
            
            for enr in enrollments:
                student = enr.student
                ws.append([student.admission_number, f"{student.user.last_name}, {student.user.first_name}"])
        else:
            # Add 5 empty rows for manual entry
            for _ in range(5):
                ws.append([])

        # Style the headers
        from openpyxl.styles import Font, PatternFill
        header_font = Font(bold=True, color="FFFFFF")
        header_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
        for cell in ws[1]:
            cell.font = header_font
            cell.fill = header_fill

        # Construct Descriptive Filename
        mock_label = "MOCK"
        mock_id = request.query_params.get('mock_id')
        if mock_id:
            try:
                mock_exam = MockExamination.objects.get(pk=mock_id)
                mock_label = mock_exam.name.replace(' ', '_')
            except: pass

        class_name = "Unknown_Class"
        if form_id:
            try:
                form = SchoolForm.objects.get(pk=form_id)
                class_name = form.name.replace(' ', '_')
            except: pass
            
        display_subject = "Multiple_Subjects"
        if subject_id and subject_id != 'all':
            try:
                sub = Subject.objects.get(pk=subject_id)
                display_subject = sub.name.replace(' ', '_')
            except: pass

        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        filename = f"{mock_label}_{class_name}_{display_subject}_TEMPLATE.xlsx".upper()
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        
        # Auto-adjust column widths
        for col in ws.columns:
            max_length = 0
            column = col[0].column_letter 
            for cell in col:
                try:
                    if cell.value and len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except: pass
            ws.column_dimensions[column].width = max_length + 5

        wb.save(response)
        return response

    @action(detail=False, methods=['post'], url_path='import-excel')
    def import_excel(self, request):
        """
        Import mock results from Excel with BATCH PROCESSING to avoid memory overload.
        Processes records in chunks of 500 to minimize memory footprint on Render.
        """
        mock_id = request.data.get('mock_id')
        subject_id = request.data.get('subject_id')
        excel_file = request.FILES.get('file')
        
        if not mock_id or not excel_file:
            return Response({'detail': 'mock_id and file are required.'}, status=400)
            
        try:
            mock_exam = MockExamination.objects.get(pk=mock_id)
        except MockExamination.DoesNotExist:
            return Response({'detail': 'Mock examination not found.'}, status=404)

        target_subject = None
        if subject_id and subject_id != 'all':
            try:
                target_subject = Subject.objects.get(pk=subject_id)
            except Subject.DoesNotExist:
                return Response({'detail': 'Target subject not found.'}, status=404)

        try:
            dry_run = request.data.get('dry_run') == 'true'
            results_created = 0
            results_updated = 0
            preview_data = []
            errors = []
            batch_size = 500  # Process in chunks to prevent memory overload
            
            # Load workbook with data_only to minimize memory
            wb = openpyxl.load_workbook(excel_file, data_only=True)
            ws = wb.active
            
            if target_subject:
                # SINGLE SUBJECT MODE: Process in batches
                batch_to_create = []
                batch_to_update = []
                batch_updates_ids = []
                
                for row_idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                    admission_number = str(row[0]).strip() if row[0] else None
                    score = row[1] if len(row) > 1 else None
                    
                    if not admission_number or score is None: 
                        continue
                    
                    # Get student
                    student = StudentProfile.objects.filter(
                        admission_number__iexact=admission_number
                    ).first()
                    
                    if not student:
                        errors.append(f"Row {row_idx}: Student '{admission_number}' not found.")
                        continue
                    
                    # Verify enrollment
                    enrollment_exists = StudentEnrollment.objects.filter(
                        student=student,
                        form_id=mock_exam.target_form_id,
                        academic_year_id=mock_exam.academic_year_id,
                        status='ACTIVE'
                    ).exists()
                    
                    if not enrollment_exists:
                        errors.append(f"Row {row_idx}: Student '{admission_number}' not enrolled in {mock_exam.target_form.name}.")
                        continue
                    
                    try:
                        score_val = float(score)
                    except (ValueError, TypeError):
                        errors.append(f"Row {row_idx}: Invalid score '{score}' for student '{admission_number}'.")
                        continue
                    
                    # Check if result exists
                    existing = MockResult.objects.filter(
                        mock_exam_id=mock_exam.id,
                        student_id=student.id,
                        subject_id=target_subject.id
                    ).first()
                    
                    if dry_run:
                        preview_data.append({
                            'admission_number': admission_number,
                            'student_name': student.user.get_full_name(),
                            'subject': target_subject.name,
                            'score': score_val,
                            'action': 'Update' if existing else 'Create'
                        })
                    else:
                        if existing:
                            batch_to_update.append(existing)
                            existing.score = score_val
                            existing.grade = None
                            batch_updates_ids.append(existing)
                            results_updated += 1
                        else:
                            batch_to_create.append(MockResult(
                                mock_exam=mock_exam,
                                student=student,
                                subject=target_subject,
                                score=score_val,
                                school=mock_exam.school
                            ))
                            results_created += 1
                    
                    # Process batches when they reach batch_size
                    if len(batch_to_create) >= batch_size or len(batch_to_update) >= batch_size:
                        if batch_to_create:
                            MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                            batch_to_create = []
                        if batch_to_update:
                            MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                            batch_to_update = []
                            batch_updates_ids = []
                
                # Process remaining records
                if not dry_run:
                    if batch_to_create:
                        MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                    if batch_to_update:
                        MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                
            else:
                # MULTI SUBJECT MODE: Process in batches
                headers = [cell.value for cell in ws[1]]
                subject_map = {}
                
                for i, header in enumerate(headers[2:], start=2):
                    if not header: 
                        continue
                    subject = Subject.objects.filter(
                        Q(code__iexact=str(header)) | Q(name__iexact=str(header))
                    ).first()
                    if subject:
                        subject_map[i] = subject
                
                batch_to_create = []
                batch_to_update = []
                batch_updates_ids = []
                batch_record_count = 0
                
                for row_idx, row in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
                    admission_number = str(row[0]).strip() if row[0] else None
                    if not admission_number: 
                        continue
                    
                    student = StudentProfile.objects.filter(
                        admission_number__iexact=admission_number
                    ).first()
                    
                    if not student:
                        errors.append(f"Row {row_idx}: Student '{admission_number}' not found.")
                        continue
                    
                    enrollment_exists = StudentEnrollment.objects.filter(
                        student=student,
                        form_id=mock_exam.target_form_id,
                        academic_year_id=mock_exam.academic_year_id,
                        status='ACTIVE'
                    ).exists()
                    
                    if not enrollment_exists:
                        errors.append(f"Row {row_idx}: Student '{admission_number}' not enrolled.")
                        continue
                    
                    for col_idx, score in enumerate(row[2:], start=2):
                        if col_idx not in subject_map or score is None or score == '':
                            continue
                        
                        try:
                            score_val = float(score)
                        except (ValueError, TypeError):
                            continue
                        
                        subject = subject_map[col_idx]
                        existing = MockResult.objects.filter(
                            mock_exam_id=mock_exam.id,
                            student_id=student.id,
                            subject_id=subject.id
                        ).first()
                        
                        if dry_run:
                            preview_data.append({
                                'admission_number': admission_number,
                                'student_name': student.user.get_full_name(),
                                'subject': subject.name,
                                'score': score_val,
                                'action': 'Update' if existing else 'Create'
                            })
                        else:
                            if existing:
                                existing.score = score_val
                                existing.grade = None
                                batch_to_update.append(existing)
                                batch_updates_ids.append(existing)
                                results_updated += 1
                            else:
                                batch_to_create.append(MockResult(
                                    mock_exam=mock_exam,
                                    student=student,
                                    subject=subject,
                                    score=score_val,
                                    school=mock_exam.school
                                ))
                                results_created += 1
                            
                            batch_record_count += 1
                        
                        # Process batches when they reach batch_size
                        if batch_record_count >= batch_size:
                            if batch_to_create:
                                MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                                batch_to_create = []
                            if batch_to_update:
                                MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                                batch_to_update = []
                                batch_updates_ids = []
                            batch_record_count = 0
                
                # Process remaining records
                if not dry_run:
                    if batch_to_create:
                        MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                    if batch_to_update:
                        MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
            
            # Close workbook to free memory
            wb.close()
            
            return Response({
                'success': True,
                'created': results_created,
                'updated': results_updated,
                'preview': preview_data[:100],  # Limit preview to first 100 for memory safety
                'errors': errors[:100]  # Limit errors to first 100
            })
        
        except Exception as e:
            import traceback
            traceback.print_exc()
            return Response({'detail': f'Error: {str(e)}'}, status=500)
                            
            return Response({'success': True, 'created': results_created, 'updated': results_updated, 'errors': errors})
        except Exception as e:
            return Response({'detail': f'Error: {str(e)}'}, status=500)

    @action(detail=False, methods=['delete'], url_path='delete-subject-results')
    def delete_subject_results(self, request):
        mock_id = request.query_params.get('mock_id')
        subject_id = request.query_params.get('subject_id')
        
        if not mock_id or not subject_id:
            return Response({'detail': 'mock_id and subject_id are required.'}, status=400)
            
        result = MockResult.objects.filter(
            mock_exam_id=mock_id,
            subject_id=subject_id
        ).delete()
        
        # Handle cases where delete() returns a tuple (count, dict) or just a count
        deleted_count = result[0] if isinstance(result, tuple) else result
        
        return Response({'success': True, 'deleted': deleted_count})

    @action(detail=False, methods=['get'], url_path='imported-subjects')
    def imported_subjects(self, request):
        mock_id = request.query_params.get('mock_id')
        if not mock_id:
            return Response({'detail': 'mock_id required.'}, status=400)
            
        results = MockResult.objects.filter(mock_exam_id=mock_id).values('subject_id', 'subject__name').annotate(count=Count('id'))
        return Response(results)

    @action(detail=False, methods=['get'], url_path='analytics')
    def analytics(self, request):
        year_id = request.query_params.get('year_id')
        form_id = request.query_params.get('form_id')
        
        if getattr(request.user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = request.user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                
                is_authorized = False
                if form_id:
                    is_authorized = int(form_id) in assigned_forms
                    if not is_authorized and teacher_dept:
                        try:
                            form = SchoolForm.objects.get(pk=form_id)
                            if form.department == teacher_dept:
                                is_authorized = True
                        except SchoolForm.DoesNotExist:
                            pass
                if not is_authorized:
                    return Response({'detail': 'You do not have permission to view analytics for this class.'}, status=403)
            except AttributeError:
                return Response({'detail': 'Teacher profile not found.'}, status=403)

        if not year_id:
            from academics.models import AcademicYear
            active_year = AcademicYear.objects.filter(is_active=True).first()
            year_id = active_year.id if active_year else None
            
        if not year_id:
            return Response({'detail': 'year_id required.'}, status=400)
            
        if not form_id:
            return Response({'detail': 'form_id required for class-grouped analytics.'}, status=400)

        mocks = MockExamination.objects.filter(academic_year_id=year_id, target_form_id=form_id).order_by('date_conducted')
        subjects = Subject.objects.filter(mock_results__mock_exam__academic_year_id=year_id, mock_results__mock_exam__target_form_id=form_id).distinct()
        
        response_data = {
            'subjects': [],
            'trends': {},
            'leaderboards': {},
            'distributions': {}
        }

        for subject in subjects:
            # 1. Trends (Average over mocks)
            subject_trends = []
            for mock in mocks:
                avg = MockResult.objects.filter(mock_exam=mock, subject=subject).aggregate(Avg('score'))['score__avg']
                subject_trends.append({
                    'mock_name': mock.name,
                    'average': round(avg, 2) if avg is not None else None
                })
            response_data['trends'][subject.name] = subject_trends
            response_data['subjects'].append({'id': subject.id, 'name': subject.name})

            # 2. Latest Mock Deep Dive
            latest_mock_result = MockResult.objects.filter(
                subject=subject, 
                mock_exam__academic_year_id=year_id,
                mock_exam__target_form_id=form_id
            ).order_by('-mock_exam__date_conducted').first()
            if latest_mock_result:
                latest_mock = latest_mock_result.mock_exam
                results = MockResult.objects.filter(mock_exam=latest_mock, subject=subject).select_related('student__user')
                
                # Leaderboard (Top 10 / Bottom 10)
                top_students = results.order_by('-score')[:10]
                bottom_students = results.order_by('score')[:10]
                
                response_data['leaderboards'][subject.name] = {
                    'mock_name': latest_mock.name,
                    'top': [{'name': f"{r.student.user.last_name}, {r.student.user.first_name}", 'score': r.score} for r in top_students],
                    'bottom': [{'name': f"{r.student.user.last_name}, {r.student.user.first_name}", 'score': r.score} for r in bottom_students]
                }

                # Grade Distribution
                distribution = {}
                for res in results:
                    grade_label = res.grade or 'N/A'
                    distribution[grade_label] = distribution.get(grade_label, 0) + 1
                
                response_data['distributions'][subject.name] = [
                    {'grade': g, 'count': c} for g, c in sorted(distribution.items())
                ]

        return Response(response_data)

    @action(detail=False, methods=['get'], url_path='student-analytics')
    def student_analytics(self, request):
        student_id = request.query_params.get('student_id')
        if not student_id:
            return Response({'detail': 'student_id required.'}, status=400)
            
        student = StudentProfile.objects.filter(id=student_id).first()
        if not student:
            return Response({'detail': 'Student not found.'}, status=404)

        if getattr(request.user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = request.user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                
                current_enr = student.current_enrollment
                student_form_id = current_enr.form_id if current_enr else getattr(student, 'form_id', None)
                student_dept = current_enr.department if current_enr else getattr(student, 'department', None)
                
                is_authorized = student_form_id in assigned_forms
                if not is_authorized and teacher_dept and student_dept == teacher_dept:
                    is_authorized = True
                
                if not is_authorized:
                    return Response({'detail': 'You do not have permission to view analytics for this student.'}, status=403)
            except AttributeError:
                return Response({'detail': 'Teacher profile not found.'}, status=403)
            
        # Get all results for this student
        student_results = MockResult.objects.filter(student=student).select_related('mock_exam', 'subject').order_by('mock_exam__date_conducted', 'mock_exam__created_at')
        
        if not student_results.exists():
            return Response({
                'student_name': student.user.get_full_name(),
                'admission_number': student.admission_number,
                'overall_average': 0,
                'total_mocks': 0,
                'best_subject': 'N/A',
                'weakest_subject': 'N/A',
                'subjects': [],
                'performance': {}
            })
            
        # Get all mock exams this student took
        mock_ids = list(student_results.values_list('mock_exam_id', flat=True).distinct())
        
        # Get class averages for these mock exams
        class_averages = MockResult.objects.filter(
            mock_exam_id__in=mock_ids
        ).values('mock_exam_id', 'subject_id').annotate(avg_score=Avg('score'))
        
        avg_map = {(a['mock_exam_id'], a['subject_id']): a['avg_score'] for a in class_averages}
        
        # Organize data by subject
        performance = {}
        subject_scores = {} # To calculate subject averages for summary cards
        
        for res in student_results:
            sub_name = res.subject.name
            if sub_name not in performance:
                performance[sub_name] = []
                subject_scores[sub_name] = []
                
            class_avg = avg_map.get((res.mock_exam_id, res.subject.id), 0)
            
            performance[sub_name].append({
                'mock_id': res.mock_exam_id,
                'mock_name': res.mock_exam.name,
                'date': res.mock_exam.date_conducted,
                'score': float(res.score),
                'grade': res.grade or 'N/A',
                'class_average': round(float(class_avg), 2) if class_avg is not None else None
            })
            
            subject_scores[sub_name].append(float(res.score))
            
        # Calculate summary metrics
        total_scores = [float(res.score) for res in student_results]
        overall_average = round(sum(total_scores) / len(total_scores), 2) if total_scores else 0
        total_mocks = len(mock_ids)
        
        # Determine best/weakest subjects
        subject_averages = {}
        for sub_name, scores in subject_scores.items():
            subject_averages[sub_name] = sum(scores) / len(scores)
            
        best_subject = max(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
        weakest_subject = min(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
        
        return Response({
            'student_name': student.user.get_full_name(),
            'admission_number': student.admission_number,
            'overall_average': overall_average,
            'total_mocks': total_mocks,
            'best_subject': best_subject,
            'weakest_subject': weakest_subject,
            'subjects': sorted(list(performance.keys())),
            'performance': performance
        })
