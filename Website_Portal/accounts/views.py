from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.models import User, School
from accounts.security import (
    record_security_event,
    get_lockout_state,
    register_login_failure,
    seconds_until_lockout_expires,
    clear_login_failures
)
from .serializers import TenantTokenObtainPairSerializer
from .api.serializers import UserSerializer, SchoolSerializer
from portal.api.throttles import LoginRateThrottle, TokenRefreshRateThrottle
from portal.api.permissions import HasRequiredPermission

class InternalAdminPermission(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == User.Role.ADMIN


def is_genesis_root_admin(user):
    return bool(
        user
        and user.is_authenticated
        and user.is_superuser
        and getattr(user, 'school_id', None) is None
    )


class SchoolViewSet(viewsets.ModelViewSet):
    """
    Standard school management ViewSet.
    """
    queryset = School.objects.all()
    serializer_class = SchoolSerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'accounts.manage_school_settings',
        'retrieve': 'accounts.manage_school_settings',
        'update': 'accounts.manage_school_settings',
        'partial_update': 'accounts.manage_school_settings',
    }

    def get_queryset(self):
        # Only genesis-root admins should see all schools.
        if is_genesis_root_admin(self.request.user):
            return School.objects.all().order_by('name')

        school_id = getattr(self.request.user, 'school_id', None)
        if not school_id:
            return School.objects.none()

        return School.objects.filter(id=self.request.user.school_id)
  
class UserViewSet(viewsets.ModelViewSet):
    """
    Standard user management ViewSet.
    """

    serializer_class = UserSerializer
    permission_classes = [HasRequiredPermission]
    required_permissions = {
        'list': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'retrieve': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'pending': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'approve': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'approve_all': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'create': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'update': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'partial_update': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
        'destroy': ['accounts.manage_users_roles', 'students.manage_student_records', 'students.manage_admissions_records', 'staff.manage_staff_records', 'staff.manage_staff'],
    }
    lookup_field = 'uuid'



    def perform_create(self, serializer):
        role = serializer.validated_data.get('role')
        if role == User.Role.STAFF:
            user = self.request.user
            if getattr(user, 'role', None) != 'ADMIN' and not user.is_superuser:
                if not (user.has_perm('staff.manage_staff_records') or user.has_perm('staff.manage_staff') or user.has_perm('accounts.manage_users_roles')):
                    from rest_framework.exceptions import PermissionDenied
                    raise PermissionDenied('You do not have permission to create staff user accounts.')
        serializer.save()

    def perform_update(self, serializer):
        user = self.request.user
        target_instance = serializer.instance
        is_admin = getattr(user, 'role', None) == 'ADMIN' or user.is_superuser

        # 1. Self-Mutation Block
        if target_instance == user and not is_admin:
            if 'roles' in serializer.validated_data or 'role' in serializer.validated_data or 'is_approved' in serializer.validated_data:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('Self-privilege escalation is forbidden. You cannot alter your own roles or access status.')

        # 2. Target Hierarchy Guard
        if (target_instance.role == User.Role.ADMIN or target_instance.is_superuser) and not is_admin:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Target account is above your clearance level.')

        role = serializer.validated_data.get('role') or target_instance.role
        if role == User.Role.STAFF and not is_admin:
            if not (user.has_perm('staff.manage_staff_records') or user.has_perm('staff.manage_staff') or user.has_perm('accounts.manage_users_roles')):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('You do not have permission to modify staff user accounts.')
        serializer.save()

    def get_queryset(self):
        user = self.request.user
        if is_genesis_root_admin(user):
            qs = User.objects.all().order_by('id')
        else:
            school_id = getattr(user, 'school_id', None)
            if not school_id:
                return User.objects.none()
            qs = User.objects.filter(school_id=school_id).order_by('id')

        # Role-based queryset isolation for delegated managers
        is_admin = getattr(user, 'role', None) == 'ADMIN' or user.is_superuser
        if not is_admin:
            has_student_perm = (
                user.has_perm('students.manage_student_records')
                or user.has_perm('students.manage_admissions_records')
                or user.has_perm('accounts.manage_admissions')
            )
            has_staff_perm = (
                user.has_perm('staff.manage_staff_records')
                or user.has_perm('staff.manage_staff')
            )

            if has_student_perm and not has_staff_perm:
                qs = qs.filter(role=User.Role.STUDENT)
            elif has_staff_perm and not has_student_perm:
                qs = qs.filter(role=User.Role.STAFF)
            elif not has_student_perm and not has_staff_perm:
                qs = qs.none()
            else:
                qs = qs.exclude(role=User.Role.ADMIN).exclude(is_superuser=True)

        return qs

    @action(detail=False, methods=["get"], url_path="pending")
    def pending(self, request):
        """Returns users awaiting approval for the current school."""
        pending_users = self.get_queryset().filter(
           is_approved=False, is_active=True
        )
        serializer = self.get_serializer(pending_users, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, uuid=None):
        """Approve a pending user using their unique identity token (UUID)."""
        try:
            # Approval must stay inside the admin's allowed school scope.
            user = self.get_queryset().get(uuid=uuid)
            user.is_approved = True
            user.save(update_fields=["is_approved"])
            return Response({"detail": f"{user.get_full_name()} has been approved."})
        except (User.DoesNotExist, ValueError):
            return Response(
                {"detail": "Identification mismatch: User not found or invalid identifier provided."}, 
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {"detail": f"An unexpected protocol error occurred: {str(e)}"}, 
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=False, methods=["post"], url_path="approve-all")
    def approve_all(self, request):
        """Approve all pending users awaiting approval for the current school."""
        try:
            pending_users = self.get_queryset().filter(is_approved=False, is_active=True)
            count = 0
            for user in pending_users:
                user.is_approved = True
                user.save(update_fields=["is_approved"])
                count += 1
            return Response({"detail": f"Successfully approved {count} user(s).", "count": count})
        except Exception as e:
            return Response(
                {"detail": f"An unexpected protocol error occurred: {str(e)}"},
                status=status.HTTP_400_BAD_REQUEST
            )

   
class TenantTokenObtainPairView(TokenObtainPairView):
    """
    Subdomain-aware JWT Token view that bridges labels between
    React (Vite) and GenesisOs (Django).
    """

    serializer_class = TenantTokenObtainPairSerializer
    # throttle_classes = [LoginRateThrottle]


class VerifyOTPView(APIView):
    """
    Verifies the SMS OTP and issues JWT tokens if valid.
    """
    # throttle_classes = [LoginRateThrottle]
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        username_handle = request.data.get('username_handle')
        otp_code = request.data.get('otp')

        if not username_handle or not otp_code:
            return Response({'detail': 'Both username_handle and otp are required.'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.unfiltered_objects.filter(username_handle=username_handle).first()
        if not user:
            return Response({'detail': 'Invalid user.'}, status=status.HTTP_400_BAD_REQUEST)

        locked_until = get_lockout_state(username_handle, user.school_id)
        if locked_until:
            retry_after_seconds = seconds_until_lockout_expires(locked_until)
            record_security_event(
                event_type='LOCKOUT',
                outcome='LOCKED',
                request=request,
                user=user,
                identifier=username_handle,
                description='Blocked OTP attempt while lockout window was active.',
                metadata={'retry_after_seconds': retry_after_seconds},
            )
            return Response({'detail': f'Too many failed attempts. Try again in {max(1, retry_after_seconds // 60)} minute(s).'}, status=status.HTTP_403_FORBIDDEN)

        from accounts.models import OneTimePassword
        from django.contrib.auth.hashers import check_password
        
        # Get the latest OTP
        otp_record = OneTimePassword.objects.filter(user=user).order_by('-created_at').first()

        if not otp_record or not otp_record.is_valid():
            return Response({'detail': 'Invalid or expired OTP session.'}, status=status.HTTP_400_BAD_REQUEST)

        # Basic brute force protection (lockout after 3 attempts)
        if otp_record.attempt_count >= 3:
            otp_record.is_used = True
            otp_record.save()
            return Response({'detail': 'Too many failed attempts. Please request a new OTP.'}, status=status.HTTP_400_BAD_REQUEST)

        # Verify Code
        if not check_password(otp_code, otp_record.code):
            otp_record.attempt_count += 1
            otp_record.save()
            
            failures, new_locked_until = register_login_failure(username_handle, user.school_id)
            if new_locked_until:
                record_security_event(
                    event_type='LOCKOUT',
                    outcome='LOCKED',
                    request=request,
                    user=user,
                    identifier=username_handle,
                    description='Account locked after repeated failed OTP attempts.',
                    metadata={'failed_attempts': failures, 'locked_until': new_locked_until.isoformat()},
                )
                return Response({'detail': 'Too many failed login attempts. Try again in 15 minute(s).'}, status=status.HTTP_403_FORBIDDEN)
                
            return Response({'detail': 'Invalid OTP code.'}, status=status.HTTP_400_BAD_REQUEST)

        # Mark OTP as used
        otp_record.is_used = True
        otp_record.save()
        clear_login_failures(username_handle, user.school_id)

        # Generate tokens
        # We instantiate the serializer with skip_otp to bypass the OTP generation logic
        serializer = TenantTokenObtainPairSerializer(context={'request': request, 'skip_otp': True})
        refresh = serializer.get_token(user)

        record_security_event(
            event_type='LOGIN',
            outcome='SUCCESS',
            request=request,
            user=user,
            identifier=username_handle,
            description='Successful login via OTP.',
        )

        return Response({
            'refresh': str(refresh),
            'access': str(refresh.access_token),
        }, status=status.HTTP_200_OK)


class TenantTokenRefreshView(TokenRefreshView):
    # throttle_classes = [TokenRefreshRateThrottle]

    def post(self, request, *args, **kwargs):
        refresh_token = request.data.get('refresh')
        token_owner = None

        if refresh_token:
            try:
                token_owner = User.unfiltered_objects.filter(
                    pk=RefreshToken(refresh_token).get('user_id')
                ).first()
            except Exception:
                token_owner = None

        try:
            response = super().post(request, *args, **kwargs)
        except InvalidToken:
            record_security_event(
                event_type='TOKEN_REFRESH',
                outcome='FAILURE',
                request=request,
                user=token_owner,
                description='Refresh token exchange failed.',
            )
            raise

        record_security_event(
            event_type='TOKEN_REFRESH',
            outcome='SUCCESS',
            request=request,
            user=token_owner,
            description='Access token refreshed successfully.',
        )
        return response


class CurrentUserView(APIView):
    """
    Returns the serialized profile for the currently logged-in user.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


class LogoutView(APIView):
    """
    Handles secure logout by blacklisting the refresh token.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            refresh_token = request.data.get("refresh")
            if not refresh_token:
                return Response(
                    {"detail": "Refresh token is required"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            token = RefreshToken(refresh_token)
            token.blacklist()
            record_security_event(
                event_type='LOGOUT',
                outcome='SUCCESS',
                request=request,
                user=request.user,
                description='User logged out successfully.',
            )
            return Response(
                {"detail": "Successfully logged out"}, status=status.HTTP_200_OK
            )
        except Exception as e:
            record_security_event(
                event_type='LOGOUT',
                outcome='FAILURE',
                request=request,
                user=request.user,
                description='Logout request could not blacklist the refresh token.',
                metadata={'error': str(e)},
            )
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
