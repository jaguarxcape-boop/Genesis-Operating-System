from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.shortcuts import get_object_or_404
from .models import School

class TenantConfigView(APIView):
    """
    Public endpoint to fetch school branding and configuration by subdomain.
    This allows the frontend to hydrate colors, logos, and names BEFORE login.
    """
    authentication_classes = []  # Publicly accessible
    permission_classes = []

    def get(self, request):
        subdomain = request.query_params.get('subdomain')
        
        if not subdomain:
            return Response({"error": "Subdomain is required"}, status=status.HTTP_400_BAD_REQUEST)
        
        # Enforce case-insensitive and whitespace-resilient lookup
        subdomain = subdomain.strip().lower()
        school = School.objects.filter(subdomain__iexact=subdomain).first()
        
        if not school:
            return Response({"error": "School not found"}, status=status.HTTP_404_NOT_FOUND)
        
        return Response({
            "id": school.id,
            "uuid": school.uuid,
            "name": school.name,
            "subdomain": school.subdomain,
            "logoUrl": request.build_absolute_uri(school.logo.url) if school.logo else None,
            "primaryColor": getattr(school, 'primary_color', '#06b6d4'),
            "motto": getattr(school, 'motto', ''),
            "address": getattr(school, 'address', ''),
            "phone": getattr(school, 'phone_number', ''),
            "email": getattr(school, 'contact_email', ''),
            "resultsWithholdingThreshold": float(school.results_withholding_threshold),
        })
