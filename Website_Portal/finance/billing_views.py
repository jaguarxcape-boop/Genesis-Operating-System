from finance.utils import get_school_from_request
from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers
from django.shortcuts import get_object_or_404

from portal.mixins import TenantAwareManager
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge
from finance.billing_engine import ChargeGenerationService
from portal.api.permissions import HasRequiredPermission

# --- Serializers ---

class FeeCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeCategory
        fields = ['id', 'name', 'description', 'is_active', 'display_order']


class FeeItemSerializer(serializers.ModelSerializer):
    fee_category_name = serializers.CharField(source='fee_category.name', read_only=True)

    class Meta:
        model = FeeItem
        fields = ['id', 'fee_category', 'fee_category_name', 'amount', 'is_mandatory', 'effective_date', 'expiry_date', 'notes']


class FeeStructureSerializer(serializers.ModelSerializer):
    items = FeeItemSerializer(many=True, read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.year', read_only=True)
    term_name = serializers.CharField(source='term.get_term_display', read_only=True)
    department_name = serializers.CharField(source='department.name', default=None, read_only=True)
    school_form_name = serializers.CharField(source='school_form.name', default=None, read_only=True)

    class Meta:
        model = FeeStructure
        fields = [
            'id', 'academic_year', 'academic_year_name', 'term', 'term_name',
            'department', 'department_name', 'school_form', 'school_form_name', 'items'
        ]





class FeeStructureCreateUpdateSerializer(serializers.ModelSerializer):
    items = FeeItemSerializer(many=True, required=False)

    class Meta:
        model = FeeStructure
        fields = ['academic_year', 'term', 'department', 'school_form', 'items']

    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        fee_structure = FeeStructure.objects.create(**validated_data)
        for item_data in items_data:
            FeeItem.objects.create(fee_structure=fee_structure, school=fee_structure.school, **item_data)
        return fee_structure

    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if items_data is not None:
            incoming_category_ids = [item['fee_category'].id for item in items_data]
            
            # Soft delete items not in the incoming payload
            instance.items.exclude(fee_category_id__in=incoming_category_ids).delete()
            
            for item_data in items_data:
                fee_category = item_data.get('fee_category')
                
                # Fetch existing item (including soft-deleted ones)
                item = FeeItem.unfiltered_objects.filter(
                    fee_structure=instance,
                    fee_category=fee_category
                ).first()
                
                if item:
                    # Update fields and restore if it was deleted
                    item.amount = item_data.get('amount', item.amount)
                    item.is_mandatory = item_data.get('is_mandatory', item.is_mandatory)
                    if 'effective_date' in item_data: item.effective_date = item_data['effective_date']
                    if 'expiry_date' in item_data: item.expiry_date = item_data['expiry_date']
                    item.notes = item_data.get('notes', item.notes)
                    item.is_deleted = False
                    item.deleted_at = None
                    item.save()
                else:
                    FeeItem.objects.create(fee_structure=instance, school=instance.school, **item_data)
        return instance


class StudentChargeSerializer(serializers.ModelSerializer):
    fee_category_name = serializers.CharField(source='fee_category.name', read_only=True)
    student_name = serializers.SerializerMethodField()
    admission_number = serializers.CharField(source='student_profile.student.admission_number', default='', read_only=True)
    class_name = serializers.CharField(source='student_profile.student.form.name', default='', read_only=True)
    academic_period = serializers.SerializerMethodField()

    class Meta:
        model = StudentCharge
        fields = [
            'id', 'student_name', 'admission_number', 'class_name',
            'fee_category_name', 'amount', 'adjusted_amount', 'paid_amount',
            'charge_date', 'due_date', 'status', 'notes', 'academic_period'
        ]

    def get_student_name(self, obj):
        student = getattr(obj.student_profile, 'student', None)
        if student and getattr(student, 'user', None):
            return student.user.get_full_name()
        return "Unassigned Student"

    def get_academic_period(self, obj):
        return f"{obj.term.get_term_display()} ({obj.academic_year.year})"


# --- ViewSets ---

class FeeCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = FeeCategorySerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_billing',
        'retrieve': 'finance.manage_billing',
        'create': 'finance.manage_billing',
        'update': 'finance.manage_billing',
        'partial_update': 'finance.manage_billing',
        'destroy': 'finance.manage_billing',
    }

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return FeeCategory.objects.none()
        return FeeCategory.objects.filter(school=school)

    def perform_create(self, serializer):
        school = get_school_from_request(self.request)
        serializer.save(school=school)

    def check_permissions(self, request):
        super().check_permissions(request)
        return


class FeeStructureViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_billing',
        'retrieve': 'finance.manage_billing',
        'create': 'finance.manage_billing',
        'update': 'finance.manage_billing',
        'partial_update': 'finance.manage_billing',
        'destroy': 'finance.manage_billing',
    }

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return FeeStructure.objects.none()
        return FeeStructure.objects.filter(school=school).select_related('academic_year', 'term', 'department', 'school_form').prefetch_related('items__fee_category')

    def perform_create(self, serializer):
        school = get_school_from_request(self.request)
        serializer.save(school=school)

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return FeeStructureCreateUpdateSerializer
        return FeeStructureSerializer

    def check_permissions(self, request):
        super().check_permissions(request)
        return


class StudentChargeViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StudentChargeSerializer
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_billing',
        'retrieve': 'finance.manage_billing',
    }

    def check_permissions(self, request):
        super().check_permissions(request)

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return StudentCharge.objects.none()
        qs = StudentCharge.objects.filter(school=school).select_related(
            'fee_category', 'academic_year', 'term', 'student_profile__student__user', 'student_profile__student__form'
        )
        if getattr(self.request.user, 'role', None) == 'STUDENT':
            try:
                fin_profile = self.request.user.student_profile.financial_profile
                qs = qs.filter(student_profile=fin_profile)
            except AttributeError:
                return StudentCharge.objects.none()
        student_uuid = self.request.query_params.get('student_uuid')
        if student_uuid:
            qs = qs.filter(student_profile__student__uuid=student_uuid)
        status_param = self.request.query_params.get('status')
        if status_param and status_param != 'ALL':
            qs = qs.filter(status=status_param)
        search = self.request.query_params.get('search')
        if search:
            from django.db.models import Q
            qs = qs.filter(
                Q(student_profile__student__user__first_name__icontains=search) |
                Q(student_profile__student__user__last_name__icontains=search) |
                Q(student_profile__student__admission_number__icontains=search) |
                Q(fee_category__name__icontains=search)
            )
        return qs


class GenerateChargesAPIView(APIView):
    """
    API for previewing and generating charges for a fee structure.
    POST /api/finance/fee-structures/<id>/generate-charges/
    Body: {"action": "preview" | "execute"}
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'POST': 'finance.manage_billing'}

    def post(self, request, pk):
        school = get_school_from_request(request)
        if not school:
            return Response({"error": "School context missing."}, status=status.HTTP_400_BAD_REQUEST)

        action = request.data.get("action", "preview")

        if action == "preview":
            summary = ChargeGenerationService.preview_charges(pk, school)
            if "error" in summary:
                return Response(summary, status=status.HTTP_404_NOT_FOUND)
            return Response(summary, status=status.HTTP_200_OK)

        elif action == "execute":
            student_ids = request.data.get("student_ids")
            count, msg = ChargeGenerationService.generate_charges_for_structure(pk, request.user, school, student_ids=student_ids)
            if msg:
                return Response({"charges_created": count, "message": msg}, status=status.HTTP_200_OK)
            return Response({"charges_created": count, "message": f"Successfully created {count} charges."}, status=status.HTTP_200_OK)

        return Response({"error": "Invalid action. Use 'preview' or 'execute'."}, status=status.HTTP_400_BAD_REQUEST)
