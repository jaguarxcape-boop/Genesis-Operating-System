from rest_framework import viewsets, serializers, views, status
from rest_framework.response import Response
from rest_framework.decorators import action
from finance_enterprise.posting_models import PostingRule, FinancialEvent, FinancialEventType, FinancialEventStatus
from finance.posting_engine import PostingEngine
from portal.mixins import TenantAwareManager
from portal.middleware import TenantMiddleware

class PostingRuleSerializer(serializers.ModelSerializer):
    debit_account_code = serializers.CharField(source='debit_account.account_code', read_only=True)
    credit_account_code = serializers.CharField(source='credit_account.account_code', read_only=True)
    debit_account_name = serializers.CharField(source='debit_account.name', read_only=True)
    credit_account_name = serializers.CharField(source='credit_account.name', read_only=True)

    class Meta:
        model = PostingRule
        fields = [
            'id', 'event_type', 'priority', 
            'debit_account', 'debit_account_code', 'debit_account_name',
            'credit_account', 'credit_account_code', 'credit_account_name',
            'is_active', 'description'
        ]

class PostingRuleViewSet(viewsets.ModelViewSet):
    """
    API for managing Posting Rules.
    """
    serializer_class = PostingRuleSerializer

    def get_queryset(self):
        school = getattr(self.request, 'school', None)
        if not school:
            school_id = TenantMiddleware.get_current_school_id()
            from accounts.models import School
            school = School.unfiltered_objects.filter(id=school_id).first()
            
        if not school:
            return PostingRule.objects.none()
            
        return PostingRule.objects.filter(school=school)

    def perform_create(self, serializer):
        school = getattr(self.request, 'school', None)
        if not school:
            school_id = TenantMiddleware.get_current_school_id()
            from accounts.models import School
            school = School.unfiltered_objects.filter(id=school_id).first()
        serializer.save(school=school, created_by=self.request.user)

class FinancialEventSerializer(serializers.ModelSerializer):
    journal_number = serializers.CharField(source='journal_entry.journal_number', read_only=True)

    class Meta:
        model = FinancialEvent
        fields = [
            'id', 'event_type', 'source_reference', 'payload',
            'status', 'journal_entry', 'journal_number', 'error_message',
            'created_at'
        ]

class FinancialEventViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only API for viewing and retrying Financial Events.
    """
    serializer_class = FinancialEventSerializer

    def get_queryset(self):
        school = getattr(self.request, 'school', None)
        if not school:
            school_id = TenantMiddleware.get_current_school_id()
            from accounts.models import School
            school = School.unfiltered_objects.filter(id=school_id).first()
            
        if not school:
            return FinancialEvent.objects.none()
            
        return FinancialEvent.objects.filter(school=school)

    @action(detail=True, methods=['post'])
    def retry(self, request, pk=None):
        """
        Manually retries a failed financial event.
        """
        event = self.get_object()
        if event.status == FinancialEventStatus.POSTED:
            return Response({"error": "Event is already posted."}, status=status.HTTP_400_BAD_REQUEST)
            
        success = PostingEngine.process_event(event, performed_by=request.user)
        
        # Refresh from db to get latest status
        event.refresh_from_db()
        
        if success:
            return Response({"status": "Success", "event_status": event.status})
        else:
            return Response({"status": "Failed", "error_message": event.error_message}, status=status.HTTP_400_BAD_REQUEST)
