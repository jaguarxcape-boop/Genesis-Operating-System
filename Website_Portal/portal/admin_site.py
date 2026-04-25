from accounts.models import School
from django.contrib.admin import AdminSite
from students.models import StudentProfile
from staff.models import TeacherProfile
from academics.models import AcademicYear, AcademicTerm

class PortalAdminSite(AdminSite):
    # High-Fidelity Branding
    site_header = "Genesis Engine | Institutional Control"
    site_title = "Genesis OS"
    index_title = "Institutional Command Center"

    def index(self, request, extra_context=None):
        extra_context = extra_context or {}
        from academics.models import Department, SchoolForm
        from accounts.models import School
        from portal.tenant_context import get_current_school_id
        
        school_id = get_current_school_id()
        
        # Base querysets
        student_qs = StudentProfile.objects.filter(is_active=True)
        teacher_qs = TeacherProfile.objects.filter(is_active=True)
        dept_qs = Department.objects.all()
        form_qs = SchoolForm.objects.all()

        # If a school context is set, standard managers might already filter,
        # but we use explicit filtering for the "total schools" stat for superusers.
        from students.models import StudentEnrollment
        from finance.models import StudentLedgerAccount, Transaction
        from django.db.models import Sum

        # Global Financial Metrics (Platform-Level)
        # Outstanding = Sum of negative balances (debt)
        # Credits = Sum of positive balances (overpayments/prepays)
        ledger_qs = StudentLedgerAccount.unfiltered_objects.all()
        total_outstanding = ledger_qs.filter(balance__lt=0).aggregate(Sum('balance'))['balance__sum'] or 0
        total_credits = ledger_qs.filter(balance__gt=0).aggregate(Sum('balance'))['balance__sum'] or 0
        
        # Recent platform-wide payments (Top 10)
        recent_payments = Transaction.unfiltered_objects.filter(
            transaction_type=Transaction.TransactionType.PAYMENT
        ).select_related('ledger__student__user', 'ledger__school').order_by('-timestamp')[:10]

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
            "StudentProfile": 8, "StudentEnrollment": 9, "TeacherProfile": 10,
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
                # We reuse the same admin instance to preserve configuration
                self._registry[model] = admin_obj

        urls = super().get_urls()
        
        def enrollment_redirect(request):
            return redirect('portal_admin:students_studentenrollment_changelist')

        custom_urls = [
            path('enrollment/', self.admin_view(enrollment_redirect), name='quick_enrollment'),
        ]
                
        return custom_urls + urls

# Instantiate the named admin site
admin_site = PortalAdminSite(name='portal_admin')
