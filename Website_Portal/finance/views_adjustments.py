from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from django.db import transaction

from finance.adjustment_models import FinancialAdjustment, AdjustmentApplication
from finance.adjustment_engine import AdjustmentService
from finance.views import _get_request_school

from rest_framework import serializers

class FinancialAdjustmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student_profile.student.user.get_full_name', read_only=True)
    student_account_number = serializers.CharField(source='student_profile.account_number', read_only=True)
    requested_by_name = serializers.CharField(source='requested_by.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', read_only=True)
    adjustment_type_display = serializers.CharField(source='get_adjustment_type_display', read_only=True)
    
    class Meta:
        model = FinancialAdjustment
        fields = '__all__'

class AdjustmentApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdjustmentApplication
        fields = '__all__'

class FinancialAdjustmentViewSet(viewsets.ModelViewSet):
    """
    API for managing Financial Adjustments.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = FinancialAdjustmentSerializer
    
    def get_queryset(self):
        return FinancialAdjustment.objects.all().select_related(
            'student_profile', 'requested_by', 'approved_by'
        ).prefetch_related('eligible_fee_categories', 'applications')

    def create(self, request, *args, **kwargs):
        data = request.data
        student_id = data.get('student_profile_id')
        adjustment_type = data.get('adjustment_type')
        reason = data.get('reason')
        amount = data.get('amount')
        percentage = data.get('percentage')
        fee_categories = data.get('fee_categories', [])

        school = _get_request_school(request)
        try:
            adjustment, error = AdjustmentService.request_adjustment(
                school=school,
                student_profile_id=student_id,
                user=request.user,
                adjustment_type=adjustment_type,
                reason=reason,
                amount=amount,
                percentage=percentage,
                eligible_categories=fee_categories
            )
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            "message": "Adjustment requested successfully.",
            "adjustment_id": adjustment.id,
            "adjustment_number": adjustment.adjustment_number
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        school = _get_request_school(request)
        adjustment, error = AdjustmentService.approve_and_apply_adjustment(
            school=school,
            adjustment_id=pk,
            approver=request.user
        )
        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"message": "Adjustment approved and applied."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        notes = request.data.get('notes', '')
        school = _get_request_school(request)
        adjustment, error = AdjustmentService.reject_adjustment(
            school=school,
            adjustment_id=pk,
            approver=request.user,
            notes=notes
        )
        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"message": "Adjustment rejected."}, status=status.HTTP_200_OK)


class AdjustmentApplicationViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only API to view historical adjustment applications.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = AdjustmentApplicationSerializer
    
    def get_queryset(self):
        return AdjustmentApplication.objects.all().select_related(
            'adjustment', 'charge', 'charge__fee_category'
        )
