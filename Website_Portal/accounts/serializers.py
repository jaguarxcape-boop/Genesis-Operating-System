from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth import get_user_model

from accounts.security import (
    clear_login_failures,
    get_lockout_state,
    record_security_event,
    register_login_failure,
    resolve_request_school,
    seconds_until_lockout_expires,
)

User = get_user_model()

class TenantTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Subdomain-aware Token Serializer that bridges the gap between 
    React's 'username' field and Genesis OS's 'username_handle'.
    """
    username = serializers.CharField(write_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Mark the backend's internal Handle as NOT required in the input
        # because we will populate it from the 'username' field in validate()
        if self.username_field in self.fields:
            self.fields[self.username_field].required = False

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        # Enrich token with platform-wide context
        token['role'] = user.role
        token['school_id'] = user.school_id
        token['is_approved'] = user.is_approved
        return token

    def validate(self, attrs):
        request = self.context.get('request')
        # 1. Capture the raw input (usually 'admin')
        raw_username = attrs.get('username')
        school = resolve_request_school(request)
        resolved_identifier = raw_username

        if raw_username:
            # 2. Smart Resolver: If no institutional suffix is provided, auto-append one 
            # based on the current subdomain context.
            if '@' not in raw_username:
                from portal.tenant_context import get_current_school
                school = get_current_school()
                if school:
                    # Automatically bridge 'admin' -> 'admin@st-francis'
                    attrs['username'] = f"{raw_username}@{school.subdomain}"
            
            # 3. Translate: Map resolved input to the internal auth field
            resolved_identifier = attrs['username']
            attrs[self.username_field] = attrs.pop('username')

        school_id = school.id if school else None
        locked_until = get_lockout_state(resolved_identifier, school_id)
        if locked_until:
            retry_after_seconds = seconds_until_lockout_expires(locked_until)
            record_security_event(
                event_type='LOCKOUT',
                outcome='LOCKED',
                request=request,
                school=school,
                identifier=resolved_identifier,
                description='Blocked login attempt while lockout window was active.',
                metadata={'retry_after_seconds': retry_after_seconds},
            )
            raise AuthenticationFailed(
                f'Too many failed login attempts. Try again in {max(1, retry_after_seconds // 60)} minute(s).'
            )

        try:
            data = super().validate(attrs)
        except AuthenticationFailed:
            matched_user = User.unfiltered_objects.filter(username_handle=resolved_identifier).first()
            failures, locked_until = register_login_failure(resolved_identifier, school_id)
            record_security_event(
                event_type='LOGIN',
                outcome='FAILURE',
                request=request,
                school=school,
                user=matched_user,
                identifier=resolved_identifier,
                description='Invalid login credentials.',
                metadata={'failed_attempts': failures},
            )
            if locked_until:
                record_security_event(
                    event_type='LOCKOUT',
                    outcome='LOCKED',
                    request=request,
                    school=school,
                    user=matched_user,
                    identifier=resolved_identifier,
                    description='Account locked after repeated failed login attempts.',
                    metadata={'failed_attempts': failures, 'locked_until': locked_until.isoformat()},
                )
                raise AuthenticationFailed('Too many failed login attempts. Try again in 15 minute(s).')
            raise

        if not self.user.is_superuser and not getattr(self.user, 'is_approved', False):
            clear_login_failures(resolved_identifier, school_id)
            record_security_event(
                event_type='LOGIN',
                outcome='FAILURE',
                request=request,
                school=school,
                user=self.user,
                identifier=resolved_identifier,
                description='Login denied because the account is pending approval.',
            )
            raise AuthenticationFailed('Your account is pending approval. Please contact the administrator.')

        clear_login_failures(resolved_identifier, school_id)
        record_security_event(
            event_type='LOGIN',
            outcome='SUCCESS',
            request=request,
            school=school,
            user=self.user,
            identifier=resolved_identifier,
            description='Successful login.',
        )
        return data
