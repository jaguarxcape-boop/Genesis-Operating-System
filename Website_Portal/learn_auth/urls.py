from django.urls import path

from .views import csrf_seed, logout, logout_all, me, onboarding, request_otp, switch_profile, verify_otp
from .views import (
    account_delete,
    artifact_delete,
    artifact_list,
    artifact_upsert,
    guest_import,
    pin_set,
    profile_create,
    profile_delete,
    profile_list,
    recovery_email_set,
    share_create,
    share_moderate,
    share_report,
    share_revoke,
    share_view,
)


urlpatterns = [
    path("csrf/", csrf_seed, name="learn_auth_csrf"),
    path("otp/request/", request_otp, name="learn_auth_request_otp"),
    path("otp/verify/", verify_otp, name="learn_auth_verify_otp"),
    path("me/", me, name="learn_auth_me"),
    path("logout/", logout, name="learn_auth_logout"),
    path("logout-all/", logout_all, name="learn_auth_logout_all"),
    path("profiles/switch/", switch_profile, name="learn_auth_switch_profile"),
    path("onboarding/", onboarding, name="learn_auth_onboarding"),
    path("profiles/", profile_list, name="learn_auth_profile_list"),
    path("profiles/create/", profile_create, name="learn_auth_profile_create"),
    path("profiles/delete/", profile_delete, name="learn_auth_profile_delete"),
    path("artifacts/", artifact_list, name="learn_auth_artifact_list"),
    path("artifacts/upsert/", artifact_upsert, name="learn_auth_artifact_upsert"),
    path("artifacts/delete/", artifact_delete, name="learn_auth_artifact_delete"),
    path("guest/import/", guest_import, name="learn_auth_guest_import"),
    path("security/pin/", pin_set, name="learn_auth_pin_set"),
    path("security/recovery-email/", recovery_email_set, name="learn_auth_recovery_email_set"),
    path("account/delete/", account_delete, name="learn_auth_account_delete"),
    path("shares/create/", share_create, name="learn_auth_share_create"),
    path("shares/revoke/", share_revoke, name="learn_auth_share_revoke"),
    path("shares/moderate/", share_moderate, name="learn_auth_share_moderate"),
    path("shares/<str:token>/", share_view, name="learn_auth_share_view"),
    path("shares/<str:token>/report/", share_report, name="learn_auth_share_report"),
]
