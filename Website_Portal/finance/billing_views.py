from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers
from django.shortcuts import get_object_or_404

from portal.mixins import TenantAwareManager
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge
from finance.billing_engine import ChargeGenerationService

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


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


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
            instance.items.all().delete()
            for item_data in items_data:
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
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return FeeCategory.objects.none()
        return FeeCategory.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method in ['POST', 'PUT', 'PATCH', 'DELETE']:
            if not request.user.has_perm('finance.manage_fee_categories'):
                self.permission_denied(request, message="You do not have permission to manage fee categories.")
        else:
            if not request.user.has_perm('finance.view_fee_categories'):
                self.permission_denied(request, message="You do not have permission to view fee categories.")


class FeeStructureViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return FeeStructure.objects.none()
        return FeeStructure.objects.filter(school=school).select_related('academic_year', 'term', 'department', 'school_form').prefetch_related('items__fee_category')

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return FeeStructureCreateUpdateSerializer
        return FeeStructureSerializer

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method in ['POST', 'PUT', 'PATCH', 'DELETE']:
            if not request.user.has_perm('finance.manage_fee_structures'):
                self.permission_denied(request, message="You do not have permission to manage fee structures.")
        else:
            if not request.user.has_perm('finance.view_fee_structures'):
                self.permission_denied(request, message="You do not have permission to view fee structures.")


class StudentChargeViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StudentChargeSerializer
    permission_classes = [IsAuthenticated]

    def check_permissions(self, request):
        super().check_permissions(request)
        if getattr(request.user, 'role', None) != 'STUDENT':
            if not request.user.has_perm('finance.view_student_charges'):
                self.permission_denied(request, message="You do not have permission to view student charges.")

    def get_queryset(self):
        school = _get_school(self.request)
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
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not request.user.has_perm('finance.generate_student_charges'):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        school = _get_school(request)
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
