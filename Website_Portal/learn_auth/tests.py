from datetime import timedelta
import json
from unittest.mock import patch

from django.conf import settings
from django.test import Client, RequestFactory, TestCase, override_settings
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from Website_Portal.urls import _inject_runtime_config
from accounts.models import School, User

from .models import (
    LearnAccount,
    LearnArtifact,
    LearnModerator,
    LearnProfile,
    LearnSecurityAudit,
    LearnSession,
    OTPChallenge,
    ShareLink,
    ShareReport,
)
from .routers import LearnDatabaseRouter
from .views import challenge_hash, normalize_ghana_phone, phone_hash


@override_settings(
    DEBUG=True,
    MOCK_SMS=True,
    LEARN_AUTH_PEPPER="test-learn-pepper",
    LEARN_SESSION_COOKIE="learn_session",
    LEARN_HOSTS=["learn.localhost"],
)
class LearnAuthTests(TestCase):
    databases = {"default", "learn"}

    def _issue_known_otp(self, phone="0501234567", code="123456", client=None):
        client = client or self.client
        resp = client.post(
            "/api/learn/auth/otp/request/",
            {"phone": phone},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(resp.status_code, 200)
        e164 = normalize_ghana_phone(phone)
        challenge = OTPChallenge.objects.using("learn").filter(phone_e164=e164).latest("created_at")
        challenge.code_hash = challenge_hash(str(challenge.id), code)
        challenge.save(update_fields=["code_hash"])
        return challenge

    def _sign_in_with_profile(self, phone="0501234567", code="123456", kind="learner", display_name="Ama", client=None):
        client = client or self.client
        self._issue_known_otp(phone=phone, code=code, client=client)
        verify_resp = client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": phone, "code": code},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(verify_resp.status_code, 200)
        onboard_resp = client.post(
            "/api/learn/auth/onboarding/",
            {
                "kind": kind,
                "display_name": display_name,
                "grade_level": "Basic 6" if kind == "learner" else "",
                "consent": True,
                "consent_version": "2026-01",
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(onboard_resp.status_code, 200)
        return verify_resp, onboard_resp

    def test_normalizes_ghana_phone_numbers(self):
        self.assertEqual(normalize_ghana_phone("0501234567"), "+233501234567")
        self.assertEqual(normalize_ghana_phone("+233501234567"), "+233501234567")
        self.assertEqual(normalize_ghana_phone("247816827"), "+233247816827")
        self.assertEqual(normalize_ghana_phone("24 781 6827"), "+233247816827")
        self.assertIsNone(normalize_ghana_phone("020123456"))
        self.assertIsNone(normalize_ghana_phone("020123456789"))
        self.assertIsNone(normalize_ghana_phone("0191234567"))

    def test_request_and_verify_two_step_onboarding_and_resume(self):
        self._issue_known_otp(phone="0501234567", code="123456")

        verify_resp = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0501234567", "code": "123456"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(verify_resp.status_code, 200)
        verify_data = verify_resp.json()
        self.assertTrue(verify_data["authenticated"])
        self.assertTrue(verify_data["onboarding_required"])
        self.assertIsNone(verify_data["profile"])
        self.assertTrue(verify_resp.cookies["learn_session"].value)

        me_before = self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(me_before.status_code, 200)
        self.assertTrue(me_before.json()["authenticated"])
        self.assertTrue(me_before.json()["onboarding_required"])
        self.assertIsNone(me_before.json()["profile"])

        onboard_resp = self.client.post(
            "/api/learn/auth/onboarding/",
            {
                "kind": "learner",
                "display_name": "Ama",
                "grade_level": "Basic 6",
                "consent": True,
                "consent_version": "2026-01",
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(onboard_resp.status_code, 200)
        onboard_data = onboard_resp.json()
        self.assertTrue(onboard_data["authenticated"])
        self.assertFalse(onboard_data["onboarding_required"])
        self.assertEqual(onboard_data["profile"]["kind"], "learner")

        account = LearnAccount.objects.using("learn").get(phone_e164="+233501234567")
        self.assertEqual(account.profiles.using("learn").get().display_name, "Ama")

    def test_returning_user_logs_in_without_onboarding(self):
        self._sign_in_with_profile(phone="0551234567", code="111222", kind="teacher", display_name="Mr. Mensah")
        logout_resp = self.client.post("/api/learn/auth/logout/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(logout_resp.status_code, 200)

        # Clear resend cooldown so we can issue a fresh returning-user OTP immediately
        OTPChallenge.objects.using("learn").filter(phone_e164="+233551234567").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0551234567", code="333444")
        verify_resp = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0551234567", "code": "333444"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(verify_resp.status_code, 200)
        data = verify_resp.json()
        self.assertTrue(data["authenticated"])
        self.assertFalse(data["onboarding_required"])
        self.assertEqual(data["profile"]["kind"], "teacher")
        self.assertEqual(data["profile"]["display_name"], "Mr. Mensah")

    def test_cross_auth_isolation_with_real_school_jwt_and_real_endpoint(self):
        school = School.objects.create(name="Isolation Academy", subdomain="isolation-test")
        user = User.unfiltered_objects.create(
            username="teacher1",
            first_name="Kofi",
            last_name="Boateng",
            school=school,
            role=User.Role.STAFF,
            is_approved=True,
            is_active=True,
        )
        real_jwt = str(RefreshToken.for_user(user).access_token)

        learn_resp = self.client.get(
            "/api/learn/auth/me/",
            HTTP_AUTHORIZATION=f"Bearer {real_jwt}",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(learn_resp.status_code, 401)
        self.assertFalse(learn_resp.json().get("authenticated", False))

        # Now sign in as a real Learn user and replay the Learn cookie against real Genesis OS /api/auth/me/
        self._sign_in_with_profile(phone="0509998888", code="222333")
        school_resp = self.client.get(
            "/api/auth/me/",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(school_resp.status_code, 401)

    def test_cors_preflight_and_origin_blocked_for_school_subdomain(self):
        get_resp = self.client.get(
            "/api/learn/auth/me/",
            HTTP_ORIGIN="http://school.localhost:8000",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(get_resp.status_code, 403)
        self.assertNotIn("Access-Control-Allow-Origin", get_resp.headers)

        preflight_resp = self.client.options(
            "/api/learn/auth/me/",
            HTTP_ORIGIN="http://school.localhost:8000",
            HTTP_HOST="learn.localhost:8000",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        )
        self.assertNotEqual(preflight_resp.headers.get("Access-Control-Allow-Origin"), "http://school.localhost:8000")

        allowed_preflight = self.client.options(
            "/api/learn/auth/me/",
            HTTP_ORIGIN="http://learn.localhost:8000",
            HTTP_HOST="learn.localhost:8000",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        )
        self.assertEqual(allowed_preflight.headers.get("Access-Control-Allow-Origin"), "http://learn.localhost:8000")

        evil_origin = self.client.post(
            "/api/learn/auth/otp/request/",
            {"phone": "0501234567"},
            content_type="application/json",
            HTTP_ORIGIN="https://evil-learn.localhost:5173",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(evil_origin.status_code, 403)

    @override_settings(
        DEBUG=False,
        SECURE_SSL_REDIRECT=False,
        LEARN_HOSTS=["learn.genesisengine.org", "study.genesisengine.org"],
    )
    def test_cors_and_origin_allow_study_staging_host_in_production_mode(self):
        allowed_preflight = self.client.options(
            "/api/learn/auth/me/",
            HTTP_ORIGIN="https://study.genesisengine.org",
            HTTP_HOST="study.genesisengine.org",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        )
        self.assertEqual(
            allowed_preflight.headers.get("Access-Control-Allow-Origin"),
            "https://study.genesisengine.org",
        )

        allowed_csrf = self.client.get(
            "/api/learn/auth/csrf/",
            HTTP_ORIGIN="https://study.genesisengine.org",
            HTTP_HOST="study.genesisengine.org",
        )
        self.assertEqual(allowed_csrf.status_code, 200)

        untrusted_study = self.client.get(
            "/api/learn/auth/csrf/",
            HTTP_ORIGIN="https://study.evil.example",
            HTTP_HOST="study.genesisengine.org",
        )
        self.assertEqual(untrusted_study.status_code, 403)
        self.assertNotIn("Access-Control-Allow-Origin", untrusted_study.headers)

    def test_otp_lockout_after_five_failures_and_expiry(self):
        self._issue_known_otp(phone="0241234567", code="987654")
        for wrong in ("000001", "000002", "000003", "000004", "000005"):
            resp = self.client.post(
                "/api/learn/auth/otp/verify/",
                {"phone": "0241234567", "code": wrong},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(resp.status_code, 400)

        # Even the real code must fail now that 5 attempts invalidated the challenge
        locked_resp = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0241234567", "code": "987654"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(locked_resp.status_code, 400)

        challenge = OTPChallenge.objects.using("learn").filter(phone_e164="+233241234567").latest("created_at")
        self.assertIsNotNone(challenge.invalidated_at)

        # Test expiry
        challenge_exp = self._issue_known_otp(phone="0247654321", code="445566")
        OTPChallenge.objects.using("learn").filter(pk=challenge_exp.pk).update(
            expires_at=timezone.now() - timedelta(seconds=10)
        )
        exp_resp = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0247654321", "code": "445566"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(exp_resp.status_code, 400)

    def test_otp_replay_is_rejected(self):
        self._issue_known_otp(phone="0501234568", code="654321")
        payload = {"phone": "0501234568", "code": "654321"}
        first = self.client.post("/api/learn/auth/otp/verify/", payload, content_type="application/json", HTTP_HOST="learn.localhost:8000")
        replay = self.client.post("/api/learn/auth/otp/verify/", payload, content_type="application/json", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(first.status_code, 200)
        self.assertEqual(replay.status_code, 400)

    def test_suspended_account_revokes_existing_session(self):
        self._sign_in_with_profile(phone="0271112222", code="121212")
        account = LearnAccount.objects.using("learn").get(phone_e164="+233271112222")
        account.status = LearnAccount.Status.SUSPENDED
        account.save(using="learn", update_fields=["status"])

        me_resp = self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(me_resp.status_code, 401)
        session = LearnSession.objects.using("learn").filter(account=account).latest("created_at")
        self.assertIsNotNone(session.revoked_at)

    def test_csrf_enforced_on_mutations(self):
        csrf_client = Client(enforce_csrf_checks=True)
        no_csrf = csrf_client.post(
            "/api/learn/auth/otp/request/",
            {"phone": "0505556666"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(no_csrf.status_code, 403)

        seed = csrf_client.get("/api/learn/auth/csrf/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(seed.status_code, 200)
        token = seed.json()["csrfToken"]

        with_csrf = csrf_client.post(
            "/api/learn/auth/otp/request/",
            {"phone": "0505556666"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(with_csrf.status_code, 200)

    def test_logout_and_logout_all_revoke_sessions(self):
        c1 = Client()
        c2 = Client()
        self._sign_in_with_profile(phone="0261112233", code="101010", client=c1)
        OTPChallenge.objects.using("learn").filter(phone_e164="+233261112233").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0261112233", code="202020", client=c2)
        c2.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0261112233", "code": "202020"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )

        # Single logout revokes c1 only and writes audit record
        self.assertEqual(c1.post("/api/learn/auth/logout/", HTTP_HOST="learn.localhost:8000").status_code, 200)
        self.assertEqual(c1.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)
        self.assertEqual(c2.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 200)
        self.assertTrue(LearnSecurityAudit.objects.using("learn").filter(event="logout").exists())

        # Create a 3rd session and logout_all revokes both c2 and c3
        c3 = Client()
        OTPChallenge.objects.using("learn").filter(phone_e164="+233261112233").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0261112233", code="303030", client=c3)
        c3.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0261112233", "code": "303030"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(c2.post("/api/learn/auth/logout-all/", HTTP_HOST="learn.localhost:8000").status_code, 200)
        self.assertEqual(c2.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)
        self.assertEqual(c3.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)

    def test_switch_profile_validates_uuid_and_prevents_idor(self):
        c1 = Client()
        c2 = Client()
        self._sign_in_with_profile(phone="0503331111", code="111111", display_name="User1", client=c1)
        _, onboard2 = self._sign_in_with_profile(phone="0503332222", code="222222", display_name="User2", client=c2)
        other_profile_id = onboard2.json()["profile"]["id"]

        bad_uuid = c1.post(
            "/api/learn/auth/profiles/switch/",
            {"profile_id": "not-a-uuid"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(bad_uuid.status_code, 400)

        idor_resp = c1.post(
            "/api/learn/auth/profiles/switch/",
            {"profile_id": other_profile_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(idor_resp.status_code, 404)

    @override_settings(
        MOCK_SMS=False,
        VYNFY_API_KEY="shared-key",
        VYNFY_SENDER_ID="GenesisOs",
        LEARN_VYNFY_API_KEY="shared-key",
        LEARN_VYNFY_SENDER_ID="GenesisOs",
    )
    def test_vynfy_dispatcher_uses_shared_vynfy_key_and_sender(self):
        with patch("accounts.otp_dispatchers.VynfySMSDispatcher") as mock_dispatcher_cls:
            instance = mock_dispatcher_cls.return_value
            resp = self.client.post(
                "/api/learn/auth/otp/request/",
                {"phone": "0591234567"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(resp.status_code, 200)
            mock_dispatcher_cls.assert_called_once_with(
                api_key="shared-key",
                sender_id="GenesisOs",
            )
            instance.send_message.assert_called_once()
            _, kwargs = instance.send_message.call_args
            self.assertEqual(kwargs.get("sender_id"), "GenesisOs")

    def test_guest_import_artifact_sync_profile_pin_and_share(self):
        self._sign_in_with_profile(phone="0507771234", code="778899", kind="teacher", display_name="Akos")
        client = self.client

        import_resp = client.post(
            "/api/learn/auth/guest/import/",
            {
                "lessons": [{"id": "lesson-1", "lesson": {"title": "Fractions"}}],
                "goals": [{"id": "goal-1", "topic": "Fractions", "progress": 0.5}],
                "practice": {"attemptId": "practice-1", "index": 2},
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(import_resp.status_code, 200)
        self.assertGreater(import_resp.json()["imported"], 0)

        account = LearnAccount.objects.using("learn").get(phone_e164="+233507771234")
        profile = account.profiles.using("learn").get()
        self.assertTrue(LearnArtifact.objects.using("learn").filter(profile=profile, kind="lesson", external_id="lesson-1").exists())
        self.assertTrue(LearnArtifact.objects.using("learn").filter(profile=profile, kind="goal", external_id="goal-1").exists())

        resource_resp = client.post(
            "/api/learn/auth/artifacts/upsert/",
            {
                "kind": "teacher_resource",
                "external_id": "resource-1",
                "payload": {"title": "Fractions lesson", "content": "<b>Halves</b>"},
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(resource_resp.status_code, 200)
        artifact_id = resource_resp.json()["artifact"]["id"]

        share_resp = client.post(
            "/api/learn/auth/shares/create/",
            {"artifact_id": artifact_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(share_resp.status_code, 201)
        token = share_resp.json()["token"]

        public_resp = client.get(
            f"/api/learn/auth/shares/{token}/",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(public_resp.status_code, 200)
        self.assertEqual(public_resp.json()["resource"]["content"], "Halves")
        self.assertNotIn("<b>", public_resp.json()["resource"]["content"])

        revoke_resp = client.post(
            "/api/learn/auth/shares/revoke/",
            {"share_id": share_resp.json()["share_id"]},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(revoke_resp.status_code, 200)
        revoked_resp = client.get(
            f"/api/learn/auth/shares/{token}/",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(revoked_resp.status_code, 410)

        pin_resp = client.post(
            "/api/learn/auth/security/pin/",
            {"pin": "2468"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(pin_resp.status_code, 200)
        account.refresh_from_db(using="learn")
        self.assertTrue(account.pin_hash)

    def test_sms_rate_limits_and_daily_cap_return_429(self):
        # 1) phone_hour limit = 4
        for idx in range(4):
            if idx > 0:
                OTPChallenge.objects.using("learn").filter(phone_e164="+233501119999").update(
                    resend_available_at=timezone.now() - timedelta(seconds=5)
                )
            resp = self.client.post(
                "/api/learn/auth/otp/request/",
                {"phone": "0501119999"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(resp.status_code, 200)
        OTPChallenge.objects.using("learn").filter(phone_e164="+233501119999").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        blocked_phone = self.client.post(
            "/api/learn/auth/otp/request/",
            {"phone": "0501119999"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(blocked_phone.status_code, 429)

        # 2) Global LEARN_SMS_DAILY_CAP = 5 (4 already used above)
        with override_settings(LEARN_SMS_DAILY_CAP=5):
            ok_fifth = self.client.post(
                "/api/learn/auth/otp/request/",
                {"phone": "0542228888"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(ok_fifth.status_code, 200)
            blocked_cap = self.client.post(
                "/api/learn/auth/otp/request/",
                {"phone": "0553337777"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(blocked_cap.status_code, 429)

    def test_database_router_isolates_learn_auth(self):
        router = LearnDatabaseRouter()
        self.assertEqual(router.db_for_read(LearnAccount), "learn")
        self.assertEqual(router.db_for_write(LearnAccount), "learn")
        self.assertIsNone(router.db_for_read(User))
        self.assertTrue(router.allow_migrate("learn", "learn_auth"))
        self.assertFalse(router.allow_migrate("default", "learn_auth"))
        self.assertFalse(router.allow_migrate("learn", "accounts"))
        self.assertFalse(router.allow_relation(LearnAccount(), User()))

    def test_malformed_json_invalid_version_and_conflict_409(self):
        self._sign_in_with_profile(phone="0504445566", code="454545", kind="teacher", display_name="Ama")
        for endpoint in (
            "/api/learn/auth/artifacts/upsert/",
            "/api/learn/auth/profiles/create/",
            "/api/learn/auth/security/recovery-email/",
            "/api/learn/auth/account/delete/",
            "/api/learn/auth/shares/create/",
        ):
            bad_json = self.client.post(
                endpoint,
                "{not-json",
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(bad_json.status_code, 400, f"Expected 400 for malformed JSON on {endpoint}")

        first = self.client.post(
            "/api/learn/auth/artifacts/upsert/",
            {"kind": "lesson", "external_id": "l-ver", "payload": {"title": "v1"}},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(first.status_code, 200)
        bad_ver = self.client.post(
            "/api/learn/auth/artifacts/upsert/",
            {"kind": "lesson", "external_id": "l-ver", "payload": {"title": "v2"}, "version": "abc"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(bad_ver.status_code, 400)
        stale_ver = self.client.post(
            "/api/learn/auth/artifacts/upsert/",
            {"kind": "lesson", "external_id": "l-ver", "payload": {"title": "v2"}, "version": 99},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(stale_ver.status_code, 409)
        self.assertIn("conflict", stale_ver.json())

    def test_guest_import_is_idempotent_via_guest_imported_at(self):
        self._sign_in_with_profile(phone="0506667788", code="676767", kind="learner", display_name="Kofi")
        payload = {"lessons": [{"id": "g-1", "title": "Fractions"}], "goals": [{"id": "goal-1", "status": "started"}]}
        first = self.client.post(
            "/api/learn/auth/guest/import/",
            payload,
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["imported"], 2)
        second = self.client.post(
            "/api/learn/auth/guest/import/",
            payload,
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json()["imported"], 0)
        self.assertTrue(second.json()["already_imported"])

    def test_profile_create_and_delete_lifecycle(self):
        _, onboard = self._sign_in_with_profile(phone="0508889900", code="889900", kind="learner", display_name="Child1")
        p1_id = onboard.json()["profile"]["id"]
        # Cannot delete last remaining profile
        cannot = self.client.post(
            "/api/learn/auth/profiles/delete/",
            {"profile_id": p1_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(cannot.status_code, 400)

        created = self.client.post(
            "/api/learn/auth/profiles/create/",
            {"kind": "learner", "display_name": "Child2", "grade_level": "Basic 4", "is_household_child": True},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(created.status_code, 201)
        p2_id = created.json()["created_profile_id"]
        self.assertEqual(
            self.client.post(
                "/api/learn/auth/profiles/switch/",
                {"profile_id": p2_id},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            200,
        )
        deleted = self.client.post(
            "/api/learn/auth/profiles/delete/",
            {"profile_id": p1_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(deleted.status_code, 200)
        account = LearnAccount.objects.using("learn").get(phone_e164="+233508889900")
        self.assertEqual(str(account.last_active_profile_id), p2_id)
        remaining = LearnProfile.objects.using("learn").get(pk=p2_id)
        self.assertTrue(remaining.is_default)

    def test_account_delete_revokes_shares_and_scrubs_profile(self):
        self._sign_in_with_profile(phone="0549991111", code="135791", kind="teacher", display_name="TeacherDel")
        account = LearnAccount.objects.using("learn").get(phone_e164="+233549991111")
        original_hash = phone_hash("+233549991111")
        profile = account.profiles.using("learn").get()
        profile.grade_level = "JHS 2"
        profile.subjects = ["Mathematics"]
        profile.school_name = "Accra High"
        profile.preferred_dialect = "Twi"
        profile.preferences = {"theme": "dark"}
        profile.save(
            using="learn",
            update_fields=["grade_level", "subjects", "school_name", "preferred_dialect", "preferences"],
        )

        res = self.client.post(
            "/api/learn/auth/artifacts/upsert/",
            {"kind": "teacher_resource", "external_id": "del-res", "payload": {"title": "Temp", "content": "Hello"}},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        share = self.client.post(
            "/api/learn/auth/shares/create/",
            {"artifact_id": res.json()["artifact"]["id"]},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        token = share.json()["token"]

        wrong_confirm = self.client.post(
            "/api/learn/auth/account/delete/",
            {"confirmation": "NO"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(wrong_confirm.status_code, 400)

        deleted = self.client.post(
            "/api/learn/auth/account/delete/",
            {"confirmation": "DELETE"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)
        self.assertEqual(self.client.get(f"/api/learn/auth/shares/{token}/", HTTP_HOST="learn.localhost:8000").status_code, 410)

        account.refresh_from_db(using="learn")
        profile.refresh_from_db(using="learn")
        self.assertTrue(account.phone_e164.startswith("del:"))
        self.assertIsNone(account.last_active_profile_id)
        self.assertEqual(profile.grade_level, "")
        self.assertEqual(profile.subjects, [])
        self.assertEqual(profile.school_name, "")
        self.assertEqual(profile.preferred_dialect, "")
        self.assertEqual(profile.preferences, {})
        self.assertTrue(
            LearnSecurityAudit.objects.using("learn").filter(event="account_deleted", phone_hash=original_hash).exists()
        )

    def test_share_report_rate_limit_and_learn_moderator_takedown(self):
        teacher_client = Client()
        mod_client = Client()
        self._sign_in_with_profile(phone="0501239876", code="246810", kind="teacher", display_name="Author", client=teacher_client)
        res = teacher_client.post(
            "/api/learn/auth/artifacts/upsert/",
            {"kind": "teacher_resource", "external_id": "mod-res", "payload": {"title": "Note", "content": "A & B's test <script>alert(1)</script>"}},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        share = teacher_client.post(
            "/api/learn/auth/shares/create/",
            {"artifact_id": res.json()["artifact"]["id"]},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        share_id = share.json()["share_id"]
        token = share.json()["token"]

        viewed = self.client.get(f"/api/learn/auth/shares/{token}/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(viewed.status_code, 200)
        self.assertIn("A & B's test", viewed.json()["resource"]["content"])
        self.assertNotIn("<script>", viewed.json()["resource"]["content"])

        # Non-moderator Learn user gets 403 on share_moderate
        self.assertEqual(
            teacher_client.post(
                "/api/learn/auth/shares/moderate/",
                {"share_id": share_id},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            403,
        )

        # Rate-limit share_report: 10 allowed, 11th -> 429
        for _ in range(10):
            r = self.client.post(
                f"/api/learn/auth/shares/{token}/report/",
                {"reason": "spam"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(r.status_code, 200)
        r_blocked = self.client.post(
            f"/api/learn/auth/shares/{token}/report/",
            {"reason": "spam"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(r_blocked.status_code, 429)

        # Grant LearnModerator in learn DB and verify takedown works
        self._sign_in_with_profile(phone="0507654321", code="112233", kind="teacher", display_name="Mod", client=mod_client)
        mod_account = LearnAccount.objects.using("learn").get(phone_e164="+233507654321")
        LearnModerator.objects.using("learn").create(account=mod_account, active=True, scopes=["share_moderation"])
        takedown = mod_client.post(
            "/api/learn/auth/shares/moderate/",
            {"share_id": share_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(takedown.status_code, 200)
        self.assertEqual(self.client.get(f"/api/learn/auth/shares/{token}/", HTTP_HOST="learn.localhost:8000").status_code, 410)
        self.assertFalse(ShareReport.objects.using("learn").filter(share_id=share_id, resolved_at__isnull=True).exists())

    def test_global_settings_strict_7_day_and_question_streaming_config(self):
        self.assertLessEqual(settings.LEARN_SESSION_ABSOLUTE_DAYS, 7)
        self.assertLessEqual(settings.LEARN_SESSION_LIFETIME_DAYS, 7)
        self.assertEqual(settings.LEARN_SESSION_ABSOLUTE_DAYS, 7)
        self.assertEqual(settings.LEARN_SESSION_LIFETIME_DAYS, 7)
        self.assertIsInstance(settings.QUESTION_STREAMING_ENABLED, bool)

        factory = RequestFactory()
        request = factory.get("/", HTTP_HOST="learn.localhost:8000")
        with override_settings(QUESTION_STREAMING_ENABLED=True):
            html = _inject_runtime_config("<html><head></head><body></body></html>", request)
            self.assertIn('"questionStreamingEnabled": true', html)
        with override_settings(QUESTION_STREAMING_ENABLED=False):
            html = _inject_runtime_config("<html><head></head><body></body></html>", request)
            self.assertIn('"questionStreamingEnabled": false', html)

    def test_strict_seven_day_non_sliding_session_and_expiry_contract(self):
        verify_resp, _ = self._sign_in_with_profile(phone="0502223344", code="123123", kind="learner", display_name="Yaw")
        self.assertEqual(verify_resp.cookies["learn_session"]["max-age"], 7 * 86400)

        account = LearnAccount.objects.using("learn").get(phone_e164="+233502223344")
        session = LearnSession.objects.using("learn").filter(account=account).latest("created_at")
        self.assertEqual(session.expires_at, session.absolute_expires_at)
        self.assertLessEqual(
            abs((session.expires_at - session.created_at).total_seconds() - 7 * 86400),
            5,
        )

        # Simulate activity at Day 6 (>30m since last_seen_at): last_seen_at updates, expires_at MUST NOT extend
        now = timezone.now()
        day6_created = now - timedelta(days=6)
        day6_deadline = day6_created + timedelta(days=7)
        old_last_seen = now - timedelta(hours=2)
        LearnSession.objects.using("learn").filter(pk=session.pk).update(
            created_at=day6_created,
            expires_at=day6_deadline,
            absolute_expires_at=day6_deadline,
            last_seen_at=old_last_seen,
        )

        day6_me = self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(day6_me.status_code, 200)
        day6_data = day6_me.json()
        self.assertTrue(day6_data["authenticated"])
        self.assertIn("session", day6_data)
        self.assertEqual(day6_data["session"]["id"], str(session.id))
        self.assertGreater(day6_data["session"]["remaining_seconds"], 86000)
        self.assertLessEqual(day6_data["session"]["remaining_seconds"], 86400)

        session.refresh_from_db(using="learn")
        self.assertEqual(session.expires_at, day6_deadline)
        self.assertEqual(session.absolute_expires_at, day6_deadline)
        self.assertGreater(session.last_seen_at, old_last_seen)

        # Legacy 30/90d session older than 7 days must still fail strict is_valid()
        legacy_created = now - timedelta(days=7, seconds=1)
        LearnSession.objects.using("learn").filter(pk=session.pk).update(
            created_at=legacy_created,
            expires_at=now + timedelta(days=23),
            absolute_expires_at=now + timedelta(days=83),
        )
        session.refresh_from_db(using="learn")
        self.assertFalse(session.is_valid())

        # Simulate Day 7 + 1 second: me/ returns structured 401 session_expired, deletes cookie, revokes session & audits
        LearnSession.objects.using("learn").filter(pk=session.pk).update(
            created_at=legacy_created,
            expires_at=legacy_created + timedelta(days=7),
            absolute_expires_at=legacy_created + timedelta(days=7),
            revoked_at=None,
        )
        expired_me = self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(expired_me.status_code, 401)
        self.assertEqual(
            expired_me.json(),
            {
                "authenticated": False,
                "code": "session_expired",
                "detail": "Your 7-day session has expired. Please sign in again.",
            },
        )
        self.assertEqual(expired_me.cookies["learn_session"]["max-age"], 0)
        self.assertEqual(expired_me.cookies["learn_session"].value, "")

        session.refresh_from_db(using="learn")
        self.assertIsNotNone(session.revoked_at)
        self.assertTrue(
            LearnSecurityAudit.objects.using("learn").filter(event="session_expired", account=account).exists()
        )

        # Also verify _require_profile_session endpoints return structured 401 session_expired on expired cookie
        c2 = Client()
        self._sign_in_with_profile(phone="0502223355", code="234234", client=c2)
        s2 = LearnSession.objects.using("learn").filter(account__phone_e164="+233502223355").latest("created_at")
        past_created = timezone.now() - timedelta(days=7, seconds=5)
        LearnSession.objects.using("learn").filter(pk=s2.pk).update(
            created_at=past_created,
            expires_at=past_created + timedelta(days=7),
            absolute_expires_at=past_created + timedelta(days=7),
        )
        expired_artifacts = c2.get("/api/learn/auth/artifacts/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(expired_artifacts.status_code, 401)
        self.assertEqual(expired_artifacts.json().get("code"), "session_expired")
        self.assertEqual(expired_artifacts.cookies["learn_session"]["max-age"], 0)

    def test_returning_login_restores_last_active_profile_and_persisted_settings(self):
        self._issue_known_otp(phone="0559876543", code="102030")
        verify1 = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0559876543", "code": "102030"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(verify1.status_code, 200)

        onboard = self.client.post(
            "/api/learn/auth/onboarding/",
            {
                "kind": "learner",
                "display_name": "Esi",
                "grade_level": "Basic 6",
                "subjects": ["Mathematics", "Science"],
                "school_name": "Accra Basic School",
                "preferred_dialect": "Asante Twi",
                "preferences": {"theme": "dark", "sound_muted": True},
                "consent": True,
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(onboard.status_code, 200)
        p1_id = onboard.json()["profile"]["id"]
        self.assertEqual(onboard.json()["profile"]["school_name"], "Accra Basic School")
        self.assertEqual(onboard.json()["profile"]["preferred_dialect"], "Asante Twi")
        self.assertEqual(onboard.json()["profile"]["preferences"], {"theme": "dark", "sound_muted": True})

        # Set recovery email and verify masking in account_json
        email_resp = self.client.post(
            "/api/learn/auth/security/recovery-email/",
            {"email": "freduah@genesisengine.org"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(email_resp.status_code, 200)
        self.assertEqual(email_resp.json()["recovery_email_masked"], "f***@genesisengine.org")

        # Create second profile (teacher) and switch to it
        create_p2 = self.client.post(
            "/api/learn/auth/profiles/create/",
            {
                "kind": "teacher",
                "display_name": "Madam Esi",
                "grade_level": "JHS 2",
                "subjects": ["Computing", "English"],
                "school_name": "Kumasi Model JHS",
                "preferred_dialect": "Fante",
                "preferences": {"workspace_mode": "teacher", "lesson_term": "Term 2"},
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(create_p2.status_code, 201)
        p2_id = create_p2.json()["created_profile_id"]

        switch_resp = self.client.post(
            "/api/learn/auth/profiles/switch/",
            {"profile_id": p2_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(switch_resp.status_code, 200)
        self.assertEqual(switch_resp.json()["profile"]["id"], p2_id)

        # Logout and log back in without kind -> restores last_active_profile (p2) with all persisted settings
        self.assertEqual(self.client.post("/api/learn/auth/logout/", HTTP_HOST="learn.localhost:8000").status_code, 200)
        OTPChallenge.objects.using("learn").filter(phone_e164="+233559876543").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0559876543", code="405060")
        returning1 = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0559876543", "code": "405060"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(returning1.status_code, 200)
        ret1_data = returning1.json()
        self.assertTrue(ret1_data["authenticated"])
        self.assertFalse(ret1_data["onboarding_required"])
        self.assertEqual(ret1_data["account"]["recovery_email_masked"], "f***@genesisengine.org")
        self.assertEqual(ret1_data["profile"]["id"], p2_id)
        self.assertEqual(ret1_data["profile"]["display_name"], "Madam Esi")
        self.assertEqual(ret1_data["profile"]["grade_level"], "JHS 2")
        self.assertEqual(ret1_data["profile"]["subjects"], ["Computing", "English"])
        self.assertEqual(ret1_data["profile"]["school_name"], "Kumasi Model JHS")
        self.assertEqual(ret1_data["profile"]["preferred_dialect"], "Fante")
        self.assertEqual(ret1_data["profile"]["preferences"], {"workspace_mode": "teacher", "lesson_term": "Term 2"})

        # Clear last_active_profile -> returning login falls back to is_default=True (p1)
        LearnAccount.objects.using("learn").filter(phone_e164="+233559876543").update(last_active_profile=None)
        self.assertEqual(self.client.post("/api/learn/auth/logout/", HTTP_HOST="learn.localhost:8000").status_code, 200)
        OTPChallenge.objects.using("learn").filter(phone_e164="+233559876543").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0559876543", code="708090")
        returning2 = self.client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0559876543", "code": "708090"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(returning2.status_code, 200)
        ret2_data = returning2.json()
        self.assertFalse(ret2_data["onboarding_required"])
        self.assertEqual(ret2_data["profile"]["id"], p1_id)
        self.assertEqual(ret2_data["profile"]["preferences"], {"theme": "dark", "sound_muted": True})

        account = LearnAccount.objects.using("learn").get(phone_e164="+233559876543")
        self.assertEqual(str(account.last_active_profile_id), p1_id)

    def test_profile_update_validation_default_switch_and_isolation(self):
        c1 = Client()
        c2 = Client()
        _, onboard1 = self._sign_in_with_profile(phone="0541112233", code="112211", kind="learner", display_name="Kojo", client=c1)
        p1_id = onboard1.json()["profile"]["id"]
        _, onboard2 = self._sign_in_with_profile(phone="0541112244", code="223322", kind="learner", display_name="Other", client=c2)
        other_profile_id = onboard2.json()["profile"]["id"]

        # Create second profile on c1
        created = c1.post(
            "/api/learn/auth/profiles/create/",
            {"kind": "teacher", "display_name": "Mr. Kojo"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(created.status_code, 201)
        p2_id = created.json()["created_profile_id"]

        # Update active profile (p1) with sanitization and preferences
        upd = c1.post(
            "/api/learn/auth/profiles/update/",
            {
                "display_name": "<b>Kojo Mensah</b>",
                "grade_level": "JHS 1",
                "subjects": ["Mathematics", "Science", "Mathematics"],
                "school_name": "Cape Coast Model Basic",
                "preferred_dialect": "Fante",
                "preferences": {"theme": "light", "lesson_term": "Term 1"},
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(upd.status_code, 200)
        upd_data = upd.json()
        self.assertEqual(upd_data["profile"]["display_name"], "Kojo Mensah")
        self.assertEqual(upd_data["profile"]["grade_level"], "JHS 1")
        self.assertEqual(upd_data["profile"]["subjects"], ["Mathematics", "Science"])
        self.assertEqual(upd_data["profile"]["school_name"], "Cape Coast Model Basic")
        self.assertEqual(upd_data["profile"]["preferred_dialect"], "Fante")
        self.assertEqual(upd_data["profile"]["preferences"], {"theme": "light", "lesson_term": "Term 1"})
        self.assertEqual(len(upd_data["profiles"]), 2)

        # Promote p2 to is_default=True -> atomically clears is_default on p1 & updates last_active_profile
        promote = c1.post(
            "/api/learn/auth/profiles/update/",
            {"profile_id": p2_id, "is_default": True, "school_name": "Tema SHS"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(promote.status_code, 200)
        profiles_by_id = {item["id"]: item for item in promote.json()["profiles"]}
        self.assertFalse(profiles_by_id[p1_id]["is_default"])
        self.assertTrue(profiles_by_id[p2_id]["is_default"])
        self.assertEqual(profiles_by_id[p2_id]["school_name"], "Tema SHS")
        account1 = LearnAccount.objects.using("learn").get(phone_e164="+233541112233")
        self.assertEqual(str(account1.last_active_profile_id), p2_id)

        # profile_list includes new fields
        listed = c1.get("/api/learn/auth/profiles/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(listed.status_code, 200)
        listed_by_id = {item["id"]: item for item in listed.json()["profiles"]}
        self.assertEqual(listed_by_id[p1_id]["preferred_dialect"], "Fante")
        self.assertEqual(listed_by_id[p1_id]["preferences"], {"theme": "light", "lesson_term": "Term 1"})

        # Validation failures
        self.assertEqual(
            c1.post(
                "/api/learn/auth/profiles/update/",
                {"display_name": "   "},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            400,
        )
        self.assertEqual(
            c1.post(
                "/api/learn/auth/profiles/update/",
                {"kind": "principal"},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            400,
        )
        self.assertEqual(
            c1.post(
                "/api/learn/auth/profiles/update/",
                {"subjects": [f"Sub{i}" for i in range(21)]},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            400,
        )

        # Cross-account isolation
        idor = c1.post(
            "/api/learn/auth/profiles/update/",
            {"profile_id": other_profile_id, "display_name": "Hacked"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(idor.status_code, 404)
        self.assertEqual(LearnProfile.objects.using("learn").get(pk=other_profile_id).display_name, "Other")

    def test_preferences_partial_merge_and_allowlist_validation(self):
        self._sign_in_with_profile(phone="0542223344", code="556677", kind="learner", display_name="Abena")

        # First partial update (flat keys)
        p1 = self.client.post(
            "/api/learn/auth/preferences/",
            {
                "theme": "dark",
                "sound_muted": False,
                "sound_volume": 0.75,
                "sound_categories": {"ui": True, "feedback": False},
                "question_projection": {"textSize": 1.5, "contrastMode": "high"},
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(
            p1.json()["profile"]["preferences"],
            {
                "theme": "dark",
                "sound_muted": False,
                "sound_volume": 0.75,
                "sound_categories": {"ui": True, "feedback": False},
                "question_projection": {"textSize": 1.5, "contrastMode": "high"},
            },
        )

        # Second partial update (nested preferences + convenience sync fields) merges without clobbering
        p2 = self.client.post(
            "/api/learn/auth/preferences/",
            {
                "preferences": {
                    "workspace_mode": "teacher",
                    "lesson_term": "Term 3",
                    "lesson_class_stream": "Gold",
                    "lesson_template": "ges",
                    "music_enabled": True,
                    "vibration_enabled": False,
                    "sound_categories": {"learning": True},
                    "voice_tutor_audio": {"aiVoice": "Kore", "rate": 1.0},
                    "question_projection": {"autoReadOnNext": False},
                },
                "grade_level": "Basic 5",
                "preferred_dialect": "Ga",
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(p2.status_code, 200)
        prof = p2.json()["profile"]
        self.assertEqual(prof["grade_level"], "Basic 5")
        self.assertEqual(prof["preferred_dialect"], "Ga")
        self.assertEqual(prof["preferences"]["theme"], "dark")
        self.assertEqual(prof["preferences"]["sound_volume"], 0.75)
        self.assertEqual(prof["preferences"]["workspace_mode"], "teacher")
        self.assertEqual(prof["preferences"]["lesson_term"], "Term 3")
        self.assertEqual(prof["preferences"]["lesson_class_stream"], "Gold")
        self.assertEqual(prof["preferences"]["lesson_template"], "ges")
        self.assertTrue(prof["preferences"]["music_enabled"])
        self.assertFalse(prof["preferences"]["vibration_enabled"])
        self.assertEqual(prof["preferences"]["sound_categories"], {"ui": True, "feedback": False, "learning": True})
        self.assertEqual(prof["preferences"]["voice_tutor_audio"], {"aiVoice": "Kore", "rate": 1.0})
        self.assertEqual(
            prof["preferences"]["question_projection"],
            {"textSize": 1.5, "contrastMode": "high", "autoReadOnNext": False},
        )

        # Allowlist & type validation rejections
        bad_payloads = [
            {"unknown_flag": True},
            {"preferences": {"__proto__": "bad"}},
            {"theme": "neon"},
            {"workspace_mode": "admin"},
            {"sound_volume": 1.5},
            {"sound_volume": True},
            {"sound_muted": "yes"},
            {"sound_categories": {"ui": "true"}},
            {"voice_tutor_audio": {"nested": {"a": 1}}},
        ]
        for bad in bad_payloads:
            resp = self.client.post(
                "/api/learn/auth/preferences/",
                bad,
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(resp.status_code, 400, f"Expected 400 for payload: {bad}")

        # >16KB preferences payload rejected cleanly
        huge_proj = {f"k{i}": "x" * 160 for i in range(30)}
        huge_voice = {f"v{i}": "y" * 160 for i in range(20)}
        # ~8KB so let's push past 16KB via direct helper test and view check
        oversized = {
            "preferences": {
                "question_projection": {f"k{i}": "x" * 160 for i in range(31)},
            }
        }
        self.assertEqual(
            self.client.post(
                "/api/learn/auth/preferences/",
                oversized,
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            ).status_code,
            400,
        )
        # Ensure normal preferences persisted intact after rejected payloads
        me_check = self.client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(me_check.json()["profile"]["preferences"]["theme"], "dark")

        # Setting an allowlisted key to null removes it cleanly
        clear_theme = self.client.post(
            "/api/learn/auth/preferences/",
            {"theme": None},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(clear_theme.status_code, 200)
        self.assertNotIn("theme", clear_theme.json()["profile"]["preferences"])

        # Enforces 16KB byte limit on preferences payload
        with patch("learn_auth.views.PREFERENCES_MAX_BYTES", 64):
            too_big = self.client.post(
                "/api/learn/auth/preferences/",
                {"lesson_template": "a" * 60},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(too_big.status_code, 400)

    def test_sessions_list_and_revoke_with_cross_account_isolation(self):
        c1 = Client()
        c2 = Client()
        other_client = Client()

        self._sign_in_with_profile(phone="0507778899", code="111222", display_name="DeviceOwner", client=c1)
        OTPChallenge.objects.using("learn").filter(phone_e164="+233507778899").update(
            resend_available_at=timezone.now() - timedelta(seconds=5)
        )
        self._issue_known_otp(phone="0507778899", code="333444", client=c2)
        c2_verify = c2.post(
            "/api/learn/auth/otp/verify/",
            {"phone": "0507778899", "code": "333444"},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
            HTTP_USER_AGENT="LearnTablet/2.0",
        )
        self.assertEqual(c2_verify.status_code, 200)
        c2_session_id = c2_verify.json()["session"]["id"]

        # Create an expired session and a revoked session on the same account; both must be excluded from list
        owner_account = LearnAccount.objects.using("learn").get(phone_e164="+233507778899")
        now = timezone.now()
        expired_s = LearnSession.objects.using("learn").create(
            account=owner_account,
            token_hash="expired-hash-for-list-test",
            expires_at=now - timedelta(hours=1),
            absolute_expires_at=now - timedelta(hours=1),
        )
        revoked_s = LearnSession.objects.using("learn").create(
            account=owner_account,
            token_hash="revoked-hash-for-list-test",
            expires_at=now + timedelta(days=5),
            absolute_expires_at=now + timedelta(days=5),
            revoked_at=now - timedelta(minutes=5),
        )

        # Separate account session for cross-account isolation test
        other_verify, _ = self._sign_in_with_profile(
            phone="0507779900", code="555666", display_name="Stranger", client=other_client
        )
        other_session_id = other_verify.json()["session"]["id"]

        list_resp = c1.get("/api/learn/auth/sessions/", HTTP_HOST="learn.localhost:8000")
        self.assertEqual(list_resp.status_code, 200)
        sessions_list = list_resp.json()["sessions"]
        self.assertEqual(len(sessions_list), 2)
        returned_ids = {item["id"] for item in sessions_list}
        self.assertNotIn(str(expired_s.id), returned_ids)
        self.assertNotIn(str(revoked_s.id), returned_ids)
        self.assertNotIn(other_session_id, returned_ids)
        current_entries = [item for item in sessions_list if item["is_current"]]
        other_entries = [item for item in sessions_list if not item["is_current"]]
        self.assertEqual(len(current_entries), 1)
        self.assertEqual(len(other_entries), 1)
        self.assertEqual(other_entries[0]["id"], c2_session_id)
        self.assertEqual(other_entries[0]["user_agent"], "LearnTablet/2.0")
        for item in sessions_list:
            for required_key in ("id", "user_agent", "ip_prefix", "created_at", "last_seen_at", "expires_at", "is_current"):
                self.assertIn(required_key, item)

        c1_session_id = current_entries[0]["id"]

        # Cross-account isolation: c1 cannot revoke stranger's session
        cross_revoke = c1.post(
            "/api/learn/auth/sessions/revoke/",
            {"session_id": other_session_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(cross_revoke.status_code, 404)
        self.assertEqual(other_client.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 200)

        # c1 revokes c2's session -> c2 invalidated, c1 stays active
        revoke_other = c1.post(
            "/api/learn/auth/sessions/revoke/",
            {"session_id": c2_session_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(revoke_other.status_code, 200)
        self.assertTrue(revoke_other.json()["revoked"])
        self.assertFalse(revoke_other.json()["revoked_current"])
        self.assertTrue(revoke_other.json()["authenticated"])
        self.assertEqual(c2.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)
        self.assertEqual(c1.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 200)

        # c1 revokes its own current session -> cookie deleted and subsequent me/ returns 401
        revoke_self = c1.post(
            "/api/learn/auth/sessions/revoke/",
            {"session_id": c1_session_id},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(revoke_self.status_code, 200)
        self.assertTrue(revoke_self.json()["revoked"])
        self.assertTrue(revoke_self.json()["revoked_current"])
        self.assertFalse(revoke_self.json()["authenticated"])
        self.assertEqual(revoke_self.cookies["learn_session"]["max-age"], 0)
        self.assertEqual(c1.get("/api/learn/auth/me/", HTTP_HOST="learn.localhost:8000").status_code, 401)


@override_settings(
    DEBUG=True,
    ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1", "learn.localhost"],
    LEARN_HOSTS=["learn.localhost"],
    LEARN_AUTH_PEPPER="test-learn-pepper",
    LEARN_SESSION_COOKIE="learn_session",
    LEARN_APP_URL="https://study.genesisengine.org",
    LEARN_WELCOME_SMS_ENABLED=True,
    LEARN_WELCOME_SMS_TEACHER_ONLY=True,
    LEARN_WELCOME_SMS_ASYNC=False,
    MOCK_SMS=False,
    LEARN_VYNFY_API_KEY="test-key",
    LEARN_VYNFY_SENDER_ID="GenesisOs",
)
class TeacherWelcomeAndOrientationTests(TestCase):
    databases = {"default", "learn"}

    def _authenticate(self, client, phone="0241112233"):
        client.get("/api/learn/auth/csrf/", HTTP_HOST="learn.localhost:8000")
        with patch("accounts.otp_dispatchers.VynfySMSDispatcher.send_message", return_value="otp-task"):
            res = client.post(
                "/api/learn/auth/otp/request/",
                {"phone": phone},
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )
            self.assertEqual(res.status_code, 200)
        challenge = OTPChallenge.objects.using("learn").latest("created_at")
        with patch("learn_auth.views.secrets.randbelow"):
            pass
        # Set a known challenge code hash for verification
        from .views import challenge_hash

        code = "123456"
        challenge.code_hash = challenge_hash(str(challenge.id), code)
        challenge.save(update_fields=["code_hash"])
        verify_res = client.post(
            "/api/learn/auth/otp/verify/",
            {"phone": phone, "code": code},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(verify_res.status_code, 200)
        return verify_res

    def test_welcome_sms_option_d_format_and_length(self):
        from .welcome_sms import build_welcome_sms_message

        msg = build_welcome_sms_message("Kofi Mensah", "https://study.genesisengine.org")
        self.assertIn("Akwaaba Kofi!", msg)
        self.assertIn("Thank you for joining GenesisOs AI Coach.", msg)
        self.assertIn("https://study.genesisengine.org", msg)
        self.assertIn("Teach with ease!", msg)
        self.assertLessEqual(len(msg), 160)

        long_name_msg = build_welcome_sms_message(
            "Bartholomewbearingson", "https://study.genesisengine.org"
        )
        self.assertLessEqual(len(long_name_msg), 160)

    def test_resolve_app_url_dynamic_hosts(self):
        from django.test import RequestFactory
        from .welcome_sms import resolve_app_url

        rf = RequestFactory()

        # Production HTTPS host via X-Forwarded-Proto
        with override_settings(
            ALLOWED_HOSTS=["learn.genesisengine.org", "study.genesisengine.org", "api.genesisengine.org"],
            LEARN_HOSTS=["learn.localhost", "study.genesisengine.org", "learn.genesisengine.org"],
        ):
            req_prod = rf.post(
                "/api/learn/auth/onboarding/",
                HTTP_HOST="learn.genesisengine.org",
                HTTP_X_FORWARDED_PROTO="https",
            )
            self.assertEqual(resolve_app_url(req_prod), "https://learn.genesisengine.org")

            # Staging Origin header matching LEARN_HOSTS
            req_staging = rf.post(
                "/api/learn/auth/onboarding/",
                HTTP_HOST="api.genesisengine.org",
                HTTP_ORIGIN="https://study.genesisengine.org",
            )
            self.assertEqual(resolve_app_url(req_staging), "https://study.genesisengine.org")

            # Fallback with no request & no LEARN_APP_URL skips learn.localhost
            with override_settings(LEARN_APP_URL=""):
                self.assertEqual(resolve_app_url(None), "https://study.genesisengine.org")

    def test_welcome_sms_sent_once_for_teacher_onboarding(self):
        from accounts.otp_dispatchers import VynfySMSDispatcher

        c = Client()
        self._authenticate(c, "0241112244")

        with patch.object(VynfySMSDispatcher, "send_message", return_value="welcome-1") as mock_send:
            with self.captureOnCommitCallbacks(execute=True, using="learn"):
                res = c.post(
                    "/api/learn/auth/onboarding/",
                    {
                        "kind": "teacher",
                        "display_name": "Ama Serwaa",
                        "grade_level": "Basic 5",
                        "subjects": ["Science"],
                        "consent": True,
                    },
                    content_type="application/json",
                    HTTP_HOST="learn.localhost:8000",
                )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(mock_send.call_count, 1)
            sent_phone, sent_msg = mock_send.call_args.args[:2]
            self.assertEqual(sent_phone, "+233241112244")
            self.assertIn("Akwaaba Ama!", sent_msg)
            self.assertIn("http://learn.localhost:8000", sent_msg)

        account = LearnAccount.objects.using("learn").get(phone_e164="+233241112244")
        self.assertIsNotNone(account.welcome_sms_sent_at)

        # Updating onboarding/profile again must NOT resend welcome SMS
        with patch.object(VynfySMSDispatcher, "send_message", return_value="welcome-2") as mock_send:
            with self.captureOnCommitCallbacks(execute=True, using="learn"):
                res2 = c.post(
                    "/api/learn/auth/onboarding/",
                    {
                        "kind": "teacher",
                        "display_name": "Ama Serwaa Updated",
                        "grade_level": "Basic 5",
                        "subjects": ["Science"],
                        "consent": True,
                    },
                    content_type="application/json",
                    HTTP_HOST="learn.localhost:8000",
                )
            self.assertEqual(res2.status_code, 200)
            mock_send.assert_not_called()

    def test_welcome_sms_skipped_for_learner_when_teacher_only(self):
        from accounts.otp_dispatchers import VynfySMSDispatcher

        c = Client()
        self._authenticate(c, "0241112255")

        with patch.object(VynfySMSDispatcher, "send_message", return_value="welcome-1") as mock_send:
            with self.captureOnCommitCallbacks(execute=True, using="learn"):
                res = c.post(
                    "/api/learn/auth/onboarding/",
                    {
                        "kind": "learner",
                        "display_name": "Yaw Mensah",
                        "grade_level": "Basic 5",
                        "subjects": ["Science"],
                        "consent": True,
                    },
                    content_type="application/json",
                    HTTP_HOST="learn.localhost:8000",
                )
            self.assertEqual(res.status_code, 200)
            mock_send.assert_not_called()

    def test_teacher_orientation_preferences_validation(self):
        c = Client()
        self._authenticate(c, "0241112266")
        with patch("accounts.otp_dispatchers.VynfySMSDispatcher.send_message", return_value="w-1"):
            c.post(
                "/api/learn/auth/onboarding/",
                {
                    "kind": "teacher",
                    "display_name": "Esi Owusu",
                    "consent": True,
                },
                content_type="application/json",
                HTTP_HOST="learn.localhost:8000",
            )

        ok = c.post(
            "/api/learn/auth/preferences/",
            {
                "teacher_orientation": {
                    "pack_id": "science_b5_respiratory",
                    "status": "in_progress",
                    "steps": {
                        "lesson_plan": {
                            "done": True,
                            "done_at": "2026-12-30T11:00:00Z",
                            "artifact_ref": "orient-plan-1",
                        }
                    },
                }
            },
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(ok.status_code, 200)
        prefs = ok.json()["profile"]["preferences"]["teacher_orientation"]
        self.assertEqual(prefs["status"], "in_progress")
        self.assertTrue(prefs["steps"]["lesson_plan"]["done"])

        bad_key = c.post(
            "/api/learn/auth/preferences/",
            {"teacher_orientation": {"unexpected": True}},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(bad_key.status_code, 400)

        bad_step = c.post(
            "/api/learn/auth/preferences/",
            {"teacher_orientation": {"steps": {"unknown_step": {"done": True}}}},
            content_type="application/json",
            HTTP_HOST="learn.localhost:8000",
        )
        self.assertEqual(bad_step.status_code, 400)
