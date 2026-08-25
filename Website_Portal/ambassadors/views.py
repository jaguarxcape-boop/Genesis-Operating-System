from rest_framework import viewsets, views
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.db.models import Sum

from accounts.models import User
from marketing.models import InstitutionalLead
from .models import ReferralLink, CommissionRecord
from .serializers import (
    ReferralLinkSerializer, 
    CommissionRecordSerializer, 
    AmbassadorLeadSerializer,
    AmbassadorLeadCreateSerializer
)

class IsAmbassador(IsAuthenticated):
    def has_permission(self, request, view):
        is_auth = super().has_permission(request, view)
        return is_auth and getattr(request.user, 'role', '') == User.Role.AMBASSADOR

from rest_framework import status
from rest_framework.permissions import AllowAny

from .serializers import AmbassadorRegistrationSerializer

class AmbassadorRegistrationView(views.APIView):
    permission_classes = [AllowAny]
    
    def post(self, request):
        serializer = AmbassadorRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response({"detail": "Registration successful. Pending verification."}, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class AmbassadorDashboardView(views.APIView):
    """
    Returns aggregated stats for the Ambassador Dashboard.
    """
    permission_classes = [IsAmbassador]

    def get(self, request):
        profile = getattr(request.user, 'ambassador_profile', None)
        onboarding_status = profile.onboarding_status if profile else 'PENDING_VERIFICATION'

        # Fetch referral link regardless of active status so we can show it to verified users
        try:
            link = ReferralLink.objects.get(ambassador=request.user)
            referral_link_data = ReferralLinkSerializer(link).data
        except ReferralLink.DoesNotExist:
            referral_link_data = None

        if onboarding_status != 'ACTIVE':
            return Response({
                'onboarding_status': onboarding_status,
                'stats': None,
                'referral_link': referral_link_data
            })

        leads = InstitutionalLead.objects.filter(referred_by=request.user)
        total_leads = leads.count()
        leads_won = leads.filter(status__in=[InstitutionalLead.StatusChoices.APPROVED, InstitutionalLead.StatusChoices.READY_FOR_APPROVAL]).count()
        leads_pending = total_leads - leads_won
        
        commissions = CommissionRecord.objects.filter(ambassador=request.user)
        total_earnings = commissions.aggregate(Sum('amount'))['amount__sum'] or 0.00
        pending_payouts = commissions.filter(status=CommissionRecord.StatusChoices.PENDING).aggregate(Sum('amount'))['amount__sum'] or 0.00

        # If we reach here (ACTIVE), ensure the link exists if it somehow didn't
        if not referral_link_data:
            link, _ = ReferralLink.objects.get_or_create(
                ambassador=request.user,
                defaults={'code': f"AMB-{request.user.id or request.user.username[:4].upper()}"}
            )
            referral_link_data = ReferralLinkSerializer(link).data

        return Response({
            'onboarding_status': onboarding_status,
            'stats': {
                'total_leads': total_leads,
                'leads_won': leads_won,
                'leads_pending': leads_pending,
                'total_earnings': total_earnings,
                'pending_payouts': pending_payouts,
            },
            'referral_link': referral_link_data
        })

class AmbassadorLeadViewSet(viewsets.ModelViewSet):
    """
    Allows ambassadors to view only their own leads, or manually submit a new lead.
    """
    permission_classes = [IsAmbassador]
    lookup_field = 'uuid'

    def get_queryset(self):
        return InstitutionalLead.objects.filter(referred_by=self.request.user)

    def get_serializer_class(self):
        if self.action == 'create':
            return AmbassadorLeadCreateSerializer
        return AmbassadorLeadSerializer

    def perform_create(self, serializer):
        serializer.save(
            referred_by=self.request.user, 
            lead_source=InstitutionalLead.LeadSourceChoices.REFERRAL
        )

class AmbassadorCommissionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only view for an ambassador to see their commission history.
    """
    permission_classes = [IsAmbassador]
    serializer_class = CommissionRecordSerializer

    def get_queryset(self):
        return CommissionRecord.objects.filter(ambassador=self.request.user).order_by('-created_at')

from rest_framework.generics import RetrieveUpdateAPIView
from .serializers import AmbassadorProfileUpdateSerializer

class AmbassadorProfileView(RetrieveUpdateAPIView):
    """
    Retrieve or update the ambassador's own profile.
    """
    permission_classes = [IsAmbassador]
    serializer_class = AmbassadorProfileUpdateSerializer

    def get_object(self):
        return self.request.user
