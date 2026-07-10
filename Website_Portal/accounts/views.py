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
from accounts.security import record_security_event
from .serializers import TenantTokenObtainPairSerializer
from .api.serializers import UserSerializer, SchoolSerializer
from portal.api.throttles import LoginRateThrottle, TokenRefreshRateThrottle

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
    permission_classes = [InternalAdminPermission]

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
    permission_classes = [InternalAdminPermission]
    lookup_field = 'uuid'



    def get_queryset(self):
        if is_genesis_root_admin(self.request.user):
            return User.objects.all().order_by('id')

        school_id = getattr(self.request.user, 'school_id', None)
        if not school_id:
            return User.objects.none()

        return User.objects.filter(school_id=school_id).order_by('id')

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
    React (Vite) and Genesis OS (Django).
    """

    serializer_class = TenantTokenObtainPairSerializer
    throttle_classes = [LoginRateThrottle]


class TenantTokenRefreshView(TokenRefreshView):
    throttle_classes = [TokenRefreshRateThrottle]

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
