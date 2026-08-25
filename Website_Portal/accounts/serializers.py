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
    React's 'username' field and GenesisOs's 'username_handle'.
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

        # OTP Check for ADMINs
        if self.user.role == User.Role.ADMIN and not self.context.get('skip_otp'):
            from django.utils import timezone
            from datetime import timedelta
            from accounts.models import OneTimePassword
            from rest_framework.exceptions import ValidationError
            import random
            
            if not hasattr(self.user, 'admin_profile') or not self.user.admin_profile.phone_number:
                raise ValidationError({'detail': 'Account configuration incomplete. Please contact the system administrator.'})

            recent_otps = OneTimePassword.objects.filter(
                user=self.user, 
                created_at__gte=timezone.now() - timedelta(minutes=15)
            ).order_by('-created_at')
            
            # --- TEMPORARILY DISABLED RATE LIMITING ---
            # if recent_otps.count() >= 3:
            #     raise ValidationError({'detail': 'Too many OTP requests. Please try again in 15 minutes.'})
                
            # if recent_otps.exists():
            #     last_otp = recent_otps.first()
            #     if timezone.now() < last_otp.created_at + timedelta(seconds=60):
            #         raise ValidationError({'detail': 'Please wait 60 seconds before requesting a new OTP.'})
            # ------------------------------------------

            from .otp_dispatchers import HubtelSMSDispatcher, TwilioWhatsAppDispatcher
            from django.contrib.auth.hashers import make_password
            import random
            
            # Generate a random 4-digit code
            code = f"{random.randint(0, 9999):04d}"
            hashed_code = make_password(code)
            
            ph = self.user.admin_profile.phone_number
            
            # Determine Delivery Channel
            request = self.context.get('request')
            delivery_channel = request.data.get('delivery_channel', 'SMS') if request else 'SMS'
            
            dispatcher = None
            if delivery_channel == 'WHATSAPP':
                dispatcher = TwilioWhatsAppDispatcher()
            else:
                dispatcher = HubtelSMSDispatcher()
                
            try:
                dispatcher.send(phone_number=ph, code=code, user=self.user)
            except Exception as e:
                # If WhatsApp fails, we could theoretically fallback to SMS automatically here,
                # but we will just return the error for now as per design.
                raise ValidationError({'detail': str(e)})
            
            OneTimePassword.objects.create(
                user=self.user,
                code=hashed_code,
                delivery_channel=delivery_channel,
                expires_at=timezone.now() + timedelta(minutes=5)
            )
            
            phone_hint = ph[:4] + "***" + ph[-3:] if len(ph) >= 7 else "***"
                
            raise ValidationError({
                'requires_otp': True,
                'username_handle': self.user.username_handle,
                'phone_hint': phone_hint,
                'detail': f'OTP sent via {delivery_channel}.'
            })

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
