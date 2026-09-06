from .view_common import *

class OnboardingViewSet(viewsets.ViewSet):
    permission_classes = [HasSchoolManagementPermission]

    def get_permissions(self):
        if self.action in ['status', 'list']:
            return [IsAuthenticated()]
        return super().get_permissions()

    def _get_school(self, request):
        school_id = get_current_school_id() or getattr(request.user, 'school_id', None)
        if not school_id:
            return None
        from accounts.models import School
        return School.objects.get(id=school_id)

    def list(self, request):
        """Default list action acts as an alias to the status endpoint."""
        return self.status(request)

    @action(detail=False, methods=['get'])
    def status(self, request):
        school = self._get_school(request)
        if not school:
             return Response({'detail': 'Institutional context missing.'}, status=400)
        
        # 1. Component Health Checks (Checklist)
        has_identity = bool(school.motto) # Branding exists. Logo is recommended but not mandatory for dashboard access.
        has_year = AcademicYear.unfiltered_objects.filter(school=school, is_active=True).exists()
        has_term = AcademicTerm.unfiltered_objects.filter(year__school=school, is_active=True).exists()
        
        has_depts = Department.unfiltered_objects.filter(school=school).exists()
        has_forms = SchoolForm.unfiltered_objects.filter(school=school).exists()
        has_subjects = Subject.unfiltered_objects.filter(school=school).exists()
        
        # 2. Population & Operational Metrics
        count_students = User.objects.filter(school=school, role='STUDENT').count()
        count_teachers = User.objects.filter(school=school, role='STAFF').count()
        
        has_subject_assign = SubjectAssignment.objects.filter(school=school).exists()
        has_form_assign = FormAssignment.objects.filter(school=school).exists()
        
        # Finance checks disabled (Finance module removed)
        has_fee_cats = True
        has_fee_structs = True
        has_grading = GradingCriteria.objects.filter(school=school).exists()
        has_enrollments = StudentEnrollment.objects.filter(student__school=school).exists()
        has_hods = Department.unfiltered_objects.filter(school=school, head_of_department__isnull=False).exists()
        
        # 3. Granular Roadmap Synthesis
        roadmap = {
            'id_ready': has_identity,
            'logo_ready': bool(school.logo),
            'contact_ready': bool(school.phone_number or school.contact_email),
            'year_ready': has_year,
            'term_ready': has_term,
            'depts_ready': has_depts,
            'forms_ready': has_forms,
            'subjects_ready': has_subjects,
            'staff_ready': count_teachers > 0,
            
            # Advanced Configurations
            'tutors_ready': has_form_assign,
            'hods_ready': has_hods,
            'grading_ready': has_grading,
            'assignments_ready': has_subject_assign,
            'fee_cats_ready': has_fee_cats,
            'fee_structs_ready': has_fee_structs,
            'students_ready': count_students > 0,
            'enrollment_ready': has_enrollments,
            
            # Aggregates
            'identity_ready': has_identity,
            'temporal_ready': bool(has_year and has_term),
            'structural_ready': bool(has_depts and has_forms),
            'curriculum_ready': has_subjects,
            'population_ready': count_students > 0
        }
        
        # Structural components (depts/forms) are recommended but no longer mandatory 
        # for entering the command center if the user chose manual configuration.
        setup_complete = all([has_identity, has_year, has_term])
        
        # 4. Temporal Context Extraction
        active_year = AcademicYear.unfiltered_objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.unfiltered_objects.filter(year__school=school, is_active=True).first()
        
        return Response({
            'setup_complete': setup_complete,
            'roadmap': roadmap,
            'counts': {
                'total_students': count_students,
                'total_teachers': count_teachers,
                'total_forms': SchoolForm.objects.filter(school=school).count()
            },
            'checklist': {
                'identity': has_identity,
                'academic_year': has_year,
                'academic_term': has_term,
                'structure': bool(has_depts and has_forms)
            },
            'school_details': {
                'name': school.name,
                'motto': school.motto,
                'tagline': school.tagline,
                'phone_number': school.phone_number,
                'contact_email': school.contact_email,
                'address': school.address,
                'logo': school.logo.url if school.logo else None,
                'is_advanced_finance_enabled': school.is_advanced_finance_enabled,
                'primary_color': school.primary_color,
                'secondary_color': school.secondary_color,
                'results_withholding_threshold': float(school.results_withholding_threshold)
            },
            'temporal_details': {
                'year_id': active_year.id if active_year else None,
                'year_label': active_year.year if active_year else None,
                'year_start': active_year.starts_at if active_year else None,
                'term_id': active_term.id if active_term else None,
                'term_label': active_term.get_term_display() if active_term else None,
                'term_enum': active_term.term if active_term else 'FIRST_TERM',
                'term_end': active_term.ends_on if active_term else None,
            }
        })

    @action(detail=False, methods=['post'])
    def setup(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        with transaction.atomic():
            # 1. Identity
            school.motto = request.data.get('motto', school.motto)
            school.phone_number = request.data.get('phone', school.phone_number)
            school.contact_email = request.data.get('email', school.contact_email)
            school.address = request.data.get('address', school.address)
            school.save()

            # 2. Temporal Infrastructure
            year_val = request.data.get('academic_year')
            if year_val:
                # Normalize year label
                year_val = AcademicYear.normalize_year_label(year_val)
                year_obj, _ = AcademicYear.unfiltered_objects.update_or_create(
                    school=school, year=year_val,
                    defaults={
                        'is_active': True,
                        'year_status': 'ACTIVE',
                        'starts_at': AcademicYear.infer_start_date(year_val)
                    }
                )
                
                term_val = request.data.get('academic_term')
                if term_val:
                    AcademicTerm.unfiltered_objects.update_or_create(
                        year=year_obj, term=term_val,
                        defaults={
                            'is_active': True,
                            'school': school
                        }
                    )

            # 3. Anchor Admin User
            if not request.user.school:
                request.user.school = school
                request.user.save()

        return Response({'success': True, 'detail': 'Institutional configuration synchronized.'})

    @action(detail=False, methods=['post'])
    def bypass(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        # Requirement: At least one academic year and term must exist
        # We check unfiltered_objects to see if ANY exist (even inactive ones)
        has_year = AcademicYear.unfiltered_objects.filter(school=school).exists()
        has_term = AcademicTerm.unfiltered_objects.filter(year__school=school).exists()

        if not has_year or not has_term:
            return Response({
                'success': False, 
                'detail': 'Bypass requires at least one Academic Year and Term to be defined in the system.'
            }, status=400)

        # Self-Healing: If records exist but none are active, activate the most recent ones
        if not AcademicYear.objects.filter(school=school, is_active=True).exists():
            latest_year = AcademicYear.unfiltered_objects.filter(school=school).order_by('-year').first()
            if latest_year:
                latest_year.is_active = True
                latest_year.year_status = 'ACTIVE'
                latest_year.save()
        
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        if active_year and not AcademicTerm.objects.filter(year=active_year, is_active=True).exists():
            latest_term = AcademicTerm.unfiltered_objects.filter(year=active_year).order_by('-id').first()
            if latest_term:
                latest_term.is_active = True
                latest_term.save()

        # Self-Healing: Fill in minimum required gaps
        # 1. Identity
        if not school.motto:
            school.motto = "Knowledge is Power"
            school.save()
        
        # 2. Ensure superuser is anchored
        if not request.user.school:
            request.user.school = school
            request.user.save()

        return Response({'success': True, 'detail': 'Institutional control resumed. Onboarding bypassed.'})

    @action(detail=False, methods=['post'])
    def update_identity(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        school.name = request.data.get('name', school.name)
        school.motto = request.data.get('motto', school.motto)
        school.tagline = request.data.get('tagline', school.tagline)
        school.primary_color = request.data.get('primary_color', school.primary_color)
        school.secondary_color = request.data.get('secondary_color', school.secondary_color)
        school.phone_number = request.data.get('phone_number', school.phone_number)
        school.contact_email = request.data.get('contact_email', school.contact_email)
        school.address = request.data.get('address', school.address)
        school.results_withholding_threshold = request.data.get('results_withholding_threshold', school.results_withholding_threshold)
        
        if 'logo' in request.FILES:
            school.logo = request.FILES['logo']
            
        school.save()

        # Self-Healing: If the admin user is not linked to this school yet, anchor them now
        if not request.user.school:
            print(f"AUTO-HEALING: Anchoring user {request.user.username} to school {school.name}")
            request.user.school = school
            request.user.save()

        return Response({
            'success': True,
            'school_details': {
                'name': school.name,
                'motto': school.motto,
                'tagline': school.tagline,
                'phone_number': school.phone_number,
                'contact_email': school.contact_email,
                'address': school.address,
                'logo': school.logo.url if school.logo else None,
                'is_advanced_finance_enabled': school.is_advanced_finance_enabled,
                'primary_color': school.primary_color,
                'secondary_color': school.secondary_color,
                'results_withholding_threshold': float(school.results_withholding_threshold)
            }
        })

    @action(detail=False, methods=['post'])
    def apply_template(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'No school associated with this administrator.'}, status=400)
            
        from .seed_data import apply_ges_template
        print(f"Applying template for: {school.name} (ID: {school.id})")
        success, message = apply_ges_template(school)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'])
    def sync_assignments(self, request):
        """
        Clones teacher-subject and teacher-form assignments from the previous session 
        to the currently active one.
        """
        school = self._get_school(request)
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(year=active_year, is_active=True).first()

        if not active_term:
            return Response({'detail': 'No active term found to sync into.'}, status=400)

        # 1. Identify Source Term
        source_term = None
        term_order = ['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM']
        
        try:
            curr_idx = term_order.index(active_term.term)
            if curr_idx > 0:
                # Same Year, previous term
                source_term = AcademicTerm.unfiltered_objects.filter(
                    year=active_year, 
                    term=term_order[curr_idx - 1]
                ).first()
            else:
                # New Year, find Third Term of previous year
                prev_year = AcademicYear.unfiltered_objects.filter(
                    school=school, 
                    year__lt=active_year.year
                ).order_by('-year').first()
                if prev_year:
                    source_term = AcademicTerm.unfiltered_objects.filter(
                        year=prev_year, 
                        term='THIRD_TERM'
                    ).first()
        except ValueError:
            pass

        if not source_term:
            return Response({'detail': 'No previous academic session found to synchronize from.'}, status=404)

        from staff.models import SubjectAssignment, FormAssignment
        
        counts = {'subjects': 0, 'classes': 0}
        
        with transaction.atomic():
            # 2. Sync Subject Assignments
            prev_subject_assignments = SubjectAssignment.objects.filter(term=source_term)
            for sa in prev_subject_assignments:
                # Check for existing to avoid duplicates
                if not SubjectAssignment.objects.filter(term=active_term, subject=sa.subject, form=sa.form).exists():
                    SubjectAssignment.objects.create(
                        school=school,
                        teacher=sa.teacher,
                        subject=sa.subject,
                        form=sa.form,
                        term=active_term
                    )
                    counts['subjects'] += 1

            # 3. Sync Form Assignments (Tutors)
            prev_form_assignments = FormAssignment.objects.filter(term=source_term, is_active=True)
            for fa in prev_form_assignments:
                if not FormAssignment.objects.filter(term=active_term, form=fa.form, is_active=True).exists():
                    FormAssignment.objects.create(
                        school=school,
                        teacher=fa.teacher,
                        form=fa.form,
                        term=active_term,
                        is_active=True
                    )
                    counts['classes'] += 1

        return Response({
            'success': True, 
            'detail': f"Synchronization complete. Carried forward {counts['subjects']} subject assignments and {counts['classes']} class tutors from {source_term}.",
            'counts': counts
        })

