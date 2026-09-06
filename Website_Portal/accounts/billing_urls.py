from django.urls import path
from .api.billing_views import (
    SubscriptionStatusView,
    InitializePaymentView,
    InvoiceListView,
    VerifyPaymentView
)

urlpatterns = [
    path('status/', SubscriptionStatusView.as_view(), name='billing-status'),
    path('pay/', InitializePaymentView.as_view(), name='billing-pay'),
    path('invoices/', InvoiceListView.as_view(), name='billing-invoices'),
    path('verify/', VerifyPaymentView.as_view(), name='billing-verify'),
]
