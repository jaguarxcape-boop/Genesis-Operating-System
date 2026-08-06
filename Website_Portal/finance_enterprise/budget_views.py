from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers

from finance_enterprise.budget_models import Budget, BudgetLine, BudgetRevision, BudgetTransfer
from .budget_engine import BudgetService, BudgetMonitoringService


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


# --- Serializers ---

class BudgetLineSerializer(serializers.ModelSerializer):
    effective_budget = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)
    remaining = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)
    utilization_percentage = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True)

    class Meta:
        model = BudgetLine
        fields = '__all__'


class BudgetSerializer(serializers.ModelSerializer):
    lines = BudgetLineSerializer(many=True, read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', default=None, read_only=True)

    class Meta:
        model = Budget
        fields = '__all__'


class BudgetRevisionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BudgetRevision
        fields = '__all__'


class BudgetTransferSerializer(serializers.ModelSerializer):
    class Meta:
        model = BudgetTransfer
        fields = '__all__'


# --- ViewSets ---

class BudgetViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return Budget.objects.none()
        return Budget.objects.filter(school=school).prefetch_related('lines')

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        budget = self.get_object()
        try:
            BudgetService.submit_budget(budget)
            return Response({'status': 'Submitted for approval'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        budget = self.get_object()
        try:
            BudgetService.approve_budget(budget, request.user)
            return Response({'status': 'Approved'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        budget = self.get_object()
        reason = request.data.get('reason', '')
        try:
            BudgetService.reject_budget(budget, reason)
            return Response({'status': 'Rejected'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['get'])
    def monitor(self, request, pk=None):
        budget = self.get_object()
        summary = BudgetMonitoringService.get_budget_summary(budget)
        return Response(summary)


class BudgetLineViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetLineSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return BudgetLine.objects.none()
        return BudgetLine.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class BudgetRevisionViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetRevisionSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']  # Read-only — revisions are created by services

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return BudgetRevision.objects.none()
        return BudgetRevision.objects.filter(school=school)


class BudgetTransferViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetTransferSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return BudgetTransfer.objects.none()
        return BudgetTransfer.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        transfer = self.get_object()
        try:
            BudgetService.process_transfer(transfer, request.user)
            return Response({'status': 'Transfer approved and executed'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
