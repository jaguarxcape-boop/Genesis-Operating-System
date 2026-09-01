from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AnnouncementViewSet,
    SmsCreditAPIView,
    SmsTopupInitializeAPIView,
    SmsTopupVerifyAPIView,
    StudentSearchAPIView,
    HubtelDeliveryWebhookAPIView,
)

app_name = "communications"

router = DefaultRouter()
router.register(r"announcements", AnnouncementViewSet, basename="announcement")

urlpatterns = [
    path("", include(router.urls)),
    path("sms-credit/", SmsCreditAPIView.as_view(), name="sms_credit"),
    path("sms-credit/topup/init/", SmsTopupInitializeAPIView.as_view(), name="sms_topup_init"),
    path("sms-credit/topup/verify/", SmsTopupVerifyAPIView.as_view(), name="sms_topup_verify"),
    path("student-search/", StudentSearchAPIView.as_view(), name="student_search"),
    path("webhooks/hubtel/delivery/", HubtelDeliveryWebhookAPIView.as_view(), name="hubtel_delivery_webhook"),
]