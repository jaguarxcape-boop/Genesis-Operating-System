from copy import copy
from datetime import timedelta

from accounts.models import School
from django.contrib.admin import AdminSite
from django.db.models import Count, Q
from django.utils import timezone
from students.models import StudentProfile
from staff.models import StaffProfile
from academics.models import AcademicYear, AcademicTerm

class PortalAdminSite(AdminSite):
    # High-Fidelity Branding
    site_header = "Genesis Engine | Institutional Control"
    site_title = "GenesisOs"
    index_title = "Institutional Command Center"

    def index(self, request, extra_context=None):
        extra_context = extra_context or {}
        from academics.models import Department, SchoolForm
        from accounts.models import School
        from portal.tenant_context import get_current_school_id
        
        school_id = get_current_school_id()
        
        # Base querysets
        student_qs = StudentProfile.objects.filter(is_active=True)
        teacher_qs = StaffProfile.objects.filter(is_active=True)
        dept_qs = Department.objects.all()
        form_qs = SchoolForm.objects.all()

        # If a school context is set, standard managers might already filter,
        # but we use explicit filtering for the "total schools" stat for superusers.
        from students.models import StudentEnrollment
        # Global Financial Metrics (Platform-Level - Finance module disabled)
        total_outstanding = 0
        total_credits = 0
        recent_payments = []

        extra_context.update({
            'total_students': student_qs.count(),
            'total_enrollments': StudentEnrollment.objects.count(),
            'total_teachers': teacher_qs.count(),
            'total_departments': dept_qs.count(),
            'total_forms': form_qs.count(),
            'active_year': AcademicYear.objects.filter(is_active=True).first(),
            'active_term': AcademicTerm.objects.filter(is_active=True).first(),
            'total_outstanding_fees': abs(float(total_outstanding)),
            'total_student_credits': float(total_credits),
            'recent_payments': recent_payments,
        })

        if request.user.is_superuser:
            extra_context['total_schools'] = School.objects.count()
            from lessons.models import PublicPlanGeneration
            from ai_coach_questions.models import PublicQuestionGeneration

            window_start = timezone.now() - timedelta(days=30)
            usage = PublicPlanGeneration.objects.filter(
                created_at__gte=window_start,
            ).aggregate(
                unique_visitors=Count(
                    'visitor_id',
                    filter=Q(status=PublicPlanGeneration.STATUS_SUCCEEDED),
                    distinct=True,
                ),
                successful_requests=Count(
                    'id',
                    filter=Q(status=PublicPlanGeneration.STATUS_SUCCEEDED),
                ),
                new_plans=Count(
                    'id',
                    filter=Q(
                        status=PublicPlanGeneration.STATUS_SUCCEEDED,
                        is_regeneration=False,
                    ),
                ),
                regenerations=Count(
                    'id',
                    filter=Q(
                        status=PublicPlanGeneration.STATUS_SUCCEEDED,
                        is_regeneration=True,
                    ),
                ),
                failed_requests=Count(
                    'id',
                    filter=Q(status=PublicPlanGeneration.STATUS_FAILED),
                ),
                feedback_responses=Count('feedback', distinct=True),
                helpful_responses=Count(
                    'feedback',
                    filter=Q(feedback__helpful=True),
                    distinct=True,
                ),
            )
            usage['feedback_rate'] = (
                round(usage['feedback_responses'] * 100 / usage['successful_requests'], 1)
                if usage['successful_requests']
                else 0
            )
            usage['helpful_rate'] = (
                round(usage['helpful_responses'] * 100 / usage['feedback_responses'], 1)
                if usage['feedback_responses']
                else 0
            )
            usage['window_days'] = 30
            extra_context['public_learner_planner'] = usage

            # Aggregate 30-day Question Generator metrics
            from django.db.models import Avg, Sum
            q_usage = PublicQuestionGeneration.objects.filter(
                created_at__gte=window_start,
            ).aggregate(
                unique_visitors=Count(
                    'visitor_id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                    distinct=True,
                ),
                successful_requests=Count(
                    'id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                failed_requests=Count(
                    'id',
                    filter=Q(status=PublicQuestionGeneration.STATUS_FAILED),
                ),
                total_questions=Sum(
                    'quantity_generated',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                projection_sessions=Count(
                    'id',
                    filter=Q(launched_projection=True),
                ),
                word_exports=Count(
                    'id',
                    filter=Q(exported_word_doc=True),
                ),
                avg_quality=Avg(
                    'avg_quality_score',
                    filter=Q(status=PublicQuestionGeneration.STATUS_SUCCEEDED),
                ),
                feedback_responses=Count('feedback', distinct=True),
                helpful_responses=Count(
                    'feedback',
                    filter=Q(feedback__helpful=True),
                    distinct=True,
                ),
            )
            q_usage['total_questions'] = q_usage['total_questions'] or 0
            q_usage['avg_quality'] = round(q_usage['avg_quality'], 1) if q_usage['avg_quality'] is not None else 0.0
            q_usage['projection_rate'] = (
                round(q_usage['projection_sessions'] * 100 / q_usage['successful_requests'], 1)
                if q_usage['successful_requests']
                else 0
            )
            q_usage['feedback_rate'] = (
                round(q_usage['feedback_responses'] * 100 / q_usage['successful_requests'], 1)
                if q_usage['successful_requests']
                else 0
            )
            q_usage['helpful_rate'] = (
                round(q_usage['helpful_responses'] * 100 / q_usage['feedback_responses'], 1)
                if q_usage['feedback_responses']
                else 0
            )
            q_usage['window_days'] = 30
            extra_context['public_question_generator'] = q_usage

        return super().index(request, extra_context)

    def get_app_list(self, request, fill_fields=None):
        """
        Custom ordering for the command center to prioritize academic flow.
        """
        app_list = super().get_app_list(request, fill_fields)
        
        # Priority mapping for the sidebar
        ordering = {
           "School":1, "AcademicYear": 2, "AcademicTerm": 3, "SchoolForm": 4,
            "Department": 5, "Subject": 6, "User": 7,
            "StudentProfile": 8, "StudentEnrollment": 9, "StaffProfile": 10,
        }
        
        for app in app_list:
            app['models'].sort(key=lambda x: ordering.get(x['object_name'], 99))
            
        return app_list

    def get_urls(self):
        """
        Dynamically sync with the default admin registry and add custom 
        Genesis shortcuts for faster institutional navigation.
        """
        from django.urls import path
        from django.shortcuts import redirect
        from django.contrib import admin
        
        # Copy any model registered to the default site that we don't already have
        # Must do this BEFORE calling super().get_urls() so they are included in generated patterns
        for model, admin_obj in admin.site._registry.items():
            if model not in self._registry:
                # Preserve each registration's configuration while binding its
                # views and URL reversals to this PortalAdminSite instance.
                model_admin = copy(admin_obj)
                model_admin.admin_site = self
                self._registry[model] = model_admin

        urls = super().get_urls()
        
        def enrollment_redirect(request):
            return redirect('portal_admin:students_studentenrollment_changelist')

        custom_urls = [
            path('enrollment/', self.admin_view(enrollment_redirect), name='quick_enrollment'),
        ]
                
        return custom_urls + urls

# Instantiate the named admin site
admin_site = PortalAdminSite(name='portal_admin')
