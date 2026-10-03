import json
import logging
import os
import time
from rest_framework.views import APIView
from rest_framework.response import Response
from django.shortcuts import get_object_or_404
from django.db.models import Avg, Count, Q

from academics.models import AcademicYear, AcademicTerm, GradeResult
from academics.engine import RankingManager
from staff.models import FormAssignment
from attendance.models import StudentAttendanceRecord, SchoolCalendarDay
from .permissions import IsTeacherUser, HasSubscriptionFeature
from portal.services.ai_service import AIService

logger = logging.getLogger(__name__)


def _env_float(name, default):
    """Float from the environment, or ``default`` when unset/unusable."""
    try:
        return float(os.environ.get(name) or default)
    except (TypeError, ValueError):
        return float(default)


# One wall-clock budget for the whole remarks walk. N batches x the provider
# budget can otherwise outlive the gunicorn worker, which the arbiter then
# aborts mid-request (WORKER TIMEOUT -> SIGABRT -> SIGKILL). Override with
# AI_REMARKS_REQUEST_BUDGET_SECONDS; keep it below --timeout with margin.
AI_REMARKS_REQUEST_BUDGET_SECONDS = max(15.0, _env_float("AI_REMARKS_REQUEST_BUDGET_SECONDS", 100.0))
AI_REMARKS_MIN_BATCH_SECONDS = 5.0


def compute_batch_budget(remaining_seconds, batches_left, per_call_cap_seconds, floor_seconds=AI_REMARKS_MIN_BATCH_SECONDS):
    """Split the remaining request budget evenly across the batches left.

    Each batch is capped at ``per_call_cap_seconds`` (the provider walk's own
    cap) and floored at ``floor_seconds`` so a final batch is never starved
    to zero by rounding.
    """
    if batches_left <= 0:
        return float(floor_seconds)
    share = float(remaining_seconds) / float(batches_left)
    return max(float(floor_seconds), min(float(per_call_cap_seconds), share))


class AIGenerateRemarksView(APIView):
    """
    POST /api/teacher/generate-remarks-ai/
    Generates qualitative remarks using an LLM.

    Data sources sent to the AI:
      1. Overall term average and class rank
      2. Per-subject scores with class averages
      3. Attendance rate and status label
      4. Prior-term average/rank comparison (when available)
      5. Conduct rating and interests (from teacher input)

    All data sources degrade gracefully — if any source is unavailable
    (e.g. no attendance records, no prior term), remarks are still
    generated using whatever data is available.
    """
    permission_classes = [IsTeacherUser, HasSubscriptionFeature('ai_remarks')]

    def post(self, request):
        assignment_id = request.data.get("assignment_id")
        student_data_payload = request.data.get("students", [])

        if not assignment_id:
            return Response({"detail": "Missing assignment_id."}, status=400)

        if not isinstance(student_data_payload, list) or not student_data_payload:
            return Response({"detail": "At least one student is required."}, status=400)

        students_missing_conduct = [
            student for student in student_data_payload
            if not isinstance(student, dict) or not str(student.get("conduct") or "").strip()
        ]
        if students_missing_conduct:
            return Response(
                {"detail": "Enter a conduct rating for every student before generating remarks."},
                status=400,
            )

        teacher = request.user.staff_profile
        form_assignment = get_object_or_404(
            FormAssignment, pk=assignment_id, teacher=teacher, is_active=True
        )
        form = form_assignment.form
        term = form_assignment.term

        # Collect student IDs for batch queries
        student_ids = [
            s.get('id') for s in student_data_payload
            if isinstance(s, dict) and s.get('id')
        ]

        # 1. Overall term ranks and averages (core — always required)
        ranking_data = RankingManager.get_overall_form_ranking(term, form)
        total_ranked = len(ranking_data)

        # 2. Per-subject scores + class averages (graceful)
        try:
            subject_data = self._get_subject_scores(student_ids, term, form)
        except Exception as e:
            logger.warning('Could not fetch subject scores for AI remarks: %s', e)
            subject_data = {}

        # 3. Attendance stats (graceful)
        try:
            attendance_data = self._get_attendance_stats(student_ids, term)
        except Exception as e:
            logger.warning('Could not fetch attendance data for AI remarks: %s', e)
            attendance_data = {}

        # 4. Prior-term comparison (graceful)
        try:
            prev_term_data = self._get_previous_term_data(term, form)
        except Exception as e:
            logger.warning('Could not fetch prior-term data for AI remarks: %s', e)
            prev_term_data = {}

        # Batch students into chunks of 15 to avoid context/token overload.
        # Every batch draws from ONE endpoint-level deadline so the walk can
        # never outlive the gunicorn worker: when the budget is spent the view
        # answers with the remarks it has (partial 206) instead of being
        # killed mid-call.
        batch_size = 15
        results = []
        total_batches = (len(student_data_payload) + batch_size - 1) // batch_size
        request_deadline = time.monotonic() + AI_REMARKS_REQUEST_BUDGET_SECONDS
        last_provider = None

        system_msg = (
            "You are an experienced, empathetic, and encouraging teacher writing end-of-term remarks for your students. "
            "Your tone should be warm, constructive, and concise. End each remark with a useful next step or encouragement. "
            "Return ONLY a valid JSON array of objects with keys 'student_id' (int) and 'remark' (string)."
        )

        for batch_index, i in enumerate(range(0, len(student_data_payload), batch_size)):
            batches_left = total_batches - batch_index
            remaining = request_deadline - time.monotonic()
            if remaining <= AI_REMARKS_MIN_BATCH_SECONDS:
                logger.warning(
                    'AI remarks budget exhausted after %s/%s batches',
                    batch_index, total_batches,
                )
                return Response({
                    "remarks": results,
                    "partial": True,
                    "completed_batches": batch_index,
                    "total_batches": total_batches,
                    "provider": last_provider,
                    "detail": "AI remarks time budget exhausted; generated remarks for part of the class. Regenerate for the remaining students.",
                }, status=206)

            batch = student_data_payload[i:i + batch_size]
            prompt = self._build_prompt(
                batch, ranking_data, total_ranked,
                subject_data, attendance_data, prev_term_data,
            )

            batch_budget = compute_batch_budget(
                remaining, batches_left, AIService.GENERATION_BUDGET,
            )
            parsed_data, err, provider_used = AIService.generate_chat_json(
                prompt=prompt,
                system_message=system_msg,
                temperature=0.4,
                budget_seconds=batch_budget,
            )
            if err:
                logger.error('AI remarks provider error: %s', err)
                if results:
                    return Response({
                        "remarks": results,
                        "partial": True,
                        "completed_batches": batch_index,
                        "total_batches": total_batches,
                        "provider": last_provider,
                        "detail": f"AI service failed partway: {err}",
                    }, status=206)
                return Response({'detail': 'AI service could not generate remarks.'}, status=502)
            if not isinstance(parsed_data, list):
                if results:
                    return Response({
                        "remarks": results,
                        "partial": True,
                        "completed_batches": batch_index,
                        "total_batches": total_batches,
                        "provider": last_provider,
                        "detail": "AI service returned an invalid remarks response partway.",
                    }, status=206)
                return Response({'detail': 'AI service returned an invalid remarks response.'}, status=502)
            last_provider = provider_used
            results.extend(parsed_data)

        return Response({
            "remarks": results,
            "partial": False,
            "completed_batches": total_batches,
            "total_batches": total_batches,
            "provider": last_provider,
        })

    # ------------------------------------------------------------------
    # Data-fetching helpers
    # ------------------------------------------------------------------

    def _get_subject_scores(self, student_ids, term, form):
        """
        Returns per-student subject breakdown with class averages.
        { student_id: [ { 'subject': 'Mathematics', 'score': 78.5, 'class_avg': 65.2 }, ... ] }
        """
        # Batch: class averages per subject for this form/term
        avg_qs = GradeResult.objects.filter(
            term=term,
            enrollment__form=form,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        ).values('subject_id', 'subject__name').annotate(
            avg_score=Avg('total_score'),
        )
        class_avgs = {
            row['subject_id']: {
                'name': row['subject__name'],
                'avg': round(float(row['avg_score']), 1) if row['avg_score'] else 0.0,
            }
            for row in avg_qs
        }

        # Per-student scores
        grades = GradeResult.objects.filter(
            term=term,
            enrollment__form=form,
            student_id__in=student_ids,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        ).select_related('subject').order_by('subject__name')

        result = {}
        for g in grades:
            entry = {
                'subject': g.subject.name,
                'score': round(float(g.total_score), 1) if g.total_score else 0.0,
                'class_avg': class_avgs.get(g.subject_id, {}).get('avg', 0.0),
            }
            result.setdefault(g.student_id, []).append(entry)

        return result

    def _get_attendance_stats(self, student_ids, term):
        """
        Returns per-student attendance rate and status label.
        { student_id: { 'rate': 85, 'total_days': 60, 'label': 'Good' } }
        Returns empty dict if no calendar days exist for the term.
        """
        total_possible = SchoolCalendarDay.objects.filter(
            term=term,
            day_status=SchoolCalendarDay.DayStatus.OPEN,
        ).count()

        if not total_possible:
            return {}

        # Batch aggregate: count attended days (PRESENT + LATE + MEDICAL) per student
        attended_qs = StudentAttendanceRecord.objects.filter(
            student_id__in=student_ids,
            session__term=term,
            is_current=True,
        ).values('student_id').annotate(
            attended=Count(
                'id',
                filter=Q(attendance_status__in=[
                    StudentAttendanceRecord.AttendanceStatus.PRESENT,
                    StudentAttendanceRecord.AttendanceStatus.LATE,
                    StudentAttendanceRecord.AttendanceStatus.MEDICAL,
                ]),
            ),
            total_marked=Count('id'),
        )

        result = {}
        for row in attended_qs:
            attended = row['attended'] or 0
            rate = round((attended / total_possible) * 100)
            if rate >= 90:
                label = 'Excellent'
            elif rate >= 75:
                label = 'Good'
            else:
                label = 'Needs Improvement'
            result[row['student_id']] = {
                'rate': rate,
                'total_days': total_possible,
                'label': label,
            }

        return result

    def _get_previous_term_data(self, term, form):
        """
        Returns prior-term overall ranking for comparison.
        { student_id: { 'prev_average': 72.3, 'prev_rank': 5 } }
        Returns empty dict if no prior term exists.
        """
        # Established codebase pattern from dashboard_views.py
        term_order = {
            'THIRD_TERM': 'SECOND_TERM',
            'SECOND_TERM': 'FIRST_TERM',
            'FIRST_TERM': None,
        }

        prev_term_choice = term_order.get(term.term)
        prev_term = None

        if prev_term_choice:
            # Same academic year, previous term
            prev_term = AcademicTerm.objects.filter(
                school=term.school,
                year=term.year,
                term=prev_term_choice,
            ).first()
        else:
            # FIRST_TERM -> look up THIRD_TERM of previous academic year
            prev_year = AcademicYear.objects.filter(
                school=term.school,
                starts_at__lt=term.year.starts_at,
            ).order_by('-starts_at').first()
            if prev_year:
                prev_term = AcademicTerm.objects.filter(
                    school=term.school,
                    year=prev_year,
                    term='THIRD_TERM',
                ).first()

        if not prev_term:
            return {}

        prev_ranking = RankingManager.get_overall_form_ranking(prev_term, form)
        return {
            sid: {
                'prev_average': data.get('average', 0.0),
                'prev_rank': data.get('rank', 0),
            }
            for sid, data in prev_ranking.items()
        }

    # ------------------------------------------------------------------
    # Prompt construction
    # ------------------------------------------------------------------

    def _build_prompt(self, students_batch, ranking_data, total_ranked,
                      subject_data, attendance_data, prev_term_data):
        lines = [
            "You are an experienced, empathetic, and encouraging teacher writing end-of-term remarks for your students.",
            "Your tone should be warm, constructive, and concise. End each remark with a useful next step or encouragement.",
            "Write a 1-2 sentence qualitative remark for each student based on their academic and behavioral context provided below.",
            "CRITICAL INSTRUCTION: You MUST explicitly mention the student's name in their remark.",
            "If a data section says 'No data available', do NOT guess about that factor — simply focus on what IS available.",
            "Return ONLY a valid JSON array of objects with keys 'student_id' (int) and 'remark' (string). No markdown blocks or other text.",
            "",
            "Students:",
        ]

        for s in students_batch:
            sid = s.get('id')
            name = s.get('name')
            conduct = s.get('conduct', 'N/A')
            interest = s.get('interest', 'N/A')

            # Overall ranking
            rank_info = ranking_data.get(sid, {})
            avg = rank_info.get('average', 'N/A')
            rank = rank_info.get('rank', 'N/A')

            student_lines = [f"- ID {sid}: {name}"]
            student_lines.append(f"  Overall: Average {avg}% | Rank {rank}/{total_ranked}")

            # Per-subject breakdown
            subjects = subject_data.get(sid)
            if subjects:
                subj_parts = [
                    f"{subj['subject']} {subj['score']}% (class avg {subj['class_avg']}%)"
                    for subj in subjects
                ]
                student_lines.append(f"  Subjects: {', '.join(subj_parts)}")
            else:
                student_lines.append("  Subjects: [No subject-level data available]")

            # Attendance
            att = attendance_data.get(sid)
            if att:
                student_lines.append(
                    f"  Attendance: Attended {att['rate']}% of {att['total_days']} school days ({att['label']})"
                )
            elif attendance_data:
                # Calendar days exist but this student has no records
                student_lines.append("  Attendance: [No attendance records for this student]")
            else:
                student_lines.append("  Attendance: [No attendance data recorded for this term]")

            # Prior-term comparison
            prev = prev_term_data.get(sid)
            if prev:
                avg_current = rank_info.get('average', 0)
                rank_current = rank_info.get('rank', 0)
                avg_delta = round(avg_current - prev['prev_average'], 1) if isinstance(avg_current, (int, float)) else None
                rank_delta = prev['prev_rank'] - rank_current if isinstance(rank_current, int) else None

                prev_parts = [f"Previous average {prev['prev_average']}%"]
                if avg_delta is not None:
                    sign = '+' if avg_delta >= 0 else ''
                    prev_parts.append(f"({sign}{avg_delta}% change)")
                prev_parts.append(f"| Previous rank {prev['prev_rank']}")
                if rank_delta is not None:
                    if rank_delta > 0:
                        prev_parts.append(f"(improved by {rank_delta} position{'s' if rank_delta != 1 else ''})")
                    elif rank_delta < 0:
                        prev_parts.append(f"(dropped by {abs(rank_delta)} position{'s' if abs(rank_delta) != 1 else ''})")
                    else:
                        prev_parts.append("(same position)")
                student_lines.append(f"  vs Last Term: {' '.join(prev_parts)}")
            elif prev_term_data:
                # Prior term exists but this student wasn't ranked (new student)
                student_lines.append("  vs Last Term: [Student was not enrolled in the previous term]")
            else:
                student_lines.append("  vs Last Term: [No prior term data available]")

            # Conduct & interests (always from teacher input)
            student_lines.append(f"  Conduct: {conduct} | Interests: {interest}")

            lines.append('\n'.join(student_lines))

        return '\n'.join(lines)
