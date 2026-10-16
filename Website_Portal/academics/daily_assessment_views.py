from decimal import Decimal
from django.db import transaction
from django.db.models import Avg, Max, Min, Count, Q
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from academics.models import (
    DailyAssessment,
    DailyAssessmentScore,
    GradeResult,
    AcademicTerm
)
from staff.models import SubjectAssignment
from students.models import StudentProfile, StudentEnrollment
from academics.daily_assessment_serializers import (
    DailyAssessmentSerializer,
    DailyAssessmentScoreSerializer,
    DailyAssessmentBulkScoreRequestSerializer,
    DailyAssessmentRollupRequestSerializer
)


class DailyAssessmentViewSet(viewsets.ModelViewSet):
    """
    CRUD and diagnostic engine for high-frequency classroom daily tests, quizzes, and homework checks.
    """
    serializer_class = DailyAssessmentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        school = getattr(user, 'school', None)
        if not school:
            return DailyAssessment.objects.none()

        qs = DailyAssessment.objects.filter(school=school).select_related(
            'subject_assignment__subject',
            'subject_assignment__form',
            'term'
        ).prefetch_related('scores')

        assignment_id = self.request.query_params.get('assignment_id') or self.request.query_params.get('subject_assignment')
        if assignment_id:
            qs = qs.filter(subject_assignment_id=assignment_id)

        term_id = self.request.query_params.get('term_id')
        if term_id:
            qs = qs.filter(term_id=term_id)

        return qs

    def perform_create(self, serializer):
        user = self.request.user
        school = getattr(user, 'school', None)
        assignment = serializer.validated_data.get('subject_assignment')
        term = serializer.validated_data.get('term')
        if not term and assignment and hasattr(assignment, 'term'):
            term = assignment.term
        serializer.save(school=school, term=term)

    @action(detail=True, methods=['get', 'post'], url_path='scores')
    def scores(self, request, pk=None):
        """
        GET: Returns class roster paired with existing daily scores for this assessment.
        POST: Fast bulk score recording.
        """
        assessment = self.get_object()
        school = request.user.school

        if request.method == 'GET':
            assignment = assessment.subject_assignment
            form = assignment.form

            # Active students enrolled in this form for the assignment's academic year
            academic_year = assignment.term.year if (assignment.term and hasattr(assignment.term, 'year')) else None
            enrollment_filter = {'school': school, 'form': form, 'status': 'ACTIVE'}
            if academic_year:
                enrollment_filter['academic_year'] = academic_year

            active_enrollments = StudentEnrollment.objects.filter(
                **enrollment_filter
            ).select_related('student')

            student_ids = [e.student_id for e in active_enrollments]
            # Fallback if no enrollments table populated: query students by form
            if not student_ids:
                students = StudentProfile.objects.filter(
                    school=school,
                    form=form,
                    is_active=True
                ).select_related('user').order_by('user__last_name', 'user__first_name')
            else:
                students = StudentProfile.objects.filter(
                    school=school,
                    id__in=student_ids
                ).select_related('user').order_by('user__last_name', 'user__first_name')

            existing_scores = {
                s.student_id: s
                for s in assessment.scores.all()
            }

            roster = []
            for st in students:
                score_obj = existing_scores.get(st.id)
                st_name = f"{st.user.first_name} {st.user.last_name}".strip() if (hasattr(st, 'user') and st.user) else str(st)
                roster.append({
                    'student_id': st.id,
                    'student_name': st_name,
                    'admission_number': st.admission_number,
                    'roll_number': getattr(st, 'roll_number', '') or '',
                    'score': float(score_obj.score) if (score_obj and score_obj.score is not None) else None,
                    'is_absent': score_obj.is_absent if score_obj else False,
                    'quick_note': score_obj.quick_note if score_obj else '',
                })

            return Response({
                'assessment_id': assessment.id,
                'title': assessment.title,
                'max_score': float(assessment.max_score),
                'date_administered': assessment.date_administered,
                'students': roster
            })

        elif request.method == 'POST':
            serializer = DailyAssessmentBulkScoreRequestSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            scores_data = serializer.validated_data['scores']

            created_count = 0
            updated_count = 0

            with transaction.atomic():
                for item in scores_data:
                    student_id = item['student_id']
                    score_val = item.get('score')
                    is_absent = item.get('is_absent', False)
                    quick_note = item.get('quick_note', '').strip()

                    # Validation: score cannot exceed max_score
                    if score_val is not None and score_val > assessment.max_score:
                        return Response({
                            'error': f"Score {score_val} for student {student_id} exceeds max score {assessment.max_score}."
                        }, status=status.HTTP_400_BAD_REQUEST)

                    score_record, created = DailyAssessmentScore.unfiltered_objects.update_or_create(
                        school=school,
                        assessment=assessment,
                        student_id=student_id,
                        defaults={
                            'score': score_val if not is_absent else None,
                            'is_absent': is_absent,
                            'quick_note': quick_note,
                        }
                    )
                    if created:
                        created_count += 1
                    else:
                        updated_count += 1

            return Response({
                'success': True,
                'message': f"Saved scores successfully ({created_count} recorded, {updated_count} updated).",
                'created_count': created_count,
                'updated_count': updated_count
            })

    @action(detail=True, methods=['get'], url_path='analytics')
    def analytics(self, request, pk=None):
        """
        Diagnostic analysis for this assessment:
        - Class average, pass rate, topic mastery level
        - Performance distribution
        - Struggling students needing immediate remedial intervention
        """
        assessment = self.get_object()
        school = request.user.school
        max_score = assessment.max_score or Decimal('10.0')

        scores_qs = assessment.scores.filter(is_absent=False, score__isnull=False).select_related('student__user')
        total_assessed = scores_qs.count()
        absent_count = assessment.scores.filter(is_absent=True).count()

        if total_assessed == 0:
            return Response({
                'assessment': DailyAssessmentSerializer(assessment).data,
                'total_assessed': 0,
                'absent_count': absent_count,
                'average_score': None,
                'average_percentage': None,
                'highest_score': None,
                'lowest_score': None,
                'mastery_level': 'UNKNOWN',
                'struggling_students': [],
                'distribution': {}
            })

        score_values = [s.score for s in scores_qs]
        avg_score = sum(score_values) / Decimal(total_assessed)
        highest_score = max(score_values)
        lowest_score = min(score_values)

        avg_pct = round(float((avg_score / max_score) * Decimal('100.0')), 1)

        # Mastery categorization: GES/NaCCA formative tiers
        if avg_pct >= 70.0:
            mastery_level = 'MASTERED'  # Green
        elif avg_pct >= 40.0:
            mastery_level = 'DEVELOPING'  # Amber
        else:
            mastery_level = 'CRITICAL'  # Red

        # Buckets for distribution
        distribution = {
            '0-39% (Needs Help)': 0,
            '40-59% (Average)': 0,
            '60-79% (Good)': 0,
            '80-100% (Excellent)': 0,
        }

        struggling = []
        top_performers = []

        for s in scores_qs:
            pct = float((s.score / max_score) * Decimal('100.0'))
            s_name = f"{s.student.user.first_name} {s.student.user.last_name}".strip() if (hasattr(s.student, 'user') and s.student.user) else str(s.student)
            student_info = {
                'id': s.student.id,
                'name': s_name,
                'admission_number': s.student.admission_number,
                'score': float(s.score),
                'percentage': round(pct, 1),
                'note': s.quick_note or ''
            }
            if pct < 40.0:
                distribution['0-39% (Needs Help)'] += 1
                struggling.append(student_info)
            elif pct < 60.0:
                distribution['40-59% (Average)'] += 1
                if pct < 50.0:
                    struggling.append(student_info)
            elif pct < 80.0:
                distribution['60-79% (Good)'] += 1
            else:
                distribution['80-100% (Excellent)'] += 1
                top_performers.append(student_info)

        # Pacing recommendation & Next-day guidance
        if avg_pct >= 70.0:
            pacing_recommendation = {
                'status': 'ADVANCE',
                'label': 'Ready to Advance',
                'badge_color': '#10b981',
                'review_minutes': 2,
                'action_message': f"Class comprehension is strong ({avg_pct}%). Safe to advance to next topic; take 2 minutes for starter recap."
            }
        elif avg_pct >= 40.0:
            pacing_recommendation = {
                'status': 'REVIEW_STARTER',
                'label': '5–8 Min Starter Review Needed',
                'badge_color': '#f59e0b',
                'review_minutes': 6,
                'action_message': f"Moderate comprehension ({avg_pct}%). Spend 5–8 minutes reviewing core problem areas on the board before new concept."
            }
        else:
            pacing_recommendation = {
                'status': 'RETEACH_FULL',
                'label': 'Do Not Advance — Full Board Review',
                'badge_color': '#ef4444',
                'review_minutes': 15,
                'action_message': f"High friction detected ({avg_pct}%). Do not introduce new topic today; work through test questions on the board for 15 minutes."
            }

        # Friction tags normalization and aggregation
        TAG_LABELS = {
            'SIGN_ERROR': 'Sign Errors',
            'UNFINISHED': 'Incomplete Work',
            'FORMULA': 'Formula Recall',
            'CALCULATION_ERROR': 'Calculation Errors',
            'INCOMPLETE_STEPS': 'Skipped Steps',
            'CARELESS': 'Careless Mistakes',
            'CONCEPTUAL': 'Conceptual Confusion'
        }
        tag_counts = {}
        for s in assessment.scores.all():
            note = (s.quick_note or '').strip()
            if not note:
                continue
            # Detect bracketed tags like [SIGN_ERROR] or comma tokens
            found_tags = set()
            for key, label in TAG_LABELS.items():
                if key in note.upper() or label.upper() in note.upper():
                    found_tags.add(label)
            # If no standard tag matched but text exists, take the note as a custom cue
            if not found_tags and len(note) <= 30:
                found_tags.add(note.title())

            for t in found_tags:
                tag_counts[t] = tag_counts.get(t, 0) + 1

        sorted_friction_tags = [
            {'tag': tag, 'count': count, 'percentage': round((count / max(total_assessed, 1)) * 100, 1)}
            for tag, count in sorted(tag_counts.items(), key=lambda x: x[1], reverse=True)
        ]

        # Check for repeat strugglers against previous assessment
        prior_assessment = DailyAssessment.objects.filter(
            school=school,
            subject_assignment=assessment.subject_assignment,
            created_at__lt=assessment.created_at
        ).order_by('-created_at').first()

        prior_struggler_ids = set()
        prior_title = ""
        if prior_assessment:
            prior_title = prior_assessment.title
            prior_max = prior_assessment.max_score or Decimal('10.0')
            for ps in prior_assessment.scores.filter(is_absent=False, score__isnull=False):
                if ps.score < (prior_max * Decimal('0.5')):
                    prior_struggler_ids.add(ps.student_id)

        for st_item in struggling:
            if st_item['id'] in prior_struggler_ids:
                st_item['is_repeat_struggler'] = True
                st_item['prior_test_title'] = prior_title
            else:
                st_item['is_repeat_struggler'] = False

        # Absentee queue
        absentees = [
            {
                'id': s.student.id,
                'name': f"{s.student.user.first_name} {s.student.user.last_name}".strip() if (hasattr(s.student, 'user') and s.student.user) else str(s.student),
                'admission_number': s.student.admission_number
            }
            for s in assessment.scores.filter(is_absent=True).select_related('student__user')
        ]

        return Response({
            'assessment': DailyAssessmentSerializer(assessment).data,
            'total_assessed': total_assessed,
            'absent_count': absent_count,
            'average_score': round(float(avg_score), 2),
            'average_percentage': avg_pct,
            'highest_score': float(highest_score),
            'lowest_score': float(lowest_score),
            'mastery_level': mastery_level,
            'pacing_recommendation': pacing_recommendation,
            'friction_tags': sorted_friction_tags,
            'distribution': distribution,
            'struggling_students': struggling,
            'absentees': absentees,
            'top_performers': top_performers[:5]
        })

    @action(detail=False, methods=['get'], url_path='term-summary')
    def term_summary(self, request):
        """
        Longitudinal summary across all daily assessments for a given subject assignment.
        Returns chronological trajectory of class averages, participation rates, and topic performance.
        """
        assignment_id = request.query_params.get('assignment_id')
        school = request.user.school
        if not assignment_id:
            return Response({'error': 'assignment_id is required.'}, status=status.HTTP_400_BAD_REQUEST)

        assessments = DailyAssessment.objects.filter(
            school=school,
            subject_assignment_id=assignment_id
        ).order_by('date_administered', 'created_at')

        timeline = []
        for a in assessments:
            scores = a.scores.filter(is_absent=False, score__isnull=False)
            cnt = scores.count()
            avg_score = None
            avg_pct = None
            if cnt > 0:
                s_sum = sum(s.score for s in scores)
                avg_score = float(round(s_sum / Decimal(cnt), 2))
                if a.max_score:
                    avg_pct = float(round((Decimal(avg_score) / a.max_score) * Decimal('100.0'), 1))

            timeline.append({
                'id': a.id,
                'title': a.title,
                'date': str(a.date_administered),
                'topic': a.topic or '',
                'max_score': float(a.max_score),
                'assessed_count': cnt,
                'absent_count': a.scores.filter(is_absent=True).count(),
                'average_score': avg_score,
                'average_percentage': avg_pct
            })

        return Response({
            'assignment_id': assignment_id,
            'timeline': timeline
        })

    @action(detail=False, methods=['post'], url_path='rollup-sba')
    def rollup_sba(self, request):
        """
        One-click roll-up engine:
        Calculates aggregate scores across chosen DailyAssessments (average or Best N)
        and pushes the result into GradeResult (e.g. test_1, test_2).
        """
        serializer = DailyAssessmentRollupRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        assessment_ids = data['assessment_ids']
        target_col = data['target_component']  # test_1, test_2, group_work, project_work
        method = data['method']  # AVERAGE or BEST_N
        best_n = data.get('best_n_count', 3)
        target_max_weight = data.get('target_max_weight', Decimal('20.0'))

        school = request.user.school
        assessments = DailyAssessment.objects.filter(
            school=school,
            id__in=assessment_ids
        ).select_related('subject_assignment', 'term')

        if not assessments.exists():
            return Response({'error': "No valid assessments found."}, status=status.HTTP_404_NOT_FOUND)

        first_assignment = assessments.first().subject_assignment
        term = assessments.first().term

        # Gather all scores for these assessments
        scores_qs = DailyAssessmentScore.objects.filter(
            school=school,
            assessment_id__in=assessment_ids,
            is_absent=False,
            score__isnull=False
        ).select_related('assessment')

        # Group by student
        student_scores_map = {}
        for s in scores_qs:
            st_id = s.student_id
            if st_id not in student_scores_map:
                student_scores_map[st_id] = []
            # Calculate percentage for each test
            pct = (s.score / s.assessment.max_score) if s.assessment.max_score else Decimal('0')
            student_scores_map[st_id].append(pct)

        updated_count = 0
        with transaction.atomic():
            for student_id, pct_list in student_scores_map.items():
                if not pct_list:
                    continue

                if method == 'BEST_N':
                    sorted_pcts = sorted(pct_list, reverse=True)[:best_n]
                    final_pct = sum(sorted_pcts) / Decimal(len(sorted_pcts))
                else:  # AVERAGE
                    final_pct = sum(pct_list) / Decimal(len(pct_list))

                # Scaled score for the target SBA column
                scaled_score = round(final_pct * target_max_weight, 1)

                active_enrollment = StudentEnrollment.objects.filter(
                    school=school, student_id=student_id, academic_year=term.year, status='ACTIVE'
                ).first()

                grade_result, _ = GradeResult.unfiltered_objects.get_or_create(
                    school=school,
                    student_id=student_id,
                    subject=first_assignment.subject,
                    term=term,
                    defaults={
                        'assignment': first_assignment,
                        'enrollment': active_enrollment,
                    }
                )

                setattr(grade_result, target_col, scaled_score)
                # Recalculate totals and grade letter
                if hasattr(grade_result, 'recalculate_totals'):
                    grade_result.recalculate_totals()
                grade_result.save()
                updated_count += 1

        return Response({
            'success': True,
            'message': f"Updated {updated_count} students' {target_col} scores from daily assessments.",
            'updated_count': updated_count,
            'target_component': target_col,
            'method_used': method,
            'target_max_weight': float(target_max_weight)
        })

    @action(detail=False, methods=['get'], url_path='student-trajectory')
    def student_trajectory(self, request):
        """
        Chronological trajectory of a single student across daily tests in this subject assignment.
        Used for trend sparklines and progress graphs.
        """
        student_id = request.query_params.get('student_id')
        assignment_id = request.query_params.get('assignment_id')
        school = request.user.school

        if not student_id or not assignment_id:
            return Response({'error': "Both student_id and assignment_id are required."}, status=status.HTTP_400_BAD_REQUEST)

        scores = DailyAssessmentScore.objects.filter(
            school=school,
            student_id=student_id,
            assessment__subject_assignment_id=assignment_id
        ).select_related('assessment').order_by('assessment__date_administered', 'assessment__created_at')

        trend = []
        for s in scores:
            max_s = s.assessment.max_score or Decimal('10.0')
            pct = round(float((s.score / max_s) * Decimal('100.0')), 1) if (s.score is not None and not s.is_absent) else None
            trend.append({
                'assessment_id': s.assessment.id,
                'title': s.assessment.title,
                'date': s.assessment.date_administered,
                'score': float(s.score) if s.score is not None else None,
                'max_score': float(max_s),
                'percentage': pct,
                'is_absent': s.is_absent,
                'quick_note': s.quick_note or ''
            })

        return Response({
            'student_id': student_id,
            'assignment_id': assignment_id,
            'trajectory': trend
        })
