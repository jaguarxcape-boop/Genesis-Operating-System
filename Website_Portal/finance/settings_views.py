from rest_framework import views, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from accounts.models import School
from portal.tenant_context import get_current_school
from portal.api.permissions import HasRequiredPermission

class FinanceSettingsView(views.APIView):
    """
    API endpoint for managing school-level finance settings.
    Requires 'manage_school_settings' permission.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'GET': ['manage_school_settings'],
        'PUT': ['manage_school_settings'],
        'PATCH': ['manage_school_settings'],
    }

    def get(self, request):
        school = get_current_school()
        if not school:
            return Response({"error": "No active school context"}, status=status.HTTP_400_BAD_REQUEST)
            
        return Response({
            "is_advanced_finance_enabled": school.is_advanced_finance_enabled
        })

    def patch(self, request):
        school = get_current_school()
        if not school:
            return Response({"error": "No active school context"}, status=status.HTTP_400_BAD_REQUEST)
            
        if 'is_advanced_finance_enabled' in request.data:
            school.is_advanced_finance_enabled = request.data['is_advanced_finance_enabled']
            school.save(update_fields=['is_advanced_finance_enabled'])
            
        return Response({
            "is_advanced_finance_enabled": school.is_advanced_finance_enabled
        })
