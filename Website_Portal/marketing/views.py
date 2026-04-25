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
