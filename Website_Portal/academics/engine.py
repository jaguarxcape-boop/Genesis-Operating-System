from decimal import Decimal
from django.db.models import Count, Q, Avg, Sum
from .models import GradeResult, AcademicTerm, SchoolForm
from students.models import StudentEnrollment, StudentProfile
from attendance.models import StudentAttendanceRecord
from staff.models import FormAssignmentToTeacher

class RankingManager:
    """
    Handles computation of student ranks within a form/class.
    Uses Standard Competition Ranking (1, 2, 2, 4).
    """

    @staticmethod
    def get_form_positions(term, form):
        """
        Calculates positions for all subjects for a student within a form.
        Returns a nested dict: { student_id: { subject_id: rank_int } }
        """
        # Fetch all complete results for this form/term
        results = GradeResult.objects.filter(
            term=term,
            enrollment__form=form,
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).select_related('student', 'subject').order_by('subject_id', '-total_score')

        positions = {}
        current_subject_id = None
        rank = 0
        last_score = None
        display_rank = 0

        for res in results:
            if res.subject_id != current_subject_id:
                current_subject_id = res.subject_id
                rank = 0
                last_score = None
                display_rank = 0

            rank += 1
            if res.total_score != last_score:
                display_rank = rank
            
            last_score = res.total_score
            
            if res.student_id not in positions:
                positions[res.student_id] = {}
            
            positions[res.student_id][res.subject_id] = display_rank

        return positions

    @staticmethod
    def get_overall_form_ranking(term, form):
        """
        Calculates the overall term rank based on total average score.
        Returns a dict: { student_id: { 'average': float, 'rank': int, 'total_score': float } }
        """
        # Aggregate total scores and subject counts per student
        aggregates = GradeResult.objects.filter(
            term=term,
            enrollment__form=form,
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).values('student_id').annotate(
            avg_score=Avg('total_score'),
            sum_score=Sum('total_score'),
            count=Count('id')
        ).order_by('-avg_score')

        ranking = {}
        rank = 0
        last_avg = None
        display_rank = 0

        for agg in aggregates:
            rank += 1
            avg = agg['avg_score']
            if avg != last_avg:
                display_rank = rank
            last_avg = avg

            ranking[agg['student_id']] = {
                'average': float(avg) if avg else 0.0,
                'total_score': float(agg['sum_score']) if agg['sum_score'] else 0.0,
                'subject_count': agg['count'],
                'rank': display_rank
            }
        
        return ranking

class ResultAggregator:
    """
    Assembles all data components for a Terminal Report Card.
    """

    @staticmethod
    def get_report_card_data(student_id, term_id):
        student = StudentProfile.objects.select_related('user').get(pk=student_id)
        term = AcademicTerm.objects.select_related('year').get(pk=term_id)
        
        import sys
        from portal.tenant_context import get_current_school_id
        sys.stderr.write(f"\nENGINE get_report_card_data - school_id context: {get_current_school_id()}\n")
        sys.stderr.write(f"ENGINE student_id: {student.id}, year_id: {term.year_id}\n")
        
        # 1. Resolve Enrollment
        enrollment_qs = StudentEnrollment.objects.filter(
            student=student,
            academic_year=term.year
        )
        sys.stderr.write(f"ENGINE ENROLLMENTS COUNT (Tenant Filtered): {enrollment_qs.count()}\n")
        sys.stderr.write(f"ENGINE ENROLLMENTS COUNT (Unfiltered): {StudentEnrollment.unfiltered_objects.filter(student=student, academic_year=term.year).count()}\n")
        
        enrollment = enrollment_qs.select_related('form__department').first()

        if not enrollment:
            return None

        # 2. Fetch Grades & Positions
        grades = GradeResult.objects.filter(
            student=student,
            term=term,
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).select_related('subject', 'assignment__teacher__user').order_by('subject__name')

        form_positions = RankingManager.get_form_positions(term, enrollment.form)
        student_positions = form_positions.get(student.id, {})
        
        overall_ranking = RankingManager.get_overall_form_ranking(term, enrollment.form)
        student_overall = overall_ranking.get(student.id, {})

        # 3. Assemble Grade Rows
        grade_rows = []
        for g in grades:
            pos = student_positions.get(g.subject_id)
            grade_rows.append({
                'subject_id': g.subject_id,
                'subject_name': g.subject.name,
                'ca_weighted': float(g.ca_weighted) if g.ca_weighted else 0,
                'exam_weighted': float(g.exam_weighted) if g.exam_weighted else 0,
                'total_score': float(g.total_score) if g.total_score else 0,
                'grade_letter': g.grade_letter,
                'position': pos,
                'teacher_name': g.assignment.teacher.user.get_full_name() if g.assignment and g.assignment.teacher else "N/A"
            })

        # 4. Attendance Summary
        attendance_stats = StudentAttendanceRecord.objects.filter(
            student=student,
            session__term=term
        ).aggregate(
            present=Count('id', filter=Q(attendance_status='PRESENT')),
            total=Count('id')
        )

        # 5. Form Context
        form_teacher = FormAssignmentToTeacher.objects.filter(
            form=enrollment.form,
            term=term,
            is_active=True
        ).select_related('teacher__user').first()

        class_count = StudentEnrollment.objects.filter(
            form=enrollment.form,
            academic_year=term.year,
            status='ACTIVE'
        ).count()

        # Disciplinary conduct calculations
        from django.db.models import Sum
        from students.models import ConductTransaction, DisciplinaryIncident
        
        demerits = ConductTransaction.objects.filter(
            student=student,
            term=term
        ).aggregate(total=Sum('points'))['total'] or 0

        # Suggested grade
        if demerits >= 0:
            suggested_grade = 'Excellent (A)'
            suggested_remark = "Exemplary conduct and discipline demonstrated throughout the term."
        elif demerits >= -5:
            suggested_grade = 'Very Good (B)'
            suggested_remark = "Good behavior with minor lapses."
        elif demerits >= -15:
            suggested_grade = 'Satisfactory (C)'
            suggested_remark = "Satisfactory behavior, but needs improvement in certain areas."
        else:
            suggested_grade = 'Needs Improvement (F)'
            suggested_remark = "Conduct is unsatisfactory. Immediate improvement and corrective action required."

        incident_count = DisciplinaryIncident.objects.filter(
            student=student,
            term=term
        ).count()

        return {
            'student_info': {
                'name': student.user.get_full_name(),
                'admission_number': student.admission_number,
                'form': enrollment.form.name,
                'department': enrollment.form.department.name if enrollment.form.department else "General"
            },
            'academic_context': {
                'term': term.get_term_display(),
                'year': term.year.year,
                'class_count': class_count,
            },
            'results': grade_rows,
            'summary': {
                'total_average': student_overall.get('average', 0.0),
                'overall_rank': student_overall.get('rank'),
                'subject_count': student_overall.get('subject_count', 0),
            },
            'attendance': {
                'days_present': attendance_stats['present'],
                'total_days_marked': attendance_stats['total']
            },
            'form_teacher': form_teacher.teacher.user.get_full_name() if form_teacher else "Not Assigned",
            'disciplinary': {
                'demerit_points': demerits,
                'suggested_conduct_grade': suggested_grade,
                'suggested_conduct_remark': suggested_remark,
                'incident_count': incident_count,
            }
        }
