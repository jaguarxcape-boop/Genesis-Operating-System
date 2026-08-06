from .view_common import *

class AcademicLifecycleViewSet(viewsets.ViewSet):
    permission_classes = [HasSchoolManagementPermission]

    TERM_ORDER = ['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM']

    @action(detail=False, methods=['get'], url_path='status')
    def lifecycle_status(self, request):
        """
        GET /api/academics/lifecycle/status/
        Returns a full snapshot of the academic lifecycle for the End Cycle dashboard.
        Survives post-seal state by returning both active and last-sealed terms.
        """
        school = request.user.school
        if not school:
            return Response({'detail': 'No school context.'}, status=400)

        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(year__school=school, is_active=True).first()

        # Gather all terms for the active year (including sealed ones)
        year_terms = []
        last_sealed_term = None
        next_term_options = []

        if active_year:
            all_terms = AcademicTerm.unfiltered_objects.filter(year=active_year).order_by('id')
            for t in all_terms:
                year_terms.append({
                    'id': t.id,
                    'term': t.term,
                    'term_display': t.get_term_display(),
                    'is_active': t.is_active,
                    'is_locked': t.is_locked,
                    'starts_on': t.starts_on,
                    'ends_on': t.ends_on,
                    'ended_at': t.ended_at,
                    'results_released': t.results_released,
                    'report_cards_released': t.report_cards_released,
                })

            # Last sealed term = most recently locked term for this year
            last_sealed = all_terms.filter(is_locked=True).order_by('-ended_at', '-id').first()
            if last_sealed:
                last_sealed_term = {
                    'id': last_sealed.id,
                    'term': last_sealed.term,
                    'term_display': last_sealed.get_term_display(),
                    'ended_at': last_sealed.ended_at,
                }

            # Next term options = terms for this year that are not locked and not active
            for t in all_terms:
                if not t.is_locked and not t.is_active:
                    next_term_options.append({
                        'id': t.id,
                        'term': t.term,
                        'term_display': t.get_term_display(),
                    })

        # Check if ALL terms for the year are locked (for archive readiness)
        all_terms_locked = False
        if active_year:
            total_terms = AcademicTerm.unfiltered_objects.filter(year=active_year).count()
            locked_terms = AcademicTerm.unfiltered_objects.filter(year=active_year, is_locked=True).count()
            all_terms_locked = total_terms > 0 and total_terms == locked_terms

        # Determine lifecycle phase
        if active_term and not active_term.is_locked:
            phase = 'TERM_ACTIVE'
        elif active_year and not all_terms_locked:
            phase = 'TERM_SEALED'
        elif active_year and all_terms_locked:
            phase = 'YEAR_READY_TO_ARCHIVE'
        else:
            phase = 'NO_ACTIVE_SESSION'

        return Response({
            'phase': phase,
            'active_year': {
                'id': active_year.id,
                'year': active_year.year,
                'year_status': active_year.year_status,
                'starts_at': active_year.starts_at,
                'ended_at': active_year.ended_at,
            } if active_year else None,
            'active_term': {
                'id': active_term.id,
                'term': active_term.term,
                'term_display': active_term.get_term_display(),
                'is_active': active_term.is_active,
                'is_locked': active_term.is_locked,
                'starts_on': active_term.starts_on,
                'ends_on': active_term.ends_on,
                'ended_at': active_term.ended_at,
                'results_released': active_term.results_released,
                'report_cards_released': active_term.report_cards_released,
            } if active_term else None,
            'last_sealed_term': last_sealed_term,
            'year_terms': year_terms,
            'next_term_options': next_term_options,
            'all_terms_locked': all_terms_locked,
        })

    @action(detail=False, methods=['post'], url_path='activate-next-term')
    def activate_next_term(self, request):
        """
        POST /api/academics/lifecycle/activate-next-term/
        Activates a specific term by ID. Requires starts_on date.
        """
        term_id = request.data.get('term_id')
        starts_on = request.data.get('starts_on')

        if not term_id:
            return Response({'detail': 'term_id is required.'}, status=400)
        if not starts_on:
            return Response({'detail': 'starts_on date is required.'}, status=400)

        school = request.user.school
        try:
            term = AcademicTerm.unfiltered_objects.get(pk=term_id, school=school)
        except AcademicTerm.DoesNotExist:
            return Response({'detail': 'Term not found.'}, status=404)

        if term.is_locked:
            return Response({'detail': 'This term has already been locked and cannot be reactivated.'}, status=400)

        # Check no other term is currently active
        existing_active = AcademicTerm.objects.filter(school=school, is_active=True).exclude(pk=term.pk)
        if existing_active.exists():
            return Response({
                'detail': f'{existing_active.first().get_term_display()} is still active. Seal it first.'
            }, status=400)

        term.is_active = True
        term.starts_on = starts_on
        term.save()

        return Response({
            'success': True,
            'detail': f'{term.get_term_display()} has been activated successfully.'
        })

    @action(detail=False, methods=['get'], url_path='term/(?P<term_id>[^/.]+)/integrity')
    def integrity(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        school = request.user.school
        
        # 1. Grading Integrity
        from students.models import StudentEnrollment
        from staff.models import SubjectAssignment
        from .models import GradeResult

        # We only care about grading for forms that actually have students
        active_forms = StudentEnrollment.objects.filter(
            academic_year=term.year,
            status='ACTIVE'
        ).values_list('form_id', flat=True).distinct()

        assignments = SubjectAssignment.objects.filter(
            term=term,
            form_id__in=active_forms
        )
        total_assignments = assignments.count()
        completed_assignments = assignments.filter(
            pk__in=GradeResult.objects.filter(term=term, entry_status='COMPLETE').values_list('assignment_id', flat=True)
        ).distinct().count()
        
        grading_score = (completed_assignments / total_assignments * 100) if total_assignments > 0 else 100
        
        # 2. Attendance Health
        from attendance.models import SchoolCalendarDay, ClassAttendanceSession
        total_teaching_days = SchoolCalendarDay.objects.filter(term=term, day_status='OPEN').count()
        actual_sessions = ClassAttendanceSession.objects.filter(term=term).values('calendar_day').distinct().count()
        
        attendance_score = (actual_sessions / total_teaching_days * 100) if total_teaching_days > 0 else 0
        
        # 3. Sorting & Enrollment Integrity
        # Count students who have a profile (the real student population)
        from students.models import StudentProfile
        total_students = StudentProfile.objects.filter(
            school=school, is_active=True, user__is_active=True
        ).count()
        
        # Count active enrollments for this academic year
        enrolled_students = StudentEnrollment.objects.filter(
            school=school,
            academic_year=term.year, 
            status='ACTIVE'
        ).count()
        
        orphan_count = max(0, total_students - enrolled_students)
        sorting_score = (enrolled_students / total_students * 100) if total_students > 0 else 100
        
        # 4. Promotion Readiness
        from students.models import PromotionDecision
        promotions_total = total_students
        promotions_decided = PromotionDecision.objects.filter(is_applied=False).count()

        # 5. Financial Health
        try:
            from finance.billing_models import StudentCharge
            from django.db.models import Sum
            
            charges = StudentCharge.unfiltered_objects.filter(school=school, term=term, status__in=[
                'PENDING', 'PARTIALLY_PAID', 'PAID'
            ])
            totals = charges.aggregate(
                total_invoiced=Sum('amount'),
                total_collected=Sum('paid_amount')
            )
            
            term_invoiced = float(totals['total_invoiced'] or 0.0)
            term_collected = float(totals['total_collected'] or 0.0)
            finance_score = (term_collected / term_invoiced * 100) if term_invoiced > 0 else 100.0
        except ImportError:
            term_invoiced = 0.0
            term_collected = 0.0
            finance_score = 0.0
        
        return Response({
            'term_id': term.id,
            'term_enum': term.term,
            'term_label': term.get_term_display(),
            'is_locked': term.is_locked,
            'grading': {
                'score': round(grading_score, 1),
                'completed': completed_assignments,
                'total': total_assignments,
                'status': 'HEALTHY' if grading_score > 90 else 'CRITICAL'
            },
            'attendance': {
                'score': round(attendance_score, 1),
                'days_active': actual_sessions,
                'total_days': total_teaching_days,
                'status': 'HEALTHY' if attendance_score > 80 else 'WARNING'
            },
            'sorting': {
                'score': round(sorting_score, 1),
                'orphans': orphan_count,
                'total': total_students,
                'status': 'HEALTHY' if orphan_count == 0 else 'CRITICAL'
            },
            'finance': {
                'score': round(finance_score, 1),
                'collected': float(term_collected),
                'invoiced': float(term_invoiced),
                'status': 'HEALTHY' if finance_score > 70 else 'WARNING'
            },
            'promotions': {
                'ready_count': promotions_decided,
                'total_candidates': promotions_total
            }
        })

    @action(detail=False, methods=['post'], url_path='term/(?P<term_id>[^/.]+)/close')
    def close_term(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        transition_date = request.data.get('ended_at')
        success, message = TermRolloverManager.close_term(term, request.user, transition_date)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'], url_path='term/(?P<term_id>[^/.]+)/seal-and-archive')
    def seal_and_archive(self, request, term_id=None):
        """
        POST /api/academics/lifecycle/term/<term_id>/seal-and-archive/
        Body: { "ended_at": "<date>" }  (optional override for term end date)

        Atomically closes the final term of an academic year AND archives the
        year in a single database transaction. If archiving fails after the
        term is sealed, the term closure is rolled back too — the operation
        either fully succeeds or leaves the system exactly as it was before
        the request. Use this instead of calling close_term + archive_year
        as two separate requests when sealing the last term of a year.
        """
        try:
            term = AcademicTerm.objects.select_related('year').get(pk=term_id)
        except AcademicTerm.DoesNotExist:
            return Response({'success': False, 'detail': 'Term not found.'}, status=404)

        year = term.year
        transition_date = request.data.get('ended_at')

        # --- Pre-flight validation (cheap checks before opening a transaction) ---

        if term.term != self.TERM_ORDER[-1]:
            return Response({
                'success': False,
                'detail': (
                    f'{term.get_term_display()} is not the final term of the academic year. '
                    f'Only the final term can trigger a combined seal-and-archive. '
                    f'Use the standard "close term" action instead.'
                )
            }, status=400)

        if term.is_locked:
            return Response({
                'success': False,
                'detail': f'{term.get_term_display()} is already sealed.'
            }, status=400)

        if not term.is_active:
            return Response({
                'success': False,
                'detail': f'{term.get_term_display()} is not the currently active term and cannot be sealed.'
            }, status=400)

        archive_blockers = []

        try:
            with transaction.atomic():
                # Lock the year row to prevent concurrent seal/archive/force-archive races
                year = AcademicYear.objects.select_for_update().get(pk=year.pk)

                if year.year_status == 'ARCHIVED':
                    raise _LifecycleStepError('This academic year has already been archived.')

                # --- Step 1: Close the term ---
                close_success, close_message = TermRolloverManager.close_term(
                    term, request.user, transition_date
                )
                if not close_success:
                    raise _LifecycleStepError(f'Term sealing failed: {close_message}')

                # --- Step 2: Confirm every term in the year is now locked ---
                total_terms = AcademicTerm.unfiltered_objects.filter(year=year).count()
                locked_terms = AcademicTerm.unfiltered_objects.filter(year=year, is_locked=True).count()

                if total_terms == 0 or total_terms != locked_terms:
                    raise _LifecycleStepError(
                        'Term was sealed, but other terms in this academic year are still open. '
                        'All terms must be sealed before the year can be archived.'
                    )

                # --- Step 3: Archive the year ---
                archive_success, archive_message, blockers = YearRolloverManager.archive_year(year)
                if not archive_success:
                    archive_blockers.extend(blockers or [])
                    raise _LifecycleStepError(f'Year archiving failed: {archive_message}')

        except _LifecycleStepError as e:
            # Transaction has been rolled back automatically by the `with` block
            # exiting via exception — the term lock from Step 1 is reverted too.
            return Response({
                'success': False,
                'detail': str(e),
                'blockers': archive_blockers,
            }, status=400)

        except Exception:
            logging.getLogger(__name__).exception(
                'Unexpected error during seal_and_archive for term %s', term_id
            )
            return Response({
                'success': False,
                'detail': 'An unexpected error occurred while sealing and archiving. No changes were made.',
            }, status=500)

        return Response({
            'success': True,
            'detail': f'{term.get_term_display()} sealed and academic year {year.year} archived successfully.',
            'term_id': term.id,
            'year_id': year.id,
        })

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/recommend-promotions')
    def recommend_promotions(self, request, year_id=None):
        """Generate promotion recommendations for all students in the given year."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message = YearRolloverManager.generate_recommendations(year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)

    @action(detail=False, methods=['get'], url_path='year/(?P<year_id>[^/.]+)/promotion-decisions')
    def get_promotion_decisions(self, request, year_id=None):
        """List all pending promotion decisions for the given year."""
        from students.models import PromotionDecision
        year = AcademicYear.objects.get(pk=year_id)
        # Find the next year these decisions point to
        next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
        if not next_year:
            return Response({'decisions': [], 'next_year': None})

        decisions = PromotionDecision.objects.filter(
            to_academic_year=next_year,
            from_enrollment__academic_year=year
        ).select_related(
            'student__user', 'from_form', 'to_form', 'to_academic_year'
        ).order_by('from_form__name', 'student__user__last_name')

        data = []
        for d in decisions:
            data.append({
                'id': d.id,
                'student_name': d.student.user.get_full_name(),
                'admission_number': d.student.admission_number,
                'from_form': d.from_form.name if d.from_form else '—',
                'to_form': d.to_form.name if d.to_form else 'Graduating',
                'decision': d.decision,
                'is_applied': d.is_applied,
                'remarks': d.remarks,
            })

        return Response({
            'decisions': data,
            'next_year': next_year.year,
            'pending_count': len([d for d in data if not d['is_applied']]),
            'total_count': len(data),
        })

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/apply-promotions')
    def apply_promotions(self, request, year_id=None):
        """Execute all pending promotion decisions, creating new enrollments."""
        year = AcademicYear.objects.get(pk=year_id)
        next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
        if not next_year:
            return Response({'success': False, 'detail': 'No incoming academic year found.'}, status=400)
        success, message = YearRolloverManager.apply_promotions(next_year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/archive')
    def archive_year(self, request, year_id=None):
        """Archive the year after validating all terms are locked."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message, blockers = YearRolloverManager.archive_year(year)
        if not success:
            return Response({
                'success': False,
                'detail': message,
                'blockers': blockers
            }, status=400)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/force-archive')
    def force_archive(self, request, year_id=None):
        """Emergency Archival with auto-locking and auto-promotion."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message = YearRolloverManager.force_archive(year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)


