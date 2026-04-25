from django.urls import path

from .views_tenant import TenantConfigView


urlpatterns = [
    path('tenants/config/', TenantConfigView.as_view(), name='tenant_config'),
]
