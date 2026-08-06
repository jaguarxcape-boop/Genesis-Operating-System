from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers
from datetime import date

from finance_enterprise.asset_models import AssetCategory, FixedAsset, AssetDepreciation, AssetTransfer, AssetMaintenance
from .asset_engine import AssetService
from accounts.models import User


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


# --- Serializers ---

class AssetCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = AssetCategory
        fields = '__all__'


class FixedAssetSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    custodian_name = serializers.CharField(source='custodian.get_full_name', default=None, read_only=True)
    net_book_value = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)

    class Meta:
        model = FixedAsset
        fields = '__all__'


class AssetDepreciationSerializer(serializers.ModelSerializer):
    asset_name = serializers.CharField(source='asset.name', read_only=True)

    class Meta:
        model = AssetDepreciation
        fields = '__all__'


class AssetTransferSerializer(serializers.ModelSerializer):
    class Meta:
        model = AssetTransfer
        fields = '__all__'


class AssetMaintenanceSerializer(serializers.ModelSerializer):
    asset_name = serializers.CharField(source='asset.name', read_only=True)

    class Meta:
        model = AssetMaintenance
        fields = '__all__'


# --- ViewSets ---

class AssetCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = AssetCategorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return AssetCategory.objects.none()
        return AssetCategory.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class FixedAssetViewSet(viewsets.ModelViewSet):
    serializer_class = FixedAssetSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return FixedAsset.objects.none()
        return FixedAsset.objects.filter(school=school).select_related('category', 'custodian')

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school, current_value=serializer.validated_data.get('purchase_cost', 0))

    @action(detail=True, methods=['post'])
    def dispose(self, request, pk=None):
        asset = self.get_object()
        disposal_amount = request.data.get('disposal_amount', 0)
        try:
            AssetService.dispose_asset(asset, disposal_amount)
            return Response({'status': 'Asset disposed'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'])
    def transfer(self, request, pk=None):
        asset = self.get_object()
        try:
            to_custodian_id = request.data.get('to_custodian_id')
            to_custodian = User.objects.get(id=to_custodian_id) if to_custodian_id else None
            to_location = request.data.get('to_location', '')
            reason = request.data.get('reason', '')
            transfer = AssetService.transfer_asset(asset, to_custodian, to_location, reason)
            return Response({'status': 'Asset transferred', 'transfer_id': transfer.id})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'], url_path='run-depreciation')
    def run_depreciation(self, request):
        school = _get_school(request)
        period_start = request.data.get('period_start')
        period_end = request.data.get('period_end')
        try:
            from datetime import date as d
            ps = d.fromisoformat(period_start)
            pe = d.fromisoformat(period_end)
            result = AssetService.run_depreciation(school, ps, pe)
            return Response(result)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class AssetDepreciationViewSet(viewsets.ModelViewSet):
    serializer_class = AssetDepreciationSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']  # Read-only

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return AssetDepreciation.objects.none()
        return AssetDepreciation.objects.filter(school=school).select_related('asset')


class AssetTransferViewSet(viewsets.ModelViewSet):
    serializer_class = AssetTransferSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']  # Read-only

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return AssetTransfer.objects.none()
        return AssetTransfer.objects.filter(school=school)


class AssetMaintenanceViewSet(viewsets.ModelViewSet):
    serializer_class = AssetMaintenanceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return AssetMaintenance.objects.none()
        return AssetMaintenance.objects.filter(school=school).select_related('asset')

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)
