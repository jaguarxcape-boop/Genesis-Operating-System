from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import serializers

from finance_enterprise.procurement_models import (
    VendorCategory, Vendor, PurchaseRequisition, PurchaseOrder, GoodsReceipt
)
from finance_enterprise.inventory_models import StoreLocation, StockItem, InventoryTransaction
from finance_enterprise.ap_models import SupplierInvoice, AccountsPayable, SupplierPayment
from .procurement_engine import ProcurementService, APService


def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school


# --- Serializers ---

class VendorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vendor
        fields = '__all__'

class PurchaseRequisitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PurchaseRequisition
        fields = '__all__'

class PurchaseOrderSerializer(serializers.ModelSerializer):
    class Meta:
        model = PurchaseOrder
        fields = '__all__'

class GoodsReceiptSerializer(serializers.ModelSerializer):
    class Meta:
        model = GoodsReceipt
        fields = '__all__'

class SupplierInvoiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierInvoice
        fields = '__all__'

class SupplierPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupplierPayment
        fields = '__all__'

class StockItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = StockItem
        fields = '__all__'


# --- ViewSets ---

class VendorViewSet(viewsets.ModelViewSet):
    serializer_class = VendorSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return Vendor.objects.none()
        return Vendor.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class PurchaseRequisitionViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseRequisitionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return PurchaseRequisition.objects.none()
        return PurchaseRequisition.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school, requester=self.request.user)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        req = self.get_object()
        try:
            po = ProcurementService.approve_requisition(req, request.user, _get_school(request))
            return Response({'status': 'Approved', 'po_number': po.po_number})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseOrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return PurchaseOrder.objects.none()
        return PurchaseOrder.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class GoodsReceiptViewSet(viewsets.ModelViewSet):
    serializer_class = GoodsReceiptSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return GoodsReceipt.objects.none()
        return GoodsReceipt.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)


class SupplierInvoiceViewSet(viewsets.ModelViewSet):
    serializer_class = SupplierInvoiceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return SupplierInvoice.objects.none()
        return SupplierInvoice.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        inv = self.get_object()
        try:
            APService.approve_supplier_invoice(inv)
            return Response({'status': 'Approved'})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class SupplierPaymentViewSet(viewsets.ModelViewSet):
    serializer_class = SupplierPaymentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return SupplierPayment.objects.none()
        return SupplierPayment.objects.filter(school=school)

    def create(self, request, *args, **kwargs):
        data = request.data
        school = _get_school(request)
        try:
            vendor = Vendor.objects.get(id=data['vendor_id'], school=school)
            payment = APService.process_supplier_payment(
                vendor=vendor,
                amount=data['amount'],
                payment_method=data['payment_method'],
                reference_number=data.get('reference_number', ''),
                invoice_ids=data.get('invoice_ids', []),
                school_context=school
            )
            return Response({'status': 'Payment Processed', 'payment_id': payment.id})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class StockItemViewSet(viewsets.ModelViewSet):
    serializer_class = StockItemSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        school = _get_school(self.request)
        if not school:
            return StockItem.objects.none()
        return StockItem.objects.filter(school=school)

    def perform_create(self, serializer):
        school = _get_school(self.request)
        serializer.save(school=school)
