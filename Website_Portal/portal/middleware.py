from django.contrib import messages
from django.shortcuts import redirect
from django.urls import resolve, reverse
from .tenant_context import set_current_school_id, clear_current_school_id, get_current_school_id


class TenantMiddleware:
    """
    Identifies the tenant (school) for each request and sets the global 
    tenant context for downstream processing and query filtering.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        school_id = None
        
        # 1. Identify context school from header or subdomain
        header_school_id = request.headers.get('X-School-ID')
        if header_school_id and header_school_id.isdigit():
            school_id = int(header_school_id)
            
        if not school_id:
            from accounts.models import School
            host = request.get_host().split(':')[0].lower()
            
            # Extract subdomain correctly
            from django.conf import settings
            parent_host = getattr(settings, 'PARENT_HOST', 'genesisengine.org')
            
            if host == parent_host or host == f"www.{parent_host}":
                subdomain = 'www'
            elif host.endswith(f".{parent_host}"):
                subdomain = host.replace(f".{parent_host}", "")
            else:
                # Fallback for localhost or other domains
                parts = host.split('.')
                subdomain = parts[0]
                
            if subdomain not in ['localhost', 'www', '127', '0']:
                school = School.objects.filter(subdomain=subdomain).first()
                if school:
                    school_id = school.id

        # 2. Security Guard: Cross-tenant verification and Genesis Root identification
        from .tenant_context import set_genesis_context
        
        if request.user.is_authenticated:
            user_school_id = getattr(request.user, 'school_id', None)
            
            # Identify GENESIS ROOT (Platform Admin)
            # A superuser is granted root access ONLY if they are not bound to a specific school
            # AND they are not currently accessing a specific school's subdomain.
            if request.user.is_superuser and user_school_id is None and school_id is None:
                set_genesis_context(True)
            else:
                set_genesis_context(False)
                
                # If the user has a school but matches neither the context nor the request 
                if user_school_id and school_id and user_school_id != school_id:
                    from django.contrib.auth import logout
                    logout(request)
                    clear_current_school_id()
                    from django.core.exceptions import PermissionDenied
                    raise PermissionDenied("Cross-tenant access detected. Even as a superuser, you are restricted to your institution.")
                
                # If the user is authenticated and school-bound, their profile's school always takes priority
                if user_school_id:
                    school_id = user_school_id

        # Set the context
        set_current_school_id(school_id)
        request.school_id = school_id

        try:
            response = self.get_response(request)
        finally:
            # Always clear thread-local context after request is done
            clear_current_school_id()
            
        return response
