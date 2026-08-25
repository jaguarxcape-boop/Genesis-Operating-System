from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from django.utils import timezone

from accounts.models import SchoolSubscription, SubscriptionInvoice
from portal.saas_billing import SaaS_BillingEngine
from portal.tenant_context import get_current_school_id

class SubscriptionStatusView(APIView):
    permission_classes = [IsAuthenticated]
     
    def get(self, request):
        school_id = getattr(request.user, 'school_id', None) or get_current_school_id()
        if not school_id:
            return Response({"error": "No school context found"}, status=400)
            
        try:
            sub = SchoolSubscription.objects.get(school_id=school_id)
        except SchoolSubscription.DoesNotExist:
            from accounts.models import School
            sub = SchoolSubscription.objects.create(school=School.objects.get(id=school_id))
            
        # Get active students count
        student_count = SaaS_BillingEngine.calculate_active_students(sub.school)
        amount_due, _ = SaaS_BillingEngine.calculate_annual_bill(sub.school)
        
        # Check for pending invoices
        pending_invoice = sub.invoices.filter(status=SubscriptionInvoice.Status.PENDING).first()
        
        data = {
            "status": sub.status,
            "price_per_student": float(sub.price_per_student),
            "student_count": student_count,
            "estimated_annual_bill": float(amount_due),
            "current_period_end": sub.current_period_end,
            "has_pending_invoice": pending_invoice is not None,
            "pending_invoice_amount": float(pending_invoice.amount_due) if pending_invoice else None,
            "pending_invoice_reference": pending_invoice.paystack_reference if pending_invoice else None,
        }
        return Response(data)


class InitializePaymentView(APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        school_id = getattr(request.user, 'school_id', None) or get_current_school_id()
        if not school_id:
            return Response({"error": "No school context found"}, status=400)
            
        try:
            sub = SchoolSubscription.objects.get(school_id=school_id)
        except SchoolSubscription.DoesNotExist:
            return Response({"error": "No active subscription"}, status=404)
            
        # Find any existing pending invoice
        pending_invoice = sub.invoices.filter(status=SubscriptionInvoice.Status.PENDING).first()
        if pending_invoice:
            # Void the old pending invoice to prevent Paystack 'Duplicate Transaction Reference'
            # if the user abandoned the checkout and is retrying.
            pending_invoice.status = SubscriptionInvoice.Status.VOID
            pending_invoice.save()
            
        # Always generate a fresh invoice with a new reference for the checkout attempt
        pending_invoice = SaaS_BillingEngine.generate_annual_invoice(sub.school)
            
        # Initialize payment with Paystack
        response = SaaS_BillingEngine.initialize_payment(pending_invoice, request.user.email)
        
        if response.get("status"):
            return Response({
                "checkout_url": response["data"]["authorization_url"],
                "reference": response["data"]["reference"]
            })
        else:
            return Response({"error": "Failed to initialize payment", "details": response.get("message")}, status=400)


class InvoiceListView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school_id = getattr(request.user, 'school_id', None) or get_current_school_id()
        if not school_id:
            return Response({"error": "No school context found"}, status=400)
            
        invoices = SubscriptionInvoice.objects.filter(
            subscription__school_id=school_id
        ).exclude(
            status=SubscriptionInvoice.Status.VOID
        ).order_by('-issued_at')
        
        data = [{
            "id": inv.id,
            "amount_due": float(inv.amount_due),
            "status": inv.status,
            "issued_at": inv.issued_at,
            "paid_at": inv.paid_at,
            "reference": inv.paystack_reference,
            "student_count": inv.student_count_at_billing
        } for inv in invoices]
        
        return Response(data)
