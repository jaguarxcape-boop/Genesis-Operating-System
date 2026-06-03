from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from accounts.models import User
from accounts.api.serializers import UserSerializer
from students.serializers import StudentProfileAdminSerializer
from staff.serializers import TeacherProfileAdminSerializer

from portal.api_mixins import TenantAwareViewSetMixin
from students.models import StudentProfile
from staff.models import TeacherProfile

from portal.api.permissions import (
    HasVPPermApproveUsers,
    HasVPPermManageStudents,
    HasVPPermManageStaff,
)


def _is_vp_teacher(request):
    if not getattr(request.user, "is_authenticated", False):
        return False
    if getattr(request.user, "role", None) != "TEACHER":
        return False
    teacher_profile = getattr(request.user, "teacher_profile", None)
    if not teacher_profile:
        return False
    return getattr(teacher_profile, "designation", None) == "VICE_PRINCIPAL"


class VPPendingUsersView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermApproveUsers]

    def get(self, request):
        school = getattr(request.user, "school", None)
        qs = User.objects.all()
        if school:
            qs = qs.filter(school=school)

        pending_users = qs.filter(is_approved=False, is_active=True)
        serializer = UserSerializer(pending_users, many=True)
        return Response(serializer.data)


class VPApproveUserView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermApproveUsers]

    def post(self, request, user_uuid=None):
        school = getattr(request.user, "school", None)
        qs = User.objects.all()
        if school:
            qs = qs.filter(school=school)

        try:
            user = qs.get(uuid=user_uuid)
            user.is_approved = True
            user.save(update_fields=["is_approved"])
            return Response({"detail": f"{user.get_full_name()} has been approved."})
        except (User.DoesNotExist, ValueError):
            return Response(
                {"detail": "Identification mismatch: User not found or invalid identifier provided."},
                status=status.HTTP_404_NOT_FOUND,
            )


class VPStudentProfilesView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermManageStudents]

    def get(self, request):
        school = getattr(request.user, "school", None)
        qs = StudentProfile.objects.all().select_related("user", "form", "department").order_by("-created_at")
        if school:
            qs = qs.filter(school=school)

        # Keep shapes consistent with admin: use admin serializer
        serializer = StudentProfileAdminSerializer(qs, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = StudentProfileAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # multi-tenant injection
        if hasattr(request.user, "school") and request.user.school:
            serializer.save(school=request.user.school)
        else:
            serializer.save()

        return Response(serializer.data, status=status.HTTP_201_CREATED)


class VPStudentProfileDetailView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermManageStudents]

    def patch(self, request, uuid=None):
        school = getattr(request.user, "school", None)
        qs = StudentProfile.objects.all().select_related("user", "form", "department").order_by("-created_at")
        if school:
            qs = qs.filter(school=school)

        profile = qs.get(uuid=uuid)
        serializer = StudentProfileAdminSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class VPValidateStudentCredentialsView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermManageStudents]

    def post(self, request):
        school = getattr(request.user, "school", None)
        serializer_payload = request.data or {}

        first_name = serializer_payload.get("first_name", "")
        last_name = serializer_payload.get("last_name", "")
        proposed_username = serializer_payload.get("username")
        email = serializer_payload.get("email")

        proposals = StudentProfileAdminSerializer.propose_credentials(
            school=school,
            first_name=first_name,
            last_name=last_name,
            proposed_username=proposed_username,
            email=email,
        )
        return Response(proposals)


class VPStaffProfilesView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermManageStaff]

    def get(self, request):
        school = getattr(request.user, "school", None)
        qs = TeacherProfile.objects.all().select_related("user", "department").order_by("-created_at")
        if school:
            qs = qs.filter(school=school)

        serializer = TeacherProfileAdminSerializer(qs, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = TeacherProfileAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if hasattr(request.user, "school") and request.user.school:
            serializer.save(school=request.user.school)
        else:
            serializer.save()

        return Response(serializer.data, status=status.HTTP_201_CREATED)


class VPStaffProfileDetailView(APIView):
    permission_classes = [IsAuthenticated, HasVPPermManageStaff]

    def patch(self, request, uuid=None):
        school = getattr(request.user, "school", None)
        qs = TeacherProfile.objects.all().select_related("user", "department").order_by("-created_at")
        if school:
            qs = qs.filter(school=school)

        profile = qs.get(uuid=uuid)
        serializer = TeacherProfileAdminSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
