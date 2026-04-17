from django.contrib import messages
from django.shortcuts import redirect
from django.urls import resolve, reverse


class SetupRequirementMiddleware:
    """
    Middleware that forces administrators to set up an active Academic Year 
    and Academic Term before they can access the rest of the portal.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path
        setup_bypass_prefixes = [
            '/admin/login/',
            '/admin/logout/',
            '/admin/setup-wizard/',
            '/admin/promotions/',
            '/admin/portal/academicyear/',
            '/admin/portal/academicterm/',
        ]

        # Only enforce rules within the admin boundary and skip auth/setup paths
        if path.startswith('/admin/') and not any(path.startswith(x) for x in setup_bypass_prefixes):
            
            # Allow static files and autocomplete/jsi18n if needed (just in case they fire)
            if not getattr(request, 'user', None):
                return self.get_response(request)

            if request.user.is_authenticated and request.user.is_staff:
                from .academic_cycle import apply_academic_rollover
                from django.core.cache import cache

                rollover_status = apply_academic_rollover()
                request.academic_rollover_status = rollover_status
                self._queue_rollover_messages(request, rollover_status)
                
                # Check cache first for high performance
                setup_complete = cache.get('portal_setup_complete')
                
                if not setup_complete:
                    # Import inside to prevent app-registry not ready errors
                    from portal.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject
                    
                    has_active_year = AcademicYear.objects.filter(is_active=True).exists()
                    has_active_term = AcademicTerm.objects.filter(is_active=True).exists()
                    has_dept = Department.objects.exists()
                    has_form = SchoolForm.objects.exists()
                    has_subject = Subject.objects.exists()

                    setup_complete = all([has_active_year, has_active_term, has_dept, has_form, has_subject])
                    
                    if setup_complete:
                        # Cache for 1 hour; invalidate on model save via signals
                        cache.set('portal_setup_complete', True, 3600)

                if not setup_complete:
                    return redirect('portal_admin:setup_wizard')

        response = self.get_response(request)
        return response

    def _queue_rollover_messages(self, request, rollover_status):
        if rollover_status.rolled_over:
            prior_key = request.session.get('portal_rollover_notice')
            if prior_key != rollover_status.rollover_key:
                messages.warning(request, rollover_status.rollover_message)
                request.session['portal_rollover_notice'] = rollover_status.rollover_key

        if rollover_status.warning_due:
            prior_key = request.session.get('portal_rollover_warning')
            if prior_key != rollover_status.warning_key:
                messages.warning(request, rollover_status.warning_message)
                request.session['portal_rollover_warning'] = rollover_status.warning_key
