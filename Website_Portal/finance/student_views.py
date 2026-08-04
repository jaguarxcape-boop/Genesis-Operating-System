from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from django.shortcuts import get_object_or_404

from students.models import StudentProfile
from finance.profile_models import StudentFinancialProfile
from accounts.models import School

class StudentFinancialSummaryAPI(APIView):
    """
    Lightweight API returning a student's core financial identity and status.
    Endpoint: GET /api/finance/students/<uuid>/summary/
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, uuid):
        # 1. Resolve school context
        school = getattr(request.user, "school", None)
        if not school:
            school_id = getattr(request, "school_id", None)
            if school_id:
                school = School.objects.filter(id=school_id).first()
        
        if not school:
            return Response(
                {"error": "No institutional context found."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # 2. Check RBAC permissions
        if not (request.user.role == "ADMIN" or request.user.is_superuser or request.user.has_perm("finance.view_student_financial_profile")):
            return Response(
                {"error": "You do not have permission to view student financial profiles."},
                status=status.HTTP_403_FORBIDDEN,
            )

        # 3. Fetch the student profile securely mapped to the tenant
        student_profile = get_object_or_404(StudentProfile, uuid=uuid, school=school)

        # 4. Fetch the financial profile
        try:
            finance_profile = student_profile.financial_profile
        except StudentFinancialProfile.DoesNotExist:
            return Response(
                {"error": "Financial profile not found for this student."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # 5. Build the lightweight response
        response_data = {
            "student_name": student_profile.user.get_full_name(),
            "admission_number": student_profile.admission_number,
            "account_number": finance_profile.account_number,
            "financial_status": finance_profile.account_status,
            "outstanding_balance": str(finance_profile.outstanding_balance),
            "credit_balance": str(finance_profile.credit_balance),
            "financial_hold": finance_profile.financial_hold,
        }

        return Response(response_data, status=status.HTTP_200_OK)


class LedgerSummaryAPIView(APIView):
    """
    Returns the ledger summary for a student by admission number.
    Endpoint: GET /api/finance/ledgers/?search=<admission_number>
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        search = request.query_params.get('search')
        if not search:
            return Response({"error": "Missing search parameter."}, status=status.HTTP_400_BAD_REQUEST)

        # --- SECURITY: Role and permission gate ---
        user = request.user
        is_admin = getattr(user, 'role', None) == 'ADMIN'
        has_perm = user.has_perm('finance.view_student_statements')

        if not (is_admin or has_perm):
            if getattr(user, 'role', None) == 'STUDENT' and hasattr(user, 'student_profile'):
                if user.student_profile.admission_number != search:
                    return Response({"error": "You do not have permission to search other student ledgers."}, status=status.HTTP_403_FORBIDDEN)
            else:
                return Response(
                    {"error": "You do not have permission to search student ledgers."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        # --- END SECURITY GATE ---

        school = _get_school(request)
        if not school:
            return Response({"error": "No institutional context found."}, status=status.HTTP_403_FORBIDDEN)

        fin_profile = StudentFinancialProfile.objects.filter(
            school=school, 
            student__admission_number=search
        ).first()

        if not fin_profile:
            return Response({"error": "Ledger not found."}, status=status.HTTP_404_NOT_FOUND)

        from django.db.models import Sum, F
        from finance.billing_models import StudentCharge

        charges_agg = StudentCharge.objects.filter(
            student_profile=fin_profile
        ).aggregate(
            total_fees=Sum('amount'),
            total_paid=Sum('paid_amount'),
            total_adjusted=Sum('adjusted_amount')
        )
        
        from decimal import Decimal
        total_fees = charges_agg['total_fees'] or Decimal('0.00')
        total_paid = charges_agg['total_paid'] or Decimal('0.00')
        total_adjusted = charges_agg['total_adjusted'] or Decimal('0.00')
        
        # Calculate real-time balance
        balance = total_fees - total_adjusted - total_paid

        # The frontend handles arrays or objects, we'll return an array with one dict
        return Response([{
            "admission_number": fin_profile.student.admission_number,
            "currency": getattr(school, 'currency', 'GHS'),
            "total_fees": float(total_fees),
            "total_paid": float(total_paid),
            "balance": float(balance)
        }], status=status.HTTP_200_OK)


from rest_framework import viewsets, serializers
from rest_framework.filters import SearchFilter
from django_filters.rest_framework import DjangoFilterBackend

class StudentFinancialProfileSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.user.get_full_name', read_only=True)
    admission_number = serializers.CharField(source='student.admission_number', read_only=True)
    form_name = serializers.CharField(source='student.form.name', default='Unassigned', read_only=True)
    student_uuid = serializers.UUIDField(source='student.uuid', read_only=True)
    student_id = serializers.IntegerField(source='student.id', read_only=True)
    outstanding_balance = serializers.SerializerMethodField()

    class Meta:
        model = StudentFinancialProfile
        fields = [
            'id', 'student_id', 'student_uuid', 'student_name', 'admission_number', 'account_number',
            'outstanding_balance', 'credit_balance', 'account_status',
            'financial_hold', 'notes', 'form_name'
        ]

    def get_outstanding_balance(self, obj):
        if hasattr(obj, 'realtime_balance'):
            return str(obj.realtime_balance)
        return str(obj.outstanding_balance)


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


def _mask_email(email):
    """
    Masks a guardian's email address before returning it to the student.
    Returns a partially obscured address, e.g. 'j***@gmail.com'.
    Returns None if the email is absent or malformed.
    """
    if not email or '@' not in email:
        return None
    local, domain = email.rsplit('@', 1)
    if len(local) <= 1:
        return f"{local[0]}***@{domain}"
    return f"{local[0]}***@{domain}"


class StudentFinancialProfileViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']
    serializer_class = StudentFinancialProfileSerializer
    filter_backends = [DjangoFilterBackend, SearchFilter]
    filterset_fields = ['account_status', 'financial_hold']
    search_fields = ['student__user__first_name', 'student__user__last_name', 'student__admission_number', 'account_number']

    def check_permissions(self, request):
        super().check_permissions(request)
        if not request.user.has_perm('finance.view_student_financial_profile'):
            self.permission_denied(
                request,
                message="You do not have permission to view student financial profiles."
            )

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return StudentFinancialProfile.objects.none()

        from django.db.models import Subquery, OuterRef, Sum, F, DecimalField
        from django.db.models.functions import Coalesce
        from finance.billing_models import StudentCharge

        unpaid_sum_subquery = StudentCharge.objects.filter(
            student_profile_id=OuterRef('pk'),
            status__in=['PENDING', 'PARTIALLY_PAID']
        ).values('student_profile_id').annotate(
            total_due=Sum(F('amount') - F('paid_amount'))
        ).values('total_due')

        return StudentFinancialProfile.objects.filter(school=school).annotate(
            realtime_balance=Coalesce(
                Subquery(unpaid_sum_subquery, output_field=DecimalField()),
                0.00,
                output_field=DecimalField()
            )
        ).select_related(
            'student__user', 'student__form'
        )

class StudentLedgerStatementAPIView(APIView):
    """
    Returns the complete chronological statement of account for a student.
    Endpoint: GET /api/finance/ledgers/<admission_number>/statement/

    Access: Restricted to ADMIN role and users with the
    'finance.view_student_statements' permission (e.g. accountants granted
    access through the finance permissions panel).
    Students must use /api/finance/my-ledger/ to access their own statement.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, admission_number):
        # --- SECURITY: Role and permission gate ---
        # Only ADMIN role or holders of the view_student_statements permission
        # may look up an arbitrary student's statement by admission number.
        user = request.user
        is_admin = getattr(user, 'role', None) == 'ADMIN'
        has_stmt_perm = user.has_perm('finance.view_student_statements')
        if not (is_admin or has_stmt_perm):
            return Response(
                {"error": "You do not have permission to view another student's statement of account."},
                status=status.HTTP_403_FORBIDDEN,
            )
        # --- END SECURITY GATE ---

        school = _get_school(request)
        if not school:
            return Response({"error": "No institutional context found."}, status=status.HTTP_403_FORBIDDEN)

        fin_profile = StudentFinancialProfile.objects.filter(
            school=school,
            student__admission_number=admission_number
        ).first()

        if not fin_profile:
            return Response({"error": "Ledger not found."}, status=status.HTTP_404_NOT_FOUND)

        from finance.student_ledger_engine import StudentLedgerService

        filters = {
            'academic_year': request.query_params.get('academic_year'),
            'term': request.query_params.get('term'),
            'fee_category': request.query_params.get('fee_category'),
            'payment_method': request.query_params.get('payment_method'),
            'start_date': request.query_params.get('start_date'),
        }

        statement = StudentLedgerService.get_student_statement(fin_profile, filters)

        student = fin_profile.student

        return Response({
            "student_name": student.user.get_full_name(),
            "admission_number": student.admission_number,
            "account_number": fin_profile.account_number,
            "currency": getattr(school, 'currency', 'GHS'),
            "school_info": {
                "name": school.name,
                "address": school.address,
                "phone": school.phone_number,
                "email": school.contact_email,
                "motto": getattr(school, 'motto', ''),
                "logo": school.logo.url if school.logo else None
            },
            "student_info": {
                "class_name": student.form.name if student.form else 'Unassigned',
                "parent_name": student.guardian_name or 'N/A',
                "status": "Active" if student.is_active else "Inactive",
            },
            "outstanding_charges": statement.get('outstanding_charges', []),
            "ledger": statement['entries'],
            "summary": statement['summary']
        }, status=status.HTTP_200_OK)


class MyLedgerStatementAPIView(APIView):
    """
    Returns the complete chronological statement of account for the authenticated student.
    Endpoint: GET /api/finance/my-ledger/
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        school = _get_school(request)
        if not school:
            return Response({"error": "No institutional context found."}, status=status.HTTP_403_FORBIDDEN)

        if not hasattr(request.user, 'student_profile'):
            return Response({"error": "You must be a student to access this endpoint."}, status=status.HTTP_403_FORBIDDEN)

        student = request.user.student_profile
        fin_profile = StudentFinancialProfile.objects.filter(
            school=school, 
            student=student
        ).first()

        if not fin_profile:
            return Response({"error": "Ledger not found."}, status=status.HTTP_404_NOT_FOUND)

        from finance.student_ledger_engine import StudentLedgerService
        
        filters = {
            'academic_year': request.query_params.get('academic_year'),
            'term': request.query_params.get('term'),
            'fee_category': request.query_params.get('fee_category'),
            'payment_method': request.query_params.get('payment_method'),
            'start_date': request.query_params.get('start_date'),
        }

        statement = StudentLedgerService.get_student_statement(fin_profile, filters)
        
        return Response({
            "student_name": student.user.get_full_name(),
            "admission_number": student.admission_number,
            "account_number": fin_profile.account_number,
            "currency": getattr(school, 'currency', 'GHS'),
            "school_info": {
                "name": school.name,
                "address": school.address,
                "phone": school.phone_number,
                "email": school.contact_email,
                "motto": getattr(school, 'motto', ''),
                "logo": school.logo.url if school.logo else None
            },
            "student_info": {
                "class_name": student.form.name if student.form else 'Unassigned',
                "parent_name": student.guardian_name or 'N/A',
                # PII protection: mask the guardian email before returning it to the student.
                # The student portal only needs to confirm a receipt will be sent;
                # it does not need the full address.
                "guardian_email": _mask_email(student.guardian_email),
                "status": "Active" if student.is_active else "Inactive",
            },
            "outstanding_charges": statement.get('outstanding_charges', []),
            "ledger": statement['entries'],
            "summary": statement['summary']
        }, status=status.HTTP_200_OK)
