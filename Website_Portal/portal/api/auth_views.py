from .common import *

class MeView(APIView):
    """
    GET /api/auth/me/
    PATCH /api/auth/me/

    Returns/Updates the authenticated user's profile including their role-specific
    profile (student or teacher) if one exists.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_throttles(self):
        if self.request.method == "PATCH":
            return [ProfileMutationThrottle()]
        return []

    def get(self, request):
        serializer = MeSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        from .api_serializers import UserUpdateSerializer

        old_email = request.user.email
        old_username = request.user.username
        serializer = UserUpdateSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            request.user.refresh_from_db()
            changed_fields = []
            if old_email != request.user.email:
                changed_fields.append("email")
            if old_username != request.user.username:
                changed_fields.append("username")

            if changed_fields:
                record_security_event(
                    event_type="IDENTITY_CHANGE",
                    outcome="SUCCESS",
                    request=request,
                    user=request.user,
                    description="Updated account identity fields.",
                    metadata={"changed_fields": changed_fields},
                )
            elif any(
                field in request.data
                for field in ["phone_number", "bio", "profile_picture"]
            ):
                record_security_event(
                    event_type="PROFILE_UPDATE",
                    outcome="INFO",
                    request=request,
                    user=request.user,
                    description="Updated profile details.",
                )
            # Return updated user data
            return Response(MeSerializer(request.user).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LogoutView(APIView):
    """
    POST /api/auth/logout/

    Accepts the refresh token in the request body and invalidates it.
    The client is responsible for discarding the access token from local storage.

    Request body:
        { "refresh": "<refresh_token>" }

    Response:
        204 No Content on success
        400 Bad Request if token is missing or already invalid
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "Refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            record_security_event(
                event_type="LOGOUT",
                outcome="SUCCESS",
                request=request,
                user=request.user,
                description="User logged out successfully.",
            )
        except Exception:
            # Token already expired or invalid — treat as successful logout
            record_security_event(
                event_type="LOGOUT",
                outcome="INFO",
                request=request,
                user=request.user,
                description="Logout completed after token was already expired or invalid.",
            )

        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordChangeView(APIView):
    """
    POST /api/auth/password/

    Allows authenticated users to change their password.
    Requires the old password for validation.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [SensitiveUserActionThrottle]

    def post(self, request):
        from .api_serializers import PasswordChangeSerializer

        serializer = PasswordChangeSerializer(
            data=request.data, context={"request": request}
        )
        if serializer.is_valid():
            user = request.user
            if not user.check_password(serializer.validated_data["old_password"]):
                record_security_event(
                    event_type="PASSWORD_CHANGE",
                    outcome="FAILURE",
                    request=request,
                    user=user,
                    description="Password change denied because the current password was incorrect.",
                )
                return Response(
                    {"old_password": "Old password is incorrect."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user.set_password(serializer.validated_data["new_password"])
            user.save()
            revoke_user_refresh_tokens(user)
            update_session_auth_hash(request, user)  # Keep the user logged in
            record_security_event(
                event_type="PASSWORD_CHANGE",
                outcome="SUCCESS",
                request=request,
                user=user,
                description="Password changed successfully and active refresh tokens were revoked.",
            )
            return Response(
                {"detail": "Password updated successfully."}, status=status.HTTP_200_OK
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)



