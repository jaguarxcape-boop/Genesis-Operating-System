from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle
from .models import InstitutionalLead
from .serializers import InstitutionalLeadSerializer

class LeadCaptureView(generics.CreateAPIView):
    """
    Public endpoint for capturing school registration leads from the landing page.
    Includes rate limiting to prevent spam.
    """
    queryset = InstitutionalLead.objects.all()
    serializer_class = InstitutionalLeadSerializer
    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle]

    def perform_create(self, serializer):
        referral_code = serializer.validated_data.pop('referral_code', None)
        lead = serializer.save()

        if referral_code:
            from ambassadors.models import ReferralLink
            try:
                link = ReferralLink.objects.get(code=referral_code)
                lead.referred_by = link.ambassador
                lead.lead_source = InstitutionalLead.LeadSourceChoices.REFERRAL
                lead.save(update_fields=['referred_by', 'lead_source'])
            except ReferralLink.DoesNotExist:
                pass # Gracefully handle invalid referral codes

from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from accounts.models import User
from .serializers import SalesLeadSerializer, LeadActivitySerializer
from .models import LeadActivity

class IsSalesOrAdmin(IsAuthenticated):
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        return getattr(request.user, 'role', '') in [User.Role.SALES, User.Role.ADMIN] or request.user.is_superuser

class SalesLeadViewSet(viewsets.ModelViewSet):
    """
    Internal API for Sales and Admins to manage leads.
    """
    queryset = InstitutionalLead.objects.all().prefetch_related('activities')
    serializer_class = SalesLeadSerializer
    permission_classes = [IsSalesOrAdmin]
    lookup_field = 'uuid'
    http_method_names = ['get', 'post', 'patch', 'head', 'options'] # Explicitly block DELETE

class LeadActivityViewSet(viewsets.ModelViewSet):
    queryset = LeadActivity.objects.all()
    serializer_class = LeadActivitySerializer
    permission_classes = [IsSalesOrAdmin]
    http_method_names = ['get', 'post', 'patch', 'head', 'options'] # Explicitly block DELETE

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.contrib.auth.password_validation import validate_password

class SalesProfileUpdateView(APIView):
    """
    Dedicated endpoint for Sales/Admin users to update their own profile.
    Bypasses the tenant-aware UserViewSet which requires a school_id.
    """
    permission_classes = [IsSalesOrAdmin]

    def patch(self, request):
        user = request.user
        
        # Self-Mutation Only
        first_name = request.data.get('first_name')
        last_name = request.data.get('last_name')
        email = request.data.get('email')
        password = request.data.get('password')

        if first_name is not None:
            user.first_name = first_name
        if last_name is not None:
            user.last_name = last_name
        if email is not None:
            user.email = email
            
        if password:
            try:
                validate_password(password, user)
                user.set_password(password)
            except Exception as e:
                from django.core.exceptions import ValidationError
                if isinstance(e, ValidationError):
                    return Response({"detail": " ".join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
                return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        user.save()
        return Response({"detail": "Profile updated successfully."})
