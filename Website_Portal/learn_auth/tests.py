from datetime import timedelta
from unittest.mock import patch

from django.test import Client, TestCase, override_settings
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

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

    def test_account_delete_revokes_shares_and_scrubs_profile(self):
        self._sign_in_with_profile(phone="0549991111", code="135791", kind="teacher", display_name="TeacherDel")
        account = LearnAccount.objects.using("learn").get(phone_e164="+233549991111")
        original_hash = phone_hash("+233549991111")
        profile = account.profiles.using("learn").get()
        profile.grade_level = "JHS 2"
        profile.subjects = ["Mathematics"]
        profile.save(using="learn", update_fields=["grade_level", "subjects"])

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
        self.assertEqual(profile.grade_level, "")
        self.assertEqual(profile.subjects, [])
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
