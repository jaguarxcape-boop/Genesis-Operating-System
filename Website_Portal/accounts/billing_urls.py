from django.urls import path
from .api.billing_views import SubscriptionStatusView, InitializePaymentView, InvoiceListView

urlpatterns = [
    path('status/', SubscriptionStatusView.as_view(), name='billing-status'),
    path('pay/', InitializePaymentView.as_view(), name='billing-pay'),
    path('invoices/', InvoiceListView.as_view(), name='billing-invoices'),
]
