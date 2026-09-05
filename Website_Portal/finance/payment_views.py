from finance.utils import get_school_from_request
from rest_framework import viewsets, permissions, status, views
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError

from finance.payment_models import StudentPayment, PaymentAllocation, PaymentReversalRequest
from finance.payment_engine import PaymentService
from finance.permissions import FinancePermissions
from finance.billing_models import StudentCharge
from students.models import StudentProfile
from accounts.models import School
from portal.api.permissions import HasRequiredPermission


def get_school_from_request(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            school = School.objects.filter(id=school_id).first()
    return school


# We need serializers, so let's define them here or in serializers.py.
# For simplicity, we define them here in the views file or a new payment_serializers.py.
from rest_framework import serializers

class PaymentAllocationSerializer(serializers.ModelSerializer):
    charge_category = serializers.CharField(source='charge.fee_category.name', read_only=True)
    academic_period = serializers.CharField(source='charge.term.term', read_only=True)
    
    class Meta:
        model = PaymentAllocation
        fields = ['id', 'charge', 'charge_category', 'academic_period', 'amount_allocated']


class StudentPaymentSerializer(serializers.ModelSerializer):
    allocations = PaymentAllocationSerializer(many=True, read_only=True)
    student_name = serializers.CharField(source='student_profile.student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student_profile.student.admission_number', read_only=True)
    collected_by_name = serializers.CharField(source='collected_by.get_full_name', read_only=True)

    class Meta:
        model = StudentPayment
        fields = [
            'id', 'receipt_number', 'payment_reference', 'payment_date', 
            'amount', 'payment_method', 'status', 'notes', 'created_at',
            'student_name', 'admission_number', 'collected_by_name', 'allocations'
        ]


class RecordPaymentAllocationInputSerializer(serializers.Serializer):
    charge_id = serializers.IntegerField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)


class RecordPaymentInputSerializer(serializers.Serializer):
    student_id = serializers.IntegerField(help_text="ID of the StudentProfile (not the financial profile)")
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    payment_method = serializers.ChoiceField(choices=StudentPayment.PaymentMethod.choices)
    payment_reference = serializers.CharField(required=False, allow_blank=True, max_length=100)
    notes = serializers.CharField(required=False, allow_blank=True)
    allocations = RecordPaymentAllocationInputSerializer(many=True)


class PaymentReversalRequestSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source='requested_by.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', read_only=True)

    class Meta:
        model = PaymentReversalRequest
        fields = [
            'id', 'payment', 'requested_by_name', 'reason', 'status', 
            'approved_by_name', 'approved_at', 'rejection_reason', 'created_at'
        ]


class StudentPaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only viewset for Student Payments (History and Receipts).
    Always scoped to the request tenant (school). If the caller is a STUDENT,
    further restricted to only that student's own payments.
    """
    serializer_class = StudentPaymentSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_collections',
        'retrieve': 'finance.manage_collections',
    }

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return StudentPayment.objects.none()

        qs = StudentPayment.objects.filter(school=school).select_related(
            'student_profile__student__user',
            'collected_by'
        ).prefetch_related(
            'allocations__charge__fee_category',
            'allocations__charge__term'
        )

        # If the caller is a student, restrict to their own payment records only
        user = self.request.user
        if getattr(user, 'role', None) == 'STUDENT':
            try:
                financial_profile = user.student_profile.financial_profile
                qs = qs.filter(student_profile=financial_profile)
            except AttributeError:
                return StudentPayment.objects.none()

        return qs

    def check_permissions(self, request):
        super().check_permissions(request)


class PaymentRecordingAPIView(views.APIView):
    """
    Endpoint to record a new payment.
    """
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {'POST': 'finance.manage_collections'}

    def post(self, request, *args, **kwargs):
        serializer = RecordPaymentInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        school = get_school_from_request(request)
        if not school:
            return Response({"error": "School context not found."}, status=status.HTTP_400_BAD_REQUEST)

        payment, error = PaymentService.record_payment(
            school=school,
            student_profile_id=data['student_id'],
            user=request.user,
            amount=data['amount'],
            payment_method=data['payment_method'],
            allocations=data['allocations'],
            payment_reference=data.get('payment_reference', ''),
            notes=data.get('notes', '')
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        # Return the created payment with allocations
        payment.refresh_from_db()
        return Response(
            StudentPaymentSerializer(payment).data,
            status=status.HTTP_201_CREATED
        )


class PaymentReversalViewSet(viewsets.ModelViewSet):
    """
    Endpoints to request and approve payment reversals.
    Always scoped to the request tenant (school).
    """
    serializer_class = PaymentReversalRequestSerializer
    permission_classes = [permissions.IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_collections',
        'retrieve': 'finance.manage_collections',
        'create': 'finance.manage_collections',
        'approve': 'finance.manage_collections',
    }
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return PaymentReversalRequest.objects.none()
        return PaymentReversalRequest.objects.filter(
            school=school
        ).select_related(
            'payment__student_profile__student__user',
            'requested_by',
            'approved_by'
        )

    def create(self, request, *args, **kwargs):
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return Response({"error": "You do not have permission to request reversals."}, status=status.HTTP_403_FORBIDDEN)

        payment_id = request.data.get('payment_id')
        reason = request.data.get('reason')

        if not payment_id or not reason:
            return Response({"error": "Payment ID and reason are required."}, status=status.HTTP_400_BAD_REQUEST)

        request_obj, error = PaymentService.request_reversal(
            school=request.school,
            payment_id=payment_id,
            user=request.user,
            reason=reason
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        return Response(self.get_serializer(request_obj).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return Response({"error": "You do not have permission to approve reversals."}, status=status.HTTP_403_FORBIDDEN)

        success, error = PaymentService.approve_reversal(
            school=request.school,
            request_id=pk,
            user=request.user
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"status": "Reversal approved and applied successfully."})
