from django.contrib.auth.backends import ModelBackend
from django.contrib.auth import get_user_model
from portal.tenant_context import get_current_school_id

class TenantModelBackend(ModelBackend):
    """
    Custom authentication backend that scopes user lookup to the current 
    tenant (school) context derived from the subdomain/header.
    """
    def authenticate(self, request, username=None, password=None, **kwargs):
        UserModel = get_user_model()
        school_id = get_current_school_id()
        
        if username is None:
            username = kwargs.get('username') or kwargs.get(UserModel.USERNAME_FIELD)
            
        try:
            from .models import School
            target_school = None
            
            # --- 1. RESOLVE THE SCHOOL SCOPE ---
            # Step A: Resolve from context (subdomain in URL)
            if school_id:
                target_school = School.objects.filter(id=school_id).first()
            
            # Step B: Resolve from handle if context is missing or if handle has its own domain
            if '@' in username:
                parts = username.split('@')
                handle_subdomain = parts[-1]
                # If handle has a domain, it ALWAYS defines the scope
                handle_school = School.objects.filter(subdomain=handle_subdomain).first()
                if handle_school:
                    target_school = handle_school
                    school_id = target_school.id # Sync context with handle

            # --- 2. RETRIEVE AND VALIDATE USER ---
            if target_school:
                # Institutional Auth Flow
                if '@' in username:
                    # Enforce that the handle matches the school we've identified
                    if not username.endswith(f"@{target_school.subdomain}"):
                        UserModel().set_password(password)
                        return None
                    handle = username
                else:
                    # Append institutional suffix to simple usernames
                    handle = f"{username}@{target_school.subdomain}"
                
                # Fetch user strictly scoped to the discovered school
                # We use unfiltered_objects to bypass any thread-local manager interference
                try:
                    user = UserModel.unfiltered_objects.get(username_handle=handle, school=target_school)
                except UserModel.DoesNotExist:
                    # Check if it's a global superuser who happens to use this handle
                    user = UserModel.unfiltered_objects.get(username_handle=handle)
                    if not user.is_superuser:
                        raise
            else:
                # Global Mode: Internal platform administrators only
                user = UserModel.unfiltered_objects.get(username_handle=username)
                if not user.is_superuser:
                    # Regular users MUST be identified with a school
                    return None

            # --- 3. FINAL SECURITY GUARD ---
            if user.check_password(password) and self.user_can_authenticate(user):
                # Cross-Tenant Rejection:
                # If we are physically on a subdomain, the user MUST belong to it
                context_school_id = get_current_school_id()
                if context_school_id and user.school_id != context_school_id and not user.is_superuser:
                    return None
                    
                return user
                
        except (UserModel.DoesNotExist, School.DoesNotExist):
            UserModel().set_password(password)
            return None
        
        return None

    def get_user(self, user_id):
        """
        Retrieves the user by PK using unfiltered objects.
        This ensures the session persists even if no school context is active.
        """
        UserModel = get_user_model()
        try:
            return UserModel.unfiltered_objects.get(pk=user_id)
        except UserModel.DoesNotExist:
            return None

    def get_all_permissions(self, user_obj, obj=None):
        if not user_obj.is_active or user_obj.is_anonymous or obj is not None:
            return set()
        
        perms = super().get_all_permissions(user_obj, obj)
        
        # Merge permissions from custom roles
        for role in user_obj.roles.all():
            for perm in role.permissions.all():
                perms.add(f"{perm.content_type.app_label}.{perm.codename}")
                
        return perms

    def has_perm(self, user_obj, perm, obj=None):
        if not user_obj.is_active or user_obj.is_anonymous:
            return False
        # App-level admins automatically have all privileges within their tenant
        if getattr(user_obj, 'role', None) == 'ADMIN':
            return True
        return super().has_perm(user_obj, perm, obj)

    def has_module_perms(self, user_obj, app_label):
        if not user_obj.is_active or user_obj.is_anonymous:
            return False
        if getattr(user_obj, 'role', None) == 'ADMIN':
            return True
        return super().has_module_perms(user_obj, app_label)
