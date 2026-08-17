from django.test import TestCase, RequestFactory
from django.contrib.auth import get_user_model
from accounts.models import School
from academics.models import AcademicYear
from portal.middleware import TenantMiddleware
from portal.tenant_context import set_current_school_id, get_current_school_id
from django.core.exceptions import ValidationError

User = get_user_model()

class TenantIsolationTests(TestCase):
    def setUp(self):
        # Create two different schools
        self.school_a = School.objects.create(name="School A", subdomain="school-a")
        self.school_b = School.objects.create(name="School B", subdomain="school-b")

        # Academic years might be auto-created by signals, fetch or create them
        self.year_a, _ = AcademicYear.objects.get_or_create(
            school=self.school_a,
            year="2026/2027",
            defaults={
                "starts_at": "2026-09-01",
                "ended_at": "2027-07-01",
                "year_status": "ACTIVE"
            }
        )
        
        self.year_b, _ = AcademicYear.objects.get_or_create(
            school=self.school_b,
            year="2026/2027",
            defaults={
                "starts_at": "2026-09-01",
                "ended_at": "2027-07-01",
                "year_status": "ACTIVE"
            }
        )

    def test_manager_isolation(self):
        # Context for School A
        set_current_school_id(self.school_a.id)
        years_a = AcademicYear.objects.all()
        self.assertEqual(years_a.count(), 1)
        self.assertEqual(years_a.first().school, self.school_a)

        # Context for School B
        set_current_school_id(self.school_b.id)
        years_b = AcademicYear.objects.all()
        self.assertEqual(years_b.count(), 1)
        self.assertEqual(years_b.first().school, self.school_b)

    def test_fail_closed_without_context(self):
        set_current_school_id(None)
        # Should return nothing when no context is set
        years = AcademicYear.objects.all()
        self.assertEqual(years.count(), 0)

    def test_unfiltered_manager(self):
        set_current_school_id(None)
        # Unfiltered manager should bypass tenant isolation
        years = AcademicYear.unfiltered_objects.all()
        self.assertIn(self.year_a, years)
        self.assertIn(self.year_b, years)

    def test_middleware_injection(self):
        factory = RequestFactory()
        request = factory.get('/', HTTP_HOST=f"{self.school_a.subdomain}.genesisengine.org")
        
        from django.contrib.auth.models import AnonymousUser
        request.user = AnonymousUser()
        
        # Test the middleware
        def get_response(req):
            from portal.tenant_context import get_current_school_id
            req.test_school_id = get_current_school_id()
            return None
            
        middleware = TenantMiddleware(get_response)
        middleware(request)
        
        self.assertEqual(request.test_school_id, self.school_a.id)
