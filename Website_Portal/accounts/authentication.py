from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed
from rest_framework_simplejwt.settings import api_settings
from django.utils.translation import gettext_lazy as _
from portal.tenant_context import set_genesis_context, set_current_school_id

class TenantAwareJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication class that ensures Platform Users (Sales/Genesis Root)
    can be authenticated even if the TenantMiddleware has not set is_genesis_root=True.
    
    It also dynamically elevates the context to genesis_root if the authenticated user
    is a platform-level user (school_id is None).
    """
    
    def get_user(self, validated_token):
        """
        Attempts to find and return a user using the given validated token.
        """
        try:
            user_id = validated_token[api_settings.USER_ID_CLAIM]
        except KeyError:
            raise AuthenticationFailed(_("Token contained no recognizable user identification"))

        try:
            # We explicitly use unfiltered_objects so we can find Platform Users
            # (Sales / Root Admins) who don't have a school_id, bypassing the
            # default fail-closed TenantAwareManager.
            user = self.user_model.unfiltered_objects.get(**{api_settings.USER_ID_FIELD: user_id})
        except self.user_model.DoesNotExist:
            raise AuthenticationFailed(_("User not found"), code="user_not_found")

        if not user.is_active:
            raise AuthenticationFailed(_("User is inactive"), code="user_inactive")

        # Dynamically patch the request context if this is a platform-level user
        if user.school_id is None:
            # If the user has no school (like Sales or Root), they operate in the global context
            set_genesis_context(True)
            set_current_school_id(None)
        else:
            # Ensure the current thread context matches the authenticated user's school.
            # This protects against a token being used on a different subdomain (cross-tenant spoofing).
            from portal.tenant_context import get_current_school_id
            current_school = get_current_school_id()
            if current_school is not None and str(current_school) != str(user.school_id):
                raise AuthenticationFailed(_("Invalid tenant context for this token"), code="tenant_mismatch")
                
            set_genesis_context(False)
            set_current_school_id(user.school_id)

        return user
