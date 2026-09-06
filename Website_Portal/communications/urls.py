from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AnnouncementViewSet,
    SmsCreditAPIView,
    SmsTopupInitializeAPIView,
    SmsTopupVerifyAPIView,
    StudentSearchAPIView,
    HubtelDeliveryWebhookAPIView,
    VynfyDeliveryWebhookAPIView,
)
from .sender_id_views import (
    SenderIdStatusAPIView,
    SenderIdRequestCreateAPIView,
    SenderIdHistoryAPIView,
    AdminSenderIdActionAPIView,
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
    path("webhooks/vynfy/delivery/", VynfyDeliveryWebhookAPIView.as_view(), name="vynfy_delivery_webhook"),
    # Custom SMS Sender ID Request & Management (Genesis OS Managed)
    path("sender-id/status/", SenderIdStatusAPIView.as_view(), name="sender_id_status"),
    path("sender-id/request/", SenderIdRequestCreateAPIView.as_view(), name="sender_id_request_create"),
    path("sender-id/history/", SenderIdHistoryAPIView.as_view(), name="sender_id_history"),
    path("admin/sender-id/<int:pk>/action/", AdminSenderIdActionAPIView.as_view(), name="admin_sender_id_action"),
]