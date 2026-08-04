from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from django.db import transaction

from finance.adjustment_models import FinancialAdjustment, AdjustmentApplication
from finance.adjustment_engine import AdjustmentService

class FinancialAdjustmentViewSet(viewsets.ModelViewSet):
    """
    API for managing Financial Adjustments.
    """
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return FinancialAdjustment.objects.filter(school=self.request.school).select_related(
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

        adjustment, error = AdjustmentService.request_adjustment(
            school=request.school,
            student_profile_id=student_id,
            user=request.user,
            adjustment_type=adjustment_type,
            reason=reason,
            amount=amount,
            percentage=percentage,
            eligible_categories=fee_categories
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            "message": "Adjustment requested successfully.",
            "adjustment_id": adjustment.id,
            "adjustment_number": adjustment.adjustment_number
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        adjustment, error = AdjustmentService.approve_and_apply_adjustment(
            school=request.school,
            adjustment_id=pk,
            approver=request.user
        )
        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"message": "Adjustment approved and applied."}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        notes = request.data.get('notes', '')
        adjustment, error = AdjustmentService.reject_adjustment(
            school=request.school,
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
    
    def get_queryset(self):
        return AdjustmentApplication.objects.filter(school=self.request.school).select_related(
            'adjustment', 'charge', 'charge__fee_category'
        )
