"""
portal/api/admin/security_views.py
Admin API views for security audit logs.
"""

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from django.db.models import Q

from accounts.models import SecurityAuditLog
from portal.tenant_context import get_current_school_id


class AdminSecurityLogsPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 100


class AdminSecurityLogsView(APIView):
    """
    GET /api/admin/security-logs/
    Returns a paginated list of security audit logs for the current tenant.
    Restricted to ADMIN users.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, 'role', None) != 'ADMIN' and not request.user.is_superuser:
            return Response({"detail": "Admin access required."}, status=403)
            
        school_id = get_current_school_id()
        queryset = SecurityAuditLog.objects.filter(school_id=school_id).order_by('-created_at')

        # Optional filtering
        search = request.query_params.get('search', '')
        if search:
            from accounts.models import User
            # Avoid cross-database JOINs by resolving IDs first
            matching_user_ids = User.objects.filter(
                Q(username__icontains=search) | Q(email__icontains=search)
            ).values_list('id', flat=True)

            queryset = queryset.filter(
                Q(identifier__icontains=search) | 
                Q(description__icontains=search) |
                Q(user_id__in=matching_user_ids)
            )
            
        event_type = request.query_params.get('event_type', '')
        if event_type:
            queryset = queryset.filter(event_type=event_type)

        # Pagination
        paginator = AdminSecurityLogsPagination()
        paginated_logs = paginator.paginate_queryset(queryset, request)
        
        data = []
        for log in paginated_logs:
            data.append({
                "id": log.id,
                "event_type": log.get_event_type_display() if hasattr(log, 'get_event_type_display') else log.event_type,
                "event_type_raw": log.event_type,
                "outcome": log.outcome,
                "identifier": log.identifier,
                "user_name": log.user.get_full_name() if log.user else None,
                "ip_address": log.ip_address,
                "description": log.description,
                "created_at": log.created_at,
            })
            
        return paginator.get_paginated_response(data)

