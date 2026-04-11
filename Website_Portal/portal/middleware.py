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
            '/admin/portal/academicyear/',
            '/admin/portal/academicterm/',
        ]

        # Only enforce rules within the admin boundary and skip auth/setup paths
        if path.startswith('/admin/') and not any(path.startswith(x) for x in setup_bypass_prefixes):
            
            # Allow static files and autocomplete/jsi18n if needed (just in case they fire)
            if not getattr(request, 'user', None):
                return self.get_response(request)

            if request.user.is_authenticated and request.user.is_staff:
                from django.core.cache import cache
                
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
