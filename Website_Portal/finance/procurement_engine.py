from django.db import transaction
from django.utils import timezone
from decimal import Decimal
from finance.procurement_models import (
    Vendor, PurchaseRequisition, PurchaseOrder, PurchaseOrderItem,
    GoodsReceipt, GoodsReceiptItem
)
from finance.inventory_models import StoreLocation, StockItem, InventoryTransaction
from finance.ap_models import SupplierInvoice, AccountsPayable, SupplierPayment
from finance.posting_models import FinancialEvent, FinancialEventType

class ProcurementService:
    @staticmethod
    def approve_requisition(requisition, approver, school_context):
        """
        Approves a requisition and automatically generates a DRAFT Purchase Order.
        """
        with transaction.atomic():
            requisition.status = PurchaseRequisition.RequisitionStatus.APPROVED
            requisition.approver = approver
            requisition.approval_date = timezone.now()
            requisition.save()

            # Create Draft PO
            from finance.models import FinanceNumberingService
            po_number = FinanceNumberingService.generate_document_number(school_context, 'PO')

            po = PurchaseOrder.objects.create(
                school=requisition.school,
                requisition=requisition,
                po_number=po_number,
                vendor=None, # Vendor must be assigned by procurement officer before issuing
                status=PurchaseOrder.POStatus.DRAFT,
                subtotal=requisition.total_estimated_cost,
                total_amount=requisition.total_estimated_cost
            )
            
            PurchaseOrderItem.objects.create(
                school=requisition.school,
                purchase_order=po,
                description=requisition.item_description,
                quantity=requisition.quantity,
                unit_price=requisition.estimated_unit_cost
            )
            
            requisition.status = PurchaseRequisition.RequisitionStatus.PO_CREATED
            requisition.save()

            return po

    @staticmethod
    def receive_goods(purchase_order, received_by, receipt_items_data, delivery_note_number=None, notes=None):
        """
        Processes a Goods Receipt, updates PO status, updates Inventory, and emits Financial Event.
        """
        with transaction.atomic():
            from finance.models import FinanceNumberingService
            grn_number = FinanceNumberingService.generate_document_number(purchase_order.school, 'GRN')

            grn = GoodsReceipt.objects.create(
                school=purchase_order.school,
                purchase_order=purchase_order,
                grn_number=grn_number,
                received_by=received_by,
                delivery_note_number=delivery_note_number,
                status=GoodsReceipt.ReceiptStatus.CONFIRMED,
                notes=notes
            )

            total_value_received = Decimal('0.00')

            for item_data in receipt_items_data:
                po_item = item_data['po_item']
                qty_received = item_data['quantity_received']
                qty_damaged = item_data.get('quantity_damaged', 0)
                qty_rejected = item_data.get('quantity_rejected', 0)
                store = item_data.get('store')
                stock_item = item_data.get('stock_item')

                grn_item = GoodsReceiptItem.objects.create(
                    school=purchase_order.school,
                    goods_receipt=grn,
                    po_item=po_item,
                    quantity_received=qty_received,
                    quantity_damaged=qty_damaged,
                    quantity_rejected=qty_rejected
                )

                qty_accepted = grn_item.quantity_accepted

                if qty_accepted > 0:
                    # Update PO Item
                    po_item.received_quantity += qty_accepted
                    po_item.save()

                    value_received = qty_accepted * po_item.unit_price
                    total_value_received += value_received

                    # Update Inventory if applicable
                    if store and stock_item:
                        InventoryTransaction.objects.create(
                            school=purchase_order.school,
                            item=stock_item,
                            store=store,
                            transaction_type=InventoryTransaction.TransactionType.RECEIPT,
                            quantity=qty_accepted,
                            unit_cost=po_item.unit_price,
                            goods_receipt_item=grn_item,
                            reference_document=grn.grn_number
                        )
                        stock_item.current_stock += qty_accepted
                        # Moving average or last purchase price could be updated here
                        stock_item.unit_value = po_item.unit_price
                        stock_item.save()

            # Update PO Status
            all_fully_received = True
            any_received = False
            for item in purchase_order.items.all():
                if item.received_quantity > 0:
                    any_received = True
                if item.received_quantity < item.quantity:
                    all_fully_received = False

            if all_fully_received:
                purchase_order.status = PurchaseOrder.POStatus.COMPLETED
            elif any_received:
                purchase_order.status = PurchaseOrder.POStatus.PARTIALLY_RECEIVED
            purchase_order.save()

            # Emit Financial Event for GRN (Debit Inventory/Expense, Credit GRNI)
            if total_value_received > 0:
                FinancialEvent.objects.create(
                    school=purchase_order.school,
                    event_type=FinancialEventType.GOODS_RECEIPT,
                    source_reference=f"GRN-{grn.id}",
                    payload={
                        'grn_id': grn.id,
                        'vendor_id': purchase_order.vendor_id,
                        'total_value': str(total_value_received),
                        'purchase_order_id': purchase_order.id
                    }
                )

            return grn


class APService:
    @staticmethod
    def approve_supplier_invoice(invoice):
        """
        Approves an invoice, updates vendor AP balance, and emits Financial Event.
        """
        with transaction.atomic():
            if invoice.status != SupplierInvoice.InvoiceStatus.PENDING_APPROVAL:
                raise ValueError("Invoice must be in PENDING_APPROVAL status to approve.")

            invoice.status = SupplierInvoice.InvoiceStatus.APPROVED
            invoice.save()

            # Update Accounts Payable Ledger
            ap_account, _ = AccountsPayable.objects.get_or_create(
                school=invoice.school,
                vendor=invoice.vendor
            )
            ap_account.total_invoiced += invoice.total_amount
            ap_account.save()

            # Emit Financial Event (Debit GRNI/Expense, Credit AP)
            FinancialEvent.objects.create(
                school=invoice.school,
                event_type=FinancialEventType.SUPPLIER_INVOICE_APPROVED,
                source_reference=f"INV-{invoice.id}",
                payload={
                    'invoice_id': invoice.id,
                    'vendor_id': invoice.vendor.id,
                    'total_amount': str(invoice.total_amount)
                }
            )

            return invoice

    @staticmethod
    def process_supplier_payment(vendor, amount, payment_method, reference_number, invoice_ids, school_context):
        """
        Records a payment to a supplier, applies to invoices, updates AP balance, emits event.
        """
        with transaction.atomic():
            amount = Decimal(str(amount))
            payment = SupplierPayment.objects.create(
                school=school_context,
                vendor=vendor,
                amount=amount,
                payment_method=payment_method,
                reference_number=reference_number,
                status=SupplierPayment.PaymentStatus.APPROVED
            )

            invoices = SupplierInvoice.objects.filter(id__in=invoice_ids, school=school_context).order_by('due_date')
            
            remaining_payment = amount
            for inv in invoices:
                if remaining_payment <= 0:
                    break
                balance = inv.balance_due
                if balance > 0:
                    apply_amt = min(remaining_payment, balance)
                    inv.amount_paid += apply_amt
                    if inv.balance_due <= 0:
                        inv.status = SupplierInvoice.InvoiceStatus.PAID
                    else:
                        inv.status = SupplierInvoice.InvoiceStatus.PARTIALLY_PAID
                    inv.save()
                    payment.invoices.add(inv)
                    remaining_payment -= apply_amt

            ap_account, _ = AccountsPayable.objects.get_or_create(
                school=school_context,
                vendor=vendor
            )
            ap_account.total_paid += amount
            ap_account.save()

            # Emit Financial Event (Debit AP, Credit Cash/Bank)
            FinancialEvent.objects.create(
                school=school_context,
                event_type=FinancialEventType.SUPPLIER_PAYMENT,
                source_reference=f"PAY-{payment.id}",
                payload={
                    'payment_id': payment.id,
                    'vendor_id': vendor.id,
                    'amount': str(amount),
                    'payment_method': payment_method
                }
            )

            return payment
