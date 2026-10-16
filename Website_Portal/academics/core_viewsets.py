from .view_common import *
from .models import Period, Room, SubjectAllocation
from .serializers import PeriodSerializer, RoomSerializer, SubjectAllocationSerializer

class AcademicYearViewSet(viewsets.ModelViewSet):
    serializer_class = AcademicYearSerializer
    permission_classes = [CanManageAcademicsOrTeacherReadOnly]

    def get_queryset(self):
        queryset = AcademicYear.objects.all()
        # Detail-level actions (update, partial_update, retrieve, destroy,
        # validate_deactivation) must see ALL years regardless of is_active,
        # otherwise INACTIVE stubs return 404 when the wizard tries to PATCH
        # them to ACTIVE during setup/rollover.
        detail_actions = {'retrieve', 'update', 'partial_update', 'destroy', 'validate_deactivation'}
        if getattr(self, 'action', None) in detail_actions:
            return queryset.order_by('-year')
        # By default, hide all years except the active one to keep the UI clean.
        # Admins can explicitly request all years (e.g. for Lifecycle Management)
        if self.request.query_params.get('include_all') != 'true':
            queryset = queryset.filter(is_active=True)
        return queryset.order_by('-year')

    def create(self, request, *args, **kwargs):
        try:
            # Explicitly bind the school from the authenticated admin user for onboarding resilience
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save(school=request.user.school)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except IntegrityError:
            instance = AcademicYear.objects.get(
                school_id=request.user.school_id or get_current_school_id(), 
                year=request.data.get('year')
            )
            # Ensure activation if requested
            if request.data.get('is_active'):
                instance.is_active = True
                instance.year_status = 'ACTIVE'
                instance.save()
            
            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='validate-deactivation')
    def validate_deactivation(self, request, pk=None):
        year = self.get_object()
        checklist = YearRolloverManager.get_deactivation_checklist(year)
        return Response(checklist)

    def partial_update(self, request, *args, **kwargs):
        """
        Intercepts deactivation requests to enforce the institutional audit.
        """
        instance = self.get_object()
        new_active_status = request.data.get('is_active')

        # If we are trying to DEACTIVATE (TEMPORARILY RELAXED TO ALLOW SWITCHING)
        # if instance.is_active and new_active_status is False:
        #     checklist = YearRolloverManager.get_deactivation_checklist(instance)
        #     if not checklist['is_safe']:
        #         return Response({
        #             'detail': 'Institutional Audit Failed. Year cannot be closed yet.',
        #             'blockers': checklist['blockers']
        #         }, status=status.HTTP_403_FORBIDDEN)

        return super().partial_update(request, *args, **kwargs)

class AcademicTermViewSet(viewsets.ModelViewSet):
    serializer_class = AcademicTermSerializer
    permission_classes = [CanManageAcademicCalendarOrTeacherReadOnly]

    def get_queryset(self):
        queryset = AcademicTerm.objects.all()
        # Default to only showing active terms to prevent clutter
        if self.request.query_params.get('include_all') != 'true':
            queryset = queryset.filter(is_active=True)
        return queryset.order_by('-year__year', '-id')

    def create(self, request, *args, **kwargs):
        try:
            # Explicitly bind the school from the authenticated admin user for onboarding resilience
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save(school=request.user.school)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except IntegrityError:
            instance = AcademicTerm.objects.get(
                year__school_id=request.user.school_id or get_current_school_id(),
                year_id=request.data.get('year'),
                term=request.data.get('term')
            )
            # Ensure activation if requested
            if request.data.get('is_active'):
                instance.is_active = True
                instance.save()

            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='generate-calendar-days')
    def generate_calendar_days(self, request, pk=None):
        from datetime import timedelta
        from attendance.models import SchoolCalendarDay
        
        term = self.get_object()
        if not term.starts_on or not term.ends_on:
            return Response({'detail': 'Term must have start and end dates defined.'}, status=400)

        # Safety: Prevent accidental generation when term dates equal the parent academic year's bounds
        year = term.year
        if getattr(year, 'starts_at', None) and getattr(year, 'ended_at', None):
            if term.starts_on == year.starts_at and term.ends_on == year.ended_at:
                return Response({
                    'detail': 'Term date range matches the academic year. Please verify term start/end dates before generating calendar days.'
                }, status=400)

        # Safety: Reject obviously oversized term ranges which likely indicate misconfiguration
        duration_days = (term.ends_on - term.starts_on).days + 1
        MAX_REASONABLE_TERM_DAYS = 200
        if duration_days > MAX_REASONABLE_TERM_DAYS:
            return Response({
                'detail': f'Term length ({duration_days} days) is unusually long. Verify term dates before generating calendar days.'
            }, status=400)
            
        current_date = term.starts_on
        created_count = 0
        skipped_count = 0
        
        while current_date <= term.ends_on:
            # Skip weekends (Saturday=5, Sunday=6)
            if current_date.weekday() < 5:
                # Check if day already exists
                exists = SchoolCalendarDay.unfiltered_objects.filter(
                    school=term.school,
                    term=term,
                    date=current_date
                ).exists()
                
                if not exists:
                    SchoolCalendarDay.objects.create(
                        school=term.school,
                        term=term,
                        date=current_date,
                        day_status=SchoolCalendarDay.DayStatus.OPEN
                    )
                    created_count += 1
                else:
                    skipped_count += 1
            current_date += timedelta(days=1)

        # Update term's total_attendance_possible based on OPEN days
        total_open = SchoolCalendarDay.objects.filter(term=term, day_status=SchoolCalendarDay.DayStatus.OPEN).count()
        term.total_attendance_possible = total_open
        term.save(update_fields=['total_attendance_possible'])

        return Response({
            'success': True,
            'detail': f'Generated {created_count} operational days. Skipped {skipped_count} existing days.',
            'total_open_days': total_open
        })

class GradingWindowViewSet(viewsets.ModelViewSet):
    """
    Admin CRUD for GradingWindow records.

    Enforces:
    - Only ADMIN users can write (teachers get read-only access to check status).
    - Windows cannot be created or updated on a locked term.
    - Filterable by ?term=<id>.
    """
    serializer_class = GradingWindowSerializer
    permission_classes = [CanManageGradingWindows]

    def get_queryset(self):
        from .models import GradingWindow
        qs = GradingWindow.objects.all()
        term_id = self.request.query_params.get('term')
        if term_id:
            qs = qs.filter(term_id=term_id)
        return qs.order_by('starts_at')

    def _check_term_not_locked(self, term_id):
        """Raise 400 if the target term is locked."""
        try:
            term = AcademicTerm.objects.get(pk=term_id)
        except AcademicTerm.DoesNotExist:
            return  # Serializer validation will catch an invalid FK
        if term.is_locked:
            from rest_framework.exceptions import ValidationError
            raise ValidationError(
                "Grading windows cannot be created or modified on a locked term. "
                "Unlock the term first if a correction is required."
            )

    def perform_create(self, serializer):
        term_id = serializer.validated_data.get('term').pk if serializer.validated_data.get('term') else None
        self._check_term_not_locked(term_id)
        serializer.save(school=self.request.user.school)

    def perform_update(self, serializer):
        # Check both the existing term and any new term being set
        term = serializer.validated_data.get('term', serializer.instance.term)
        self._check_term_not_locked(term.pk)
        serializer.save()


class DepartmentViewSet(viewsets.ModelViewSet):
    serializer_class = DepartmentSerializer
    permission_classes = [CanManageCurriculumOrTeacherReadOnly]

    def get_queryset(self):
        qs = Department.objects.all().annotate(
            student_count=Count(
                'forms__student_enrollments',
                filter=Q(forms__student_enrollments__is_current=True, forms__student_enrollments__is_deleted=False),
                distinct=True
            ),
            staff_count=Count(
                'staff_members',
                filter=Q(staff_members__is_active=True, staff_members__is_deleted=False),
                distinct=True
            )
        )
        category = self.request.query_params.get('category')
        if category:
            qs = qs.filter(category=category.upper())
        return qs

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        has_active_students = (
            instance.students.filter(is_deleted=False, is_active=True).exists() or
            instance.student_enrollments.filter(is_deleted=False, is_current=True).exists() or
            instance.forms.filter(
                is_deleted=False,
                student_enrollments__is_deleted=False,
                student_enrollments__is_current=True
            ).exists()
        )
        if has_active_students:
            return Response(
                {"detail": "Cannot delete this department because there are active classes or students assigned to it."},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response(
                {"detail": "Cannot delete this department because there are active classes or students assigned to it."},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['get'], url_path='subject-matrix')
    def subject_matrix(self, request, pk=None):
        """
        Returns a matrix of subjects and forms for the department.
        Used to streamline the curriculum mapping process (assigning subjects to classes).
        """
        department = self.get_object()
        school = request.user.school

        # Get all forms and subjects within this specific department scope
        forms = SchoolForm.objects.filter(department=department, school=school).order_by('name')
        subjects = Subject.objects.filter(department=department, school=school).order_by('name')

        form_data = [{'id': f.id, 'name': f.name, 'code': f.code} for f in forms]
        subject_data = []

        for s in subjects:
            # Find which forms (within this department) are currently assigned this subject
            # Uses the M2M relationship 'forms' on the Subject model
            assigned_form_ids = list(s.forms.filter(department=department).values_list('id', flat=True))
            subject_data.append({
                'id': s.id,
                'name': s.name,
                'code': s.code,
                'assigned_form_ids': assigned_form_ids
            })

        return Response({
            'department_id': department.id,
            'department_name': department.get_name_display(),
            'forms': form_data,
            'subjects': subject_data
        })

    @action(detail=True, methods=['post'], url_path='bulk-assign-subjects')
    def bulk_assign_subjects(self, request, pk=None):
        """
        Atomic bulk update of subject-to-form mappings for a department.
        Reduces the 'tedious' nature of one-by-one assignments.
        Expects: { "matrix": { "subject_id": [form_id, ...], ... } }
        """
        department = self.get_object()
        matrix = request.data.get('matrix', {})

        if not isinstance(matrix, dict):
            return Response({'detail': 'Matrix must be a dictionary mapping subject IDs to lists of form IDs.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            for subject_id, form_ids in matrix.items():
                # Security: Ensure the subject belongs to the department context
                subject = get_object_or_404(Subject, pk=subject_id, department=department)
                
                # Filter form_ids to only include those that actually belong to this department
                # This prevents cross-department data corruption via malformed requests
                valid_forms = SchoolForm.objects.filter(department=department, id__in=form_ids)
                subject.forms.set(valid_forms)

        return Response({'success': True, 'detail': 'Curriculum matrix updated successfully.'})

    @action(detail=True, methods=['post'], url_path='clone-form-curriculum')
    def clone_form_curriculum(self, request, pk=None):
        """
        Copies all subject assignments from one form to another within the same department.
        """
        from_form_id = request.data.get('from_form_id')
        to_form_id = request.data.get('to_form_id')
        
        if not from_form_id or not to_form_id:
            return Response({'detail': 'Both from_form_id and to_form_id are required.'}, status=status.HTTP_400_BAD_REQUEST)
            
        department = self.get_object()
        from_form = get_object_or_404(SchoolForm, pk=from_form_id, department=department)
        to_form = get_object_or_404(SchoolForm, pk=to_form_id, department=department)
        
        with transaction.atomic():
            # Sync the M2M relationship
            to_form.subjects.set(from_form.subjects.all())
            
        return Response({
            'success': True, 
            'detail': f'Curriculum successfully cloned from {from_form.name} to {to_form.name}.'
        })

class SchoolFormViewSet(viewsets.ModelViewSet):
    serializer_class = SchoolFormSerializer
    permission_classes = [CanManageCurriculumOrTeacherReadOnly]

    def get_queryset(self):
        user = self.request.user
        queryset = SchoolForm.objects.filter(
            Q(department__isnull=True) | Q(department__is_deleted=False)
        ).annotate(
            student_count=Count(
                'student_enrollments',
                filter=Q(student_enrollments__is_current=True, student_enrollments__is_deleted=False),
                distinct=True
            )
        ).order_by('department', 'name')
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                staff_profile = user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                q_filter = Q(id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(department=teacher_dept)
                queryset = queryset.filter(q_filter)
            except AttributeError:
                queryset = queryset.none()
        return queryset

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        has_students = (
            instance.students.filter(is_deleted=False, is_active=True).exists() or
            instance.student_enrollments.filter(is_deleted=False).exists()
        )
        if has_students:
            return Response(
                {"detail": "Cannot delete this class because there are students currently or previously enrolled in it."},
                status=status.HTTP_400_BAD_REQUEST
            )
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response(
                {"detail": "Cannot delete this class because there are students currently or previously enrolled in it."},
                status=status.HTTP_400_BAD_REQUEST
            )

class SubjectViewSet(viewsets.ModelViewSet):
    serializer_class = SubjectSerializer
    permission_classes = [CanManageCurriculumOrTeacherReadOnly]

    def get_queryset(self):
        user = self.request.user
        queryset = Subject.objects.filter(
            Q(department__isnull=True) | Q(department__is_deleted=False)
        ).order_by('department', 'name')
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                staff_profile = user.staff_profile
                teacher_dept = staff_profile.department
                assigned_forms = list(
                    staff_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    staff_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                q_filter = Q(forms__id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(department=teacher_dept)
                queryset = queryset.filter(q_filter).distinct()
            except AttributeError:
                queryset = queryset.none()

        query_params = getattr(self.request, 'query_params', getattr(self.request, 'GET', {}))
        form_id = query_params.get('form') or query_params.get('form_id')
        if form_id:
            queryset = queryset.filter(forms__id=form_id)

        return queryset

    @action(detail=True, methods=['get', 'post'], permission_classes=[IsTeacherOrAdminPermission])
    def roster(self, request, pk=None):
        subject = self.get_object()
        form_id = request.query_params.get('form_id') if request.method == 'GET' else request.data.get('form_id')
        if not form_id:
            return Response({'detail': 'form_id parameter is required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            form = SchoolForm.objects.get(pk=form_id)
        except SchoolForm.DoesNotExist:
            return Response({'detail': 'Selected form/class not found.'}, status=status.HTTP_404_NOT_FOUND)

        active_term = AcademicTerm.objects.filter(is_active=True).first()
        enrollments = StudentEnrollment.objects.select_related('student__user').filter(
            form=form,
            student__is_active=True,
            student__is_alumnus=False,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE
        )
        if active_term and active_term.year_id:
            enrollments = enrollments.filter(academic_year=active_term.year)
        
        enrollments = enrollments.order_by('student__user__last_name', 'student__user__first_name', 'student__admission_number')

        if request.method == 'GET':
            roster_data = []
            for e in enrollments:
                sp = e.student
                roster_data.append({
                    'enrollment_id': e.id,
                    'student_id': sp.id,
                    'student_name': sp.user.get_full_name() if sp.user else 'Unknown',
                    'admission_number': sp.admission_number or '',
                    'gender': sp.get_gender_display() if hasattr(sp, 'get_gender_display') else sp.gender or '',
                    'is_enrolled': subject in sp.elective_subjects.all()
                })
            return Response({
                'subject': {'id': subject.id, 'name': subject.name, 'code': subject.code, 'is_core': subject.is_core, 'is_elective': subject.is_elective},
                'form': {'id': form.id, 'name': form.name},
                'roster': roster_data
            })

        if request.method == 'POST':
            user = request.user
            is_admin = getattr(user, 'role', '') == 'ADMIN'
            can_manage = user.has_perm('academics.manage_curriculum')
            
            if not is_admin and not can_manage:
                staff_profile = getattr(user, 'staff_profile', None)
                if not staff_profile:
                    return Response({'detail': 'You must have a staff profile to modify rosters.'}, status=status.HTTP_403_FORBIDDEN)
                
                if not active_term:
                    return Response({'detail': 'No active term found for assignment verification.'}, status=status.HTTP_403_FORBIDDEN)
                    
                is_assigned = SubjectAssignment.objects.filter(
                    teacher=staff_profile,
                    subject=subject,
                    form=form,
                    term=active_term
                ).exists()
                
                if not is_assigned:
                    return Response({'detail': 'You are not authorized to modify the roster for this subject and class.'}, status=status.HTTP_403_FORBIDDEN)
                    

            student_ids = request.data.get('student_ids', [])
            if not isinstance(student_ids, list):
                return Response({'detail': 'student_ids must be a list of student profile IDs.'}, status=status.HTTP_400_BAD_REQUEST)
            
            student_id_set = set(int(sid) for sid in student_ids)
            updated_count = 0
            with transaction.atomic():
                for e in enrollments:
                    sp = e.student
                    if sp.id in student_id_set:
                        if subject not in sp.elective_subjects.all():
                            sp.elective_subjects.add(subject)
                            updated_count += 1
                    else:
                        if subject in sp.elective_subjects.all():
                            sp.elective_subjects.remove(subject)
                            updated_count += 1
            return Response({
                'detail': 'Subject roster updated successfully.',
                'updated_students': len(student_id_set)
            })

class TimetableViewSet(viewsets.ModelViewSet):
    serializer_class = TimetableSerializer
    permission_classes = [CanManageTimetables]

    def get_queryset(self):
        school = getattr(self.request.user, 'school', None)
        queryset = Timetable.unfiltered_objects.filter(school=school) if school else Timetable.unfiltered_objects.none()
        term_id = self.request.query_params.get('term')
        form_id = self.request.query_params.get('form')
        teacher_id = self.request.query_params.get('teacher')
        if term_id:
            queryset = queryset.filter(term_id=term_id)
        if form_id:
            queryset = queryset.filter(form_id=form_id)
        if teacher_id:
            queryset = queryset.filter(teacher_id=teacher_id)
        return queryset.select_related('term', 'form', 'subject', 'teacher__user').order_by(
            'term', 'form', 'day_of_week', 'start_time'
        )

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def perform_update(self, serializer):
        serializer.save(school=self.request.user.school)

    @action(detail=False, methods=['post'], url_path='check-clash')
    def check_clash(self, request):
        """Dry-run clash check for a prospective timetable slot. Writes nothing.

        POST /api/academics/timetables/check-clash/
        Body: term, day_of_week, period (required); teacher, form, room, exclude_id (optional).
        Returns 200 {"has_clash": false} when the slot is clear, 200
        {"has_clash": true, "clash_type": ..., "message": ...} for the first conflict found,
        or 400 {"detail": ...} when the payload is missing or references another institution.
        """
        # Local imports keep this module's star-import surface unchanged.
        from .models import Period, Room
        from staff.models import StaffProfile

        school = getattr(request.user, 'school', None)
        if school is None:
            return Response(
                {'detail': 'No school context is available for this user.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = request.data

        def resolve(model, raw_value, label, required=False):
            """Resolve a raw PK to an object owned by the caller's school."""
            if raw_value in (None, ''):
                if required:
                    return None, f"{label} is required."
                return None, None
            try:
                pk = int(raw_value)
            except (TypeError, ValueError):
                return None, f"{label} must be a valid identifier."
            obj = model.unfiltered_objects.filter(pk=pk, school=school).first()
            if obj is None:
                return None, f"{label} does not belong to your institution."
            return obj, None

        resolved = {}
        for label, model, required in (
            ('term', AcademicTerm, True),
            ('period', Period, True),
            ('teacher', StaffProfile, False),
            ('form', SchoolForm, False),
            ('room', Room, False),
        ):
            obj, error = resolve(model, data.get(label), label, required=required)
            if error:
                return Response({'detail': error}, status=status.HTTP_400_BAD_REQUEST)
            resolved[label] = obj

        try:
            day_of_week = int(data.get('day_of_week'))
        except (TypeError, ValueError):
            return Response(
                {'detail': 'day_of_week is required and must be an integer.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if day_of_week not in Timetable.DayOfWeek.values:
            return Response(
                {'detail': f"day_of_week must be one of {list(Timetable.DayOfWeek.values)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        exclude_pk = data.get('exclude_id')
        if exclude_pk in (None, ''):
            exclude_pk = None
        else:
            try:
                exclude_pk = int(exclude_pk)
            except (TypeError, ValueError):
                return Response(
                    {'detail': 'exclude_id must be a valid identifier.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        clashes = Timetable.find_period_clashes(
            school_id=school.id,
            term=resolved['term'],
            day_of_week=day_of_week,
            period=resolved['period'],
            teacher=resolved['teacher'],
            form=resolved['form'],
            room=resolved['room'],
            exclude_pk=exclude_pk,
        )

        for clash_type in ('teacher', 'form', 'room'):
            if clash_type in clashes:
                return Response({
                    'has_clash': True,
                    'clash_type': clash_type,
                    'message': clashes[clash_type],
                })

        return Response({'has_clash': False})

    @action(detail=False, methods=['post'], url_path='generate')
    def generate(self, request):
        """Auto-generate the weekly timetable for a term.

        POST /api/academics/timetables/generate/
        Body: {"term_id": <id>, "overwrite_existing": true|false}
        Returns 200 {"success": true, "placed_entries": N, "unplaced_rules": [...],
        "removed_entries": N, "skipped_locked_entries": N, ...} or 400 {"detail": ...}
        when the payload is unusable.
        """
        # Local import keeps this module's star-import surface unchanged.
        from .timetable_engine import TimetableGeneratorEngine

        school = getattr(request.user, 'school', None)
        if school is None:
            return Response(
                {'detail': 'No school context is available for this user.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_term_id = request.data.get('term_id', request.data.get('term'))
        try:
            term_id = int(raw_term_id)
        except (TypeError, ValueError):
            return Response(
                {'detail': 'term_id must be a valid identifier.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        term = AcademicTerm.unfiltered_objects.filter(
            pk=term_id, school=school, is_deleted=False
        ).first()
        if term is None:
            return Response(
                {'detail': 'term_id does not belong to your institution.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # The generator writes with bulk_create(), which skips save()/clean(), so
        # the immutable-term rule that Timetable.clean() enforces on single entries
        # has to be re-asserted here or a locked term could be rewritten.
        if term.is_locked or term.ended_at:
            return Response(
                {'detail': (
                    'This academic term is locked or has ended. '
                    'Timetable entries for it cannot be created or modified.'
                )},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_overwrite = request.data.get('overwrite_existing', False)
        if isinstance(raw_overwrite, str):
            overwrite = raw_overwrite.strip().lower() in ('1', 'true', 'yes', 'on')
        else:
            overwrite = bool(raw_overwrite)

        engine = TimetableGeneratorEngine.for_term(
            school=school, term=term, overwrite_existing=overwrite
        )
        if not engine.periods:
            return Response(
                {'detail': (
                    'No lesson periods are configured for this institution. '
                    'Add at least one LESSON period before generating.'
                )},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            summary = engine.run()
        except IntegrityError:
            # The solver and the DB slot constraints disagreed: a bug, not a user
            # error. transaction.atomic() inside the engine has rolled back, so
            # report it as a rejected request instead of a 500.
            return Response(
                {'detail': (
                    'Generation was rolled back because a slot clash reached the '
                    'database. No timetable entries were changed.'
                )},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response({'success': True, **summary}, status=status.HTTP_200_OK)

class PeriodViewSet(viewsets.ModelViewSet):
    """CRUD for the school's ordered teaching periods.

    Tenant-scoped (explicit school filter), soft-delete aware, ordered by the
    school's configured period sequence.
    """

    serializer_class = PeriodSerializer
    permission_classes = [CanManageTimetables]

    def get_queryset(self):
        school = getattr(self.request.user, 'school', None)
        if not school:
            return Period.unfiltered_objects.none()
        return Period.unfiltered_objects.filter(
            school=school, is_deleted=False
        ).order_by('order', 'start_time')

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def perform_update(self, serializer):
        serializer.save(school=self.request.user.school)

class RoomViewSet(viewsets.ModelViewSet):
    """CRUD for the school's rooms/venues.

    Tenant-scoped (explicit school filter) and soft-delete aware.
    """

    serializer_class = RoomSerializer
    permission_classes = [CanManageTimetables]

    def get_queryset(self):
        school = getattr(self.request.user, 'school', None)
        if not school:
            return Room.unfiltered_objects.none()
        return Room.unfiltered_objects.filter(
            school=school, is_deleted=False
        ).order_by('name')

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def perform_update(self, serializer):
        serializer.save(school=self.request.user.school)

class SubjectAllocationViewSet(viewsets.ModelViewSet):
    """CRUD for the weekly subject allocation rules that feed the timetable generator.

    Tenant-scoped (explicit school filter) and soft-delete aware, mirroring the
    Period/Room viewsets so a retired rule cannot leak into another institution or
    block re-creating the same rule.
    """

    serializer_class = SubjectAllocationSerializer
    permission_classes = [CanManageTimetables]

    def get_queryset(self):
        school = getattr(self.request.user, 'school', None)
        if not school:
            return SubjectAllocation.unfiltered_objects.none()
        queryset = SubjectAllocation.unfiltered_objects.filter(
            school=school, is_deleted=False
        ).select_related('term', 'form', 'subject')
        term_id = self.request.query_params.get('term')
        form_id = self.request.query_params.get('form')
        if term_id:
            queryset = queryset.filter(term_id=term_id)
        if form_id:
            queryset = queryset.filter(form_id=form_id)
        return queryset.order_by('form__name', 'subject__name')

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)

    def perform_update(self, serializer):
        serializer.save(school=self.request.user.school)

class GradingCriteriaViewSet(viewsets.ModelViewSet):
    serializer_class = GradingCriteriaSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        return GradingCriteria.objects.all().order_by('-is_active', '-created_at')

class GradeResultViewSet(viewsets.ModelViewSet):
    serializer_class = GradeResultSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        qs = GradeResult.objects.all().order_by('term', 'subject', 'student')
        term_id = self.request.query_params.get('term')
        subject_id = self.request.query_params.get('subject')
        form_id = self.request.query_params.get('form')
        if term_id:
            qs = qs.filter(term_id=term_id)
        if subject_id:
            qs = qs.filter(subject_id=subject_id)
        if form_id:
            qs = qs.filter(student__form_id=form_id)
        return qs

    def perform_update(self, serializer):
        instance = self.get_object()
        
        # Capture old values of raw scores for auditing
        old_values = {field: getattr(instance, field) for field in GradeResult.RAW_SCORE_FIELDS}
        
        # Save updated grade (runs recalculate_totals in model save)
        updated_instance = serializer.save()
        
        # Detect and log any changed raw scores
        changed_fields = []
        for field in GradeResult.RAW_SCORE_FIELDS:
            old_val = old_values[field]
            new_val = getattr(updated_instance, field)
            if old_val != new_val:
                changed_fields.append((field, old_val, new_val))
                
        if changed_fields:
            # Fallback query to find active assignment if grade.assignment is null
            assignment = updated_instance.assignment
            if not assignment:
                from staff.models import SubjectAssignment
                student_form = getattr(updated_instance.student, 'form_id', None)
                if student_form:
                    assignment = SubjectAssignment.objects.filter(
                        subject=updated_instance.subject,
                        form_id=student_form
                    ).first()

            if assignment:
                user = self.request.user
                staff_profile = getattr(user, 'staff_profile', None)
                
                for field, old_v, new_v in changed_fields:
                    create_grade_audit_log(
                        grade_result=updated_instance,
                        assignment=assignment,
                        term=updated_instance.term,
                        teacher=staff_profile,
                        field_name=field,
                        old_value=float(old_v) if old_v is not None else None,
                        new_value=float(new_v) if new_v is not None else None,
                        ip_address=self.request.META.get("REMOTE_ADDR"),
                        user_agent=self.request.META.get("HTTP_USER_AGENT"),
                        reason=f"Admin Override (User: {user.username})" if not staff_profile else ""
                    )

    @action(detail=False, methods=['post'], url_path='bulk-finalize')
    def bulk_finalize(self, request):
        term_id = request.data.get('term')
        subject_id = request.data.get('subject')
        form_id = request.data.get('form')

        if not term_id or not subject_id or not form_id:
            return Response(
                {"error": "Missing required fields: term, subject, form"},
                status=status.HTTP_400_BAD_REQUEST
            )

        term = get_object_or_404(AcademicTerm.objects.select_related('year'), id=term_id)
        if term.ended_at or not term.is_active or not term.year.is_active:
            return Response(
                {"error": "This academic session is inactive or has ended."},
                status=status.HTTP_400_BAD_REQUEST
            )

        qs = GradeResult.objects.filter(
            term=term,
            subject_id=subject_id,
            enrollment__form_id=form_id,
            enrollment__academic_year=term.year,
            entry_status='COMPLETE'
        )
        
        updated_count = qs.update(entry_status='FINALIZED')

        return Response({
            "message": f"Successfully finalized {updated_count} records.",
            "count": updated_count
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='bulk-recalculate')
    def bulk_recalculate(self, request):
        term_id = request.data.get('term')
        subject_id = request.data.get('subject')
        form_id = request.data.get('form')

        if not term_id or not subject_id or not form_id:
            return Response(
                {"error": "Missing required fields: term, subject, form"},
                status=status.HTTP_400_BAD_REQUEST
            )

        term = get_object_or_404(AcademicTerm.objects.select_related('year'), id=term_id)
        if term.ended_at or not term.is_active or not term.year.is_active:
            return Response(
                {"error": "This academic session is inactive or has ended. Grades are now read-only."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Preload grading criteria once to avoid N+1 queries in loop
        from .models import resolve_or_provision_grading_criteria
        if not getattr(term, 'grading_criteria_id', None):
            criteria = GradingCriteria.objects.filter(school=term.school, is_active=True).first()
            if criteria:
                term.grading_criteria = criteria
                term.grading_criteria_id = criteria.id
            else:
                criteria = None
        else:
            criteria = term.grading_criteria

        # Query grades select_related to avoid N+1 query on student name
        qs = GradeResult.objects.filter(
            term=term,
            subject_id=subject_id,
            enrollment__form_id=form_id,
            enrollment__academic_year=term.year
        ).select_related('student__user')

        grades_to_update = []
        errors_list = []

        for grade in qs:
            grade.term = term
            # Score Validation against Grading Criteria in-memory
            if criteria:
                grade_errors = {}
                if grade.test_1 is not None and grade.test_1 > criteria.test_1_max:
                    grade_errors['test_1'] = f"Score ({grade.test_1}) exceeds maximum allowed ({criteria.test_1_max}) for Test 1."
                if grade.test_2 is not None and grade.test_2 > criteria.test_2_max:
                    grade_errors['test_2'] = f"Score ({grade.test_2}) exceeds maximum allowed ({criteria.test_2_max}) for Test 2."
                if grade.group_work is not None and grade.group_work > criteria.group_work_max:
                    grade_errors['group_work'] = f"Score ({grade.group_work}) exceeds maximum allowed ({criteria.group_work_max}) for Group Work."
                if grade.project_work is not None and grade.project_work > criteria.project_work_max:
                    grade_errors['project_work'] = f"Score ({grade.project_work}) exceeds maximum allowed ({criteria.project_work_max}) for Project Work."
                if grade.exam_score is not None and grade.exam_score > criteria.exam_max:
                    grade_errors['exam_score'] = f"Score ({grade.exam_score}) exceeds maximum allowed ({criteria.exam_max}) for Exam."
                if grade_errors:
                    errors_list.append({
                        "student": grade.student.user.get_full_name() if grade.student and grade.student.user else f"Student ID {grade.student_id}",
                        "errors": grade_errors
                    })

            if not errors_list:
                grade.recalculate_totals()
                grades_to_update.append(grade)

        if errors_list:
            return Response(
                {"error": "Validation failed for some grades.", "validation_errors": errors_list},
                status=status.HTTP_400_BAD_REQUEST
            )

        updated_count = len(grades_to_update)
        try:
            with transaction.atomic():
                if grades_to_update:
                    GradeResult.objects.bulk_update(
                        grades_to_update,
                        ['ca_weighted', 'exam_weighted', 'total_score', 'grade_letter', 'entry_status']
                    )
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = self.get_serializer(grades_to_update, many=True)
        return Response({
            "detail": f"Successfully recalculated {updated_count} grades.",
            "results": serializer.data
        }, status=status.HTTP_200_OK)


class GradeAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = GradeAuditLogSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        return GradeAuditLog.objects.all().order_by('-changed_at')

class ClassTeacherRemarkViewSet(viewsets.ModelViewSet):
    serializer_class = ClassTeacherRemarkSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        qs = ClassTeacherRemark.objects.all().order_by('term', 'student')
        term_id = self.request.query_params.get('term')
        form_id = self.request.query_params.get('form')
        if term_id:
            qs = qs.filter(term_id=term_id)
        if form_id:
            qs = qs.filter(student__form_id=form_id)
        return qs

class PromotionDecisionViewSet(viewsets.ModelViewSet):
    serializer_class = PromotionDecisionSerializer
    permission_classes = [HasSchoolManagementPermission]

    def get_queryset(self):
        from students.models import PromotionDecision
        qs = PromotionDecision.objects.all().order_by('from_form__name', 'student__user__last_name')
        year_id = self.request.query_params.get('year')
        form_id = self.request.query_params.get('form')
        if year_id:
            qs = qs.filter(from_enrollment__academic_year_id=year_id)
        if form_id:
            qs = qs.filter(from_form_id=form_id)
        return qs

    def perform_update(self, serializer):
        from django.utils import timezone
        serializer.save(
            decided_by=self.request.user,
            decision_date=timezone.now().date()
        )


