from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers

from finance_enterprise.grant_models import Grant, GrantAllocation, FundTransaction


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


class GrantSerializer(serializers.ModelSerializer):
    total_spent = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)
    remaining_balance = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)

    class Meta:
        model = Grant
        fields = '__all__'


class GrantAllocationSerializer(serializers.ModelSerializer):
    remaining_amount = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)
    utilization_percentage = serializers.DecimalField(max_digits=5, decimal_places=2, read_only=True)

    class Meta:
        model = GrantAllocation
        fields = '__all__'


class FundTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FundTransaction
        fields = '__all__'


class GrantViewSet(viewsets.ModelViewSet):
    serializer_class = GrantSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return Grant.objects.none()
        return Grant.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class GrantAllocationViewSet(viewsets.ModelViewSet):
    serializer_class = GrantAllocationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return GrantAllocation.objects.none()
        return GrantAllocation.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class FundTransactionViewSet(viewsets.ModelViewSet):
    serializer_class = FundTransactionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return FundTransaction.objects.none()
        return FundTransaction.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)
