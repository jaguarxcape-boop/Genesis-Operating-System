import openpyxl
import gc
import csv
import io
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db import transaction
from django.db.models import Q, Avg, Count
from django.http import HttpResponse

def extract_rows_from_file(uploaded_file):
    """
    Extracts headers and rows from uploaded file (.xlsx, .xls, or .csv).
    Returns list of lists/tuples representing rows.
    """
    filename = uploaded_file.name.lower()
    if filename.endswith('.csv'):
        raw_bytes = uploaded_file.read()
        uploaded_file.seek(0)
        
        # Try multiple encodings
        text_content = None
        for enc in ['utf-8-sig', 'utf-8', 'latin-1', 'cp1252']:
            try:
                text_content = raw_bytes.decode(enc)
                break
            except (UnicodeDecodeError, LookupError):
                continue
        if text_content is None:
            text_content = raw_bytes.decode('utf-8', errors='replace')
            
        # Detect delimiter
        delimiter = ','
        try:
            sample = text_content[:2048]
            dialect = csv.Sniffer().sniff(sample, delimiters=',;	|')
            delimiter = dialect.delimiter
        except Exception:
            if ';' in text_content[:500] and text_content[:500].count(';') > text_content[:500].count(','):
                delimiter = ';'
            elif '	' in text_content[:500]:
                delimiter = '	'
                
        reader = csv.reader(io.StringIO(text_content), delimiter=delimiter)
        rows = [list(row) for row in reader if any(str(cell).strip() for cell in row)]
        return rows
    else:
        wb = openpyxl.load_workbook(uploaded_file, data_only=True)
        ws = wb.active
        rows = [list(row) for row in ws.iter_rows(values_only=True) if any(cell is not None for cell in row)]
        wb.close()
        return rows

def derive_grade(score, scales):
    """
    Matches score against preloaded MockGradingScale list.
    """
    if score is None:
        return '—'
    for s in scales:
        if s.min_score <= score <= s.max_score:
            return s.grade_label
    return '—'

def score_to_stanine(score):
    """
    Standard WAEC Stanine conversion (1 to 9).
    """
    try:
        val = float(score)
    except (ValueError, TypeError):
        return 9
    if val >= 80: return 1
    elif val >= 70: return 2
    elif val >= 65: return 3
    elif val >= 60: return 4
    elif val >= 55: return 5
    elif val >= 50: return 6
    elif val >= 45: return 7
    elif val >= 40: return 8
    else: return 9


from .models import MockExamination, MockResult, MockGradingScale, MockGradingSystem
from .serializers import (
    MockExaminationSerializer, MockResultSerializer, 
    MockGradingScaleSerializer, MockGradingSystemSerializer
)
from academics.models import Subject, SchoolForm
from students.models import StudentProfile, StudentEnrollment
from portal.api.permissions import IsAdminOrManagerReadOnly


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
    permission_classes = [IsAdminOrManagerReadOnly]
    
    def get_queryset(self):
        user = self.request.user
        queryset = MockExamination.objects.all()
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                staff_profile = user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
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
    permission_classes = [IsAdminOrManagerReadOnly]
    
    def get_queryset(self):
        queryset = MockResult.objects.all()
        user = self.request.user
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                staff_profile = user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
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
        Universal results importer supporting .xlsx, .xls, and .csv.
        Includes dry_run preview with derived grades and structured error reporting.
        """
        mock_id = request.data.get('mock_id')
        subject_id = request.data.get('subject_id')
        uploaded_file = request.FILES.get('file')
        
        if not mock_id or not uploaded_file:
            return Response({'detail': 'mock_id and file are required.'}, status=400)
            
        try:
            mock_exam = MockExamination.objects.select_related('grading_system', 'target_form', 'school').get(pk=mock_id)
        except MockExamination.DoesNotExist:
            return Response({'detail': 'Mock examination not found.'}, status=404)

        target_subject = None
        if subject_id and subject_id != 'all':
            try:
                target_subject = Subject.objects.get(pk=subject_id)
            except Subject.DoesNotExist:
                return Response({'detail': 'Target subject not found.'}, status=404)

        # Preload grading scales for fast grade derivation
        scales = []
        if mock_exam.grading_system:
            scales = list(MockGradingScale.unfiltered_objects.filter(
                system=mock_exam.grading_system
            ).order_by('-min_score'))

        try:
            dry_run = request.data.get('dry_run') == 'true'
            results_created = 0
            results_updated = 0
            preview_data = []
            errors = []
            batch_size = 500
            
            rows = extract_rows_from_file(uploaded_file)
            if not rows or len(rows) < 2:
                return Response({'detail': 'The uploaded file is empty or missing data rows.'}, status=400)
                
            headers = [str(cell).strip() if cell is not None else '' for cell in rows[0]]
            data_rows = rows[1:]
            
            # Detect single subject vs multi-subject
            is_multi_subject = not target_subject
            
            if not is_multi_subject:
                # SINGLE SUBJECT MODE
                batch_to_create = []
                batch_to_update = []
                batch_updates_ids = []
                
                for row_idx, row in enumerate(data_rows, start=2):
                    admission_number = str(row[0]).strip() if len(row) > 0 and row[0] is not None else None
                    score = row[1] if len(row) > 1 else None
                    
                    if not admission_number or score is None or str(score).strip() == '': 
                        continue
                        
                    student = StudentProfile.objects.filter(
                        admission_number__iexact=admission_number
                    ).select_related('user').first()
                    
                    if not student:
                        errors.append({
                            'row': row_idx,
                            'admission_number': admission_number,
                            'student_name': 'Unknown Student',
                            'subject': target_subject.name,
                            'score': str(score),
                            'reason': f"No student found with admission number '{admission_number}'."
                        })
                        continue
                        
                    enrollment_exists = StudentEnrollment.objects.filter(
                        student=student,
                        form_id=mock_exam.target_form_id,
                        academic_year_id=mock_exam.academic_year_id,
                        status='ACTIVE'
                    ).exists()
                    
                    if not enrollment_exists:
                        errors.append({
                            'row': row_idx,
                            'admission_number': admission_number,
                            'student_name': student.user.get_full_name(),
                            'subject': target_subject.name,
                            'score': str(score),
                            'reason': f"Student '{admission_number}' is not actively enrolled in {mock_exam.target_form.name}."
                        })
                        continue
                        
                    try:
                        score_val = float(score)
                        if score_val < 0 or score_val > 100:
                            errors.append({
                                'row': row_idx,
                                'admission_number': admission_number,
                                'student_name': student.user.get_full_name(),
                                'subject': target_subject.name,
                                'score': str(score),
                                'reason': f"Score {score_val} is out of bounds (allowed: 0 - 100)."
                            })
                            continue
                    except (ValueError, TypeError):
                        errors.append({
                            'row': row_idx,
                            'admission_number': admission_number,
                            'student_name': student.user.get_full_name(),
                            'subject': target_subject.name,
                            'score': str(score),
                            'reason': f"Invalid numeric score '{score}'."
                        })
                        continue
                        
                    existing = MockResult.objects.filter(
                        mock_exam_id=mock_exam.id,
                        student_id=student.id,
                        subject_id=target_subject.id
                    ).first()
                    
                    derived_grade_label = derive_grade(score_val, scales)
                    
                    if dry_run:
                        preview_data.append({
                            'admission_number': admission_number,
                            'student_name': student.user.get_full_name(),
                            'subject': target_subject.name,
                            'score': score_val,
                            'grade': derived_grade_label,
                            'action': 'Update' if existing else 'Create',
                            'status': 'Ready'
                        })
                    else:
                        if existing:
                            existing.score = score_val
                            existing.grade = derived_grade_label if derived_grade_label != '—' else None
                            batch_to_update.append(existing)
                            batch_updates_ids.append(existing)
                            results_updated += 1
                        else:
                            batch_to_create.append(MockResult(
                                mock_exam=mock_exam,
                                student=student,
                                subject=target_subject,
                                score=score_val,
                                grade=derived_grade_label if derived_grade_label != '—' else None,
                                school=mock_exam.school
                            ))
                            results_created += 1
                            
                        if len(batch_to_create) >= batch_size or len(batch_to_update) >= batch_size:
                            if batch_to_create:
                                MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                                batch_to_create = []
                            if batch_to_update:
                                MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                                batch_to_update = []
                                batch_updates_ids = []
                                
                if not dry_run:
                    if batch_to_create:
                        MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                    if batch_to_update:
                        MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                        
            else:
                # MULTI-SUBJECT MODE
                subject_map = {}
                for i, header in enumerate(headers[2:], start=2):
                    if not header:
                        continue
                    clean_header = str(header).strip()
                    subject = Subject.objects.filter(
                        Q(code__iexact=clean_header) | Q(name__iexact=clean_header)
                    ).first()
                    if subject:
                        subject_map[i] = subject
                        
                batch_to_create = []
                batch_to_update = []
                batch_updates_ids = []
                batch_record_count = 0
                
                for row_idx, row in enumerate(data_rows, start=2):
                    admission_number = str(row[0]).strip() if len(row) > 0 and row[0] is not None else None
                    if not admission_number:
                        continue
                        
                    student = StudentProfile.objects.filter(
                        admission_number__iexact=admission_number
                    ).select_related('user').first()
                    
                    if not student:
                        errors.append({
                            'row': row_idx,
                            'admission_number': admission_number,
                            'student_name': 'Unknown Student',
                            'subject': 'All Subjects',
                            'score': '—',
                            'reason': f"No student found with admission number '{admission_number}'."
                        })
                        continue
                        
                    enrollment_exists = StudentEnrollment.objects.filter(
                        student=student,
                        form_id=mock_exam.target_form_id,
                        academic_year_id=mock_exam.academic_year_id,
                        status='ACTIVE'
                    ).exists()
                    
                    if not enrollment_exists:
                        errors.append({
                            'row': row_idx,
                            'admission_number': admission_number,
                            'student_name': student.user.get_full_name(),
                            'subject': 'All Subjects',
                            'score': '—',
                            'reason': f"Student '{admission_number}' is not actively enrolled in {mock_exam.target_form.name}."
                        })
                        continue
                        
                    for col_idx, score in enumerate(row[2:], start=2):
                        if col_idx not in subject_map or score is None or str(score).strip() == '':
                            continue
                            
                        subject = subject_map[col_idx]
                        try:
                            score_val = float(score)
                            if score_val < 0 or score_val > 100:
                                errors.append({
                                    'row': row_idx,
                                    'admission_number': admission_number,
                                    'student_name': student.user.get_full_name(),
                                    'subject': subject.name,
                                    'score': str(score),
                                    'reason': f"Score {score_val} is out of bounds (allowed: 0 - 100)."
                                })
                                continue
                        except (ValueError, TypeError):
                            errors.append({
                                'row': row_idx,
                                'admission_number': admission_number,
                                'student_name': student.user.get_full_name(),
                                'subject': subject.name,
                                'score': str(score),
                                'reason': f"Invalid numeric score '{score}' in {subject.name}."
                            })
                            continue
                            
                        existing = MockResult.objects.filter(
                            mock_exam_id=mock_exam.id,
                            student_id=student.id,
                            subject_id=subject.id
                        ).first()
                        
                        derived_grade_label = derive_grade(score_val, scales)
                        
                        if dry_run:
                            preview_data.append({
                                'admission_number': admission_number,
                                'student_name': student.user.get_full_name(),
                                'subject': subject.name,
                                'score': score_val,
                                'grade': derived_grade_label,
                                'action': 'Update' if existing else 'Create',
                                'status': 'Ready'
                            })
                        else:
                            if existing:
                                existing.score = score_val
                                existing.grade = derived_grade_label if derived_grade_label != '—' else None
                                batch_to_update.append(existing)
                                batch_updates_ids.append(existing)
                                results_updated += 1
                            else:
                                batch_to_create.append(MockResult(
                                    mock_exam=mock_exam,
                                    student=student,
                                    subject=subject,
                                    score=score_val,
                                    grade=derived_grade_label if derived_grade_label != '—' else None,
                                    school=mock_exam.school
                                ))
                                results_created += 1
                                
                            batch_record_count += 1
                            if batch_record_count >= batch_size:
                                if batch_to_create:
                                    MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                                    batch_to_create = []
                                if batch_to_update:
                                    MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)
                                    batch_to_update = []
                                    batch_updates_ids = []
                                batch_record_count = 0
                                
                if not dry_run:
                    if batch_to_create:
                        MockResult.objects.bulk_create(batch_to_create, ignore_conflicts=True)
                    if batch_to_update:
                        MockResult.objects.bulk_update(batch_updates_ids, ['score', 'grade'], batch_size=batch_size)

            return Response({
                'success': True,
                'created': results_created,
                'updated': results_updated,
                'preview': preview_data,
                'errors': errors,
                'summary': {
                    'total_entries': len(preview_data) + len(errors),
                    'ready_count': len(preview_data),
                    'error_count': len(errors),
                    'new_count': sum(1 for r in preview_data if r['action'] == 'Create'),
                    'update_count': sum(1 for r in preview_data if r['action'] == 'Update')
                }
            })

        except Exception as e:
            import traceback
            traceback.print_exc()
            return Response({'detail': f'Error processing file: {str(e)}'}, status=500)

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
                staff_profile = request.user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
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

        mocks = list(MockExamination.objects.filter(academic_year_id=year_id, target_form_id=form_id).order_by('date_conducted'))
        subjects = list(Subject.objects.filter(mock_results__mock_exam__academic_year_id=year_id, mock_results__mock_exam__target_form_id=form_id).distinct())
        
        total_mocks_count = len(mocks)
        
        response_data = {
            'total_mocks_count': total_mocks_count,
            'is_single_mock': total_mocks_count == 1,
            'subjects': [],
            'trends': {},
            'leaderboards': {},
            'distributions': {},
            'single_mock_diagnostics': None
        }

        for subject in subjects:
            subject_trends = []
            for mock in mocks:
                avg = MockResult.objects.filter(mock_exam=mock, subject=subject).aggregate(Avg('score'))['score__avg']
                subject_trends.append({
                    'mock_name': mock.name,
                    'average': round(avg, 2) if avg is not None else None
                })
            response_data['trends'][subject.name] = subject_trends
            response_data['subjects'].append({'id': subject.id, 'name': subject.name})

            latest_mock_result = MockResult.objects.filter(
                subject=subject, 
                mock_exam__academic_year_id=year_id,
                mock_exam__target_form_id=form_id
            ).order_by('-mock_exam__date_conducted').first()
            
            if latest_mock_result:
                latest_mock = latest_mock_result.mock_exam
                results = MockResult.objects.filter(mock_exam=latest_mock, subject=subject).select_related('student__user')
                
                top_students = results.order_by('-score')[:10]
                bottom_students = results.order_by('score')[:10]
                
                response_data['leaderboards'][subject.name] = {
                    'mock_name': latest_mock.name,
                    'top': [{'name': f"{r.student.user.last_name}, {r.student.user.first_name}", 'score': r.score} for r in top_students],
                    'bottom': [{'name': f"{r.student.user.last_name}, {r.student.user.first_name}", 'score': r.score} for r in bottom_students]
                }

                distribution = {}
                for res in results:
                    grade_label = res.grade or 'N/A'
                    distribution[grade_label] = distribution.get(grade_label, 0) + 1
                
                response_data['distributions'][subject.name] = [
                    {'grade': g, 'count': c} for g, c in sorted(distribution.items())
                ]

        # Single-Mock Diagnostics computation when only 1 mock exists
        if total_mocks_count == 1 and mocks:
            single_mock = mocks[0]
            all_mock_results = MockResult.objects.filter(mock_exam=single_mock).select_related('student__user', 'subject')
            
            # 1. Class score distribution bands (<50 fail, 50-64 pass, 65-79 credit, 80-100 distinction)
            bands = {'Distinction (80-100%)': 0, 'Credit (65-79%)': 0, 'Pass (50-64%)': 0, 'At-Risk (<50%)': 0}
            for r in all_mock_results:
                sc = float(r.score)
                if sc >= 80: bands['Distinction (80-100%)'] += 1
                elif sc >= 65: bands['Credit (65-79%)'] += 1
                elif sc >= 50: bands['Pass (50-64%)'] += 1
                else: bands['At-Risk (<50%)'] += 1
                
            distribution_list = [{'band': k, 'count': v} for k, v in bands.items()]
            
            # 2. Subject Mastery & Pass-rate
            subject_mastery = []
            for sub in subjects:
                sub_res = all_mock_results.filter(subject=sub)
                tot = sub_res.count()
                if tot > 0:
                    passing = sub_res.filter(score__gte=50).count()
                    avg_sc = sub_res.aggregate(Avg('score'))['score__avg'] or 0
                    subject_mastery.append({
                        'subject': sub.name,
                        'average': round(float(avg_sc), 1),
                        'pass_rate': round((passing / tot) * 100, 1),
                        'total_sat': tot
                    })
            subject_mastery.sort(key=lambda x: x['average'], reverse=True)
            
            # 3. At-risk students triage (students with overall average < 50%)
            student_avgs = all_mock_results.values('student_id', 'student__admission_number', 'student__user__first_name', 'student__user__last_name').annotate(avg_score=Avg('score')).order_by('avg_score')
            at_risk_list = [
                {
                    'student_id': s['student_id'],
                    'name': f"{s['student__user__last_name']}, {s['student__user__first_name']}",
                    'admission_number': s['student__admission_number'],
                    'average': round(float(s['avg_score']), 1)
                }
                for s in student_avgs if float(s['avg_score']) < 50
            ][:15]

            response_data['single_mock_diagnostics'] = {
                'mock_name': single_mock.name,
                'date_conducted': single_mock.date_conducted,
                'overall_average': round(float(all_mock_results.aggregate(Avg('score'))['score__avg'] or 0), 1),
                'total_records': all_mock_results.count(),
                'distribution': distribution_list,
                'subject_mastery': subject_mastery,
                'at_risk_students': at_risk_list
            }

        return Response(response_data)

    @action(detail=False, methods=['get'], url_path='student-analytics')
    def student_analytics(self, request):
        student_id = request.query_params.get('student_id')
        if not student_id:
            return Response({'detail': 'student_id required.'}, status=400)
            
        student = StudentProfile.objects.filter(id=student_id).select_related('user').first()
        if not student:
            return Response({'detail': 'Student not found.'}, status=404)

        if getattr(request.user, 'role', '') == 'TEACHER':
            try:
                staff_profile = request.user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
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
            
        student_results = MockResult.objects.filter(student=student).select_related('mock_exam', 'subject').order_by('mock_exam__date_conducted', 'mock_exam__created_at')
        
        if not student_results.exists():
            return Response({
                'student_name': student.user.get_full_name(),
                'admission_number': student.admission_number,
                'guardian_phone': student.guardian_phone or '',
                'guardian_name': student.guardian_name or 'Parent/Guardian',
                'overall_average': 0,
                'total_mocks': 0,
                'best_subject': 'N/A',
                'weakest_subject': 'N/A',
                'aggregate_best6': None,
                'readiness_tier': 'No Data',
                'core_gatekeeper': {},
                'interventions': [],
                'subjects': [],
                'performance': {}
            })
            
        mock_ids = list(student_results.values_list('mock_exam_id', flat=True).distinct())
        
        class_averages = MockResult.objects.filter(
            mock_exam_id__in=mock_ids
        ).values('mock_exam_id', 'subject_id').annotate(avg_score=Avg('score'))
        
        avg_map = {(a['mock_exam_id'], a['subject_id']): a['avg_score'] for a in class_averages}
        
        performance = {}
        subject_scores = {}
        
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
                'grade': res.grade or str(score_to_stanine(res.score)),
                'stanine': score_to_stanine(res.score),
                'class_average': round(float(class_avg), 2) if class_avg is not None else None
            })
            
            subject_scores[sub_name].append(float(res.score))
            
        total_scores = [float(res.score) for res in student_results]
        overall_average = round(sum(total_scores) / len(total_scores), 2) if total_scores else 0
        total_mocks = len(mock_ids)
        
        subject_averages = {}
        for sub_name, scores in subject_scores.items():
            subject_averages[sub_name] = sum(scores) / len(scores)
            
        best_subject = max(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'
        weakest_subject = min(subject_averages, key=subject_averages.get) if subject_averages else 'N/A'

        # -------------------------------------------------------------
        # BECE / WASSCE BEST 6 AGGREGATE & STANINE COMPUTATION
        # Core Subjects: English, Mathematics, Integrated Science, Social Studies
        # -------------------------------------------------------------
        CORE_KEYWORDS = ['english', 'mathematics', 'math', 'science', 'integrated science', 'social studies']
        
        latest_results_by_sub = {}
        for sub_name, recs in performance.items():
            if recs:
                latest_results_by_sub[sub_name] = recs[-1]
                
        core_subjects = {}
        elective_subjects = {}
        
        for sub_name, rec in latest_results_by_sub.items():
            clean_sub = sub_name.lower().strip()
            is_core = any(kw in clean_sub for kw in CORE_KEYWORDS)
            stanine = rec.get('stanine') or score_to_stanine(rec['score'])
            
            if is_core:
                core_subjects[sub_name] = {
                    'score': rec['score'],
                    'stanine': stanine,
                    'grade': rec['grade']
                }
            else:
                elective_subjects[sub_name] = {
                    'score': rec['score'],
                    'stanine': stanine,
                    'grade': rec['grade']
                }
                
        # Best 6: All cores (up to 4) + Best 2 electives
        core_stanines = [item['stanine'] for item in core_subjects.values()]
        elective_stanines = sorted([item['stanine'] for item in elective_subjects.values()])
        best_2_electives = elective_stanines[:2]
        
        total_aggregate = sum(core_stanines) + sum(best_2_electives) if (core_stanines or best_2_electives) else None
        
        # Readiness Tier
        if total_aggregate is not None:
            if total_aggregate <= 12:
                readiness_tier = 'Distinction (Category A Placement)'
            elif total_aggregate <= 24:
                readiness_tier = 'Proficient (Category B Placement)'
            elif total_aggregate <= 36:
                readiness_tier = 'At-Risk (Needs Remedial)'
            else:
                readiness_tier = 'Critical Deficit'
        else:
            readiness_tier = 'Incomplete Data'

        # Core Subjects Qualifying Status (WAEC Stanines: 1-2 Distinction, 3-6 Credit, 7-8 Pass, 9 Needs Attention)
        core_gatekeeper = {}
        for sub_name, info in core_subjects.items():
            st = info['stanine']
            sc = info['score']
            if st <= 2:
                status_label = 'Distinction'
            elif st <= 6:
                status_label = 'Credit'
            elif st <= 8:
                status_label = 'Pass'
            else:
                status_label = 'Needs Attention'

            core_gatekeeper[sub_name] = {
                'score': sc,
                'stanine': st,
                'grade': info['grade'],
                'status': status_label
            }

        # Trajectory & Velocity calculation
        velocity_indicators = {}
        for sub_name, recs in performance.items():
            if len(recs) >= 2:
                delta = round(recs[-1]['score'] - recs[-2]['score'], 1)
                trend_status = 'Surging' if delta >= 5 else ('Backsliding' if delta <= -5 else 'Steady')
            else:
                delta = 0
                trend_status = 'Baseline'
            velocity_indicators[sub_name] = {
                'delta': delta,
                'status': trend_status
            }

        # Academic Support & Teacher Recommendations
        interventions = []
        for sub_name, cg in core_gatekeeper.items():
            if cg['status'] in ('Needs Attention', 'Pass'):
                clean_name = sub_name.lower().strip()
                if 'math' in clean_name:
                    desc = f"Student scored {cg['score']}% (Grade {cg['stanine']}). To reach the qualifying Credit benchmark (Grade 6 or better) for placement, focus revision on core arithmetic, basic algebra, and step-by-step past question practice."
                elif 'science' in clean_name:
                    desc = f"Student scored {cg['score']}% (Grade {cg['stanine']}). Prioritize scientific definitions, biological diagrams, and practical experimental questions to secure a passing grade."
                elif 'english' in clean_name:
                    desc = f"Student scored {cg['score']}% (Grade {cg['stanine']}). Emphasize essay structure, grammar mechanics, and reading comprehension to improve examination marks."
                elif 'social' in clean_name:
                    desc = f"Student scored {cg['score']}% (Grade {cg['stanine']}). Reinforce structured essay answering and key governance, history, and environmental topics."
                else:
                    desc = f"Student scored {cg['score']}% (Grade {cg['stanine']}). Remedial review and targeted past question drills are recommended before the final exam."

                severity = 'high' if cg['stanine'] >= 9 else 'medium'
                interventions.append({
                    'type': 'CRITICAL_CORE',
                    'title': f"Priority Revision: {sub_name}",
                    'description': desc,
                    'severity': severity
                })
                
        for sub_name, vel in velocity_indicators.items():
            if vel['status'] == 'Backsliding':
                interventions.append({
                    'type': 'DECLINE_ALERT',
                    'title': f"Score Decline: {sub_name}",
                    'description': f"Score dropped by {abs(vel['delta'])}% compared to the previous mock exam. Review recent test scripts to identify and address topic gaps.",
                    'severity': 'medium'
                })
            elif vel['status'] == 'Surging':
                interventions.append({
                    'type': 'POSITIVE_VELOCITY',
                    'title': f"Positive Progress: {sub_name}",
                    'description': f"Score improved by +{vel['delta']}% compared to the previous mock exam. Encourage consistent revision habits to maintain this standard.",
                    'severity': 'low'
                })
                
        if not interventions and total_aggregate and total_aggregate <= 15:
            interventions.append({
                'type': 'HONORS',
                'title': "On Track for High Placement",
                'description': "Strong performance across core and elective subjects. Continue timed exam simulations and revision of challenging topics.",
                'severity': 'low'
            })

        return Response({
            'student_name': student.user.get_full_name(),
            'admission_number': student.admission_number,
            'guardian_phone': student.guardian_phone or '',
            'guardian_name': student.guardian_name or 'Parent/Guardian',
            'overall_average': overall_average,
            'total_mocks': total_mocks,
            'best_subject': best_subject,
            'weakest_subject': weakest_subject,
            'aggregate_best6': total_aggregate,
            'readiness_tier': readiness_tier,
            'core_gatekeeper': core_gatekeeper,
            'velocity_indicators': velocity_indicators,
            'interventions': interventions,
            'subjects': sorted(list(performance.keys())),
            'performance': performance
        })
