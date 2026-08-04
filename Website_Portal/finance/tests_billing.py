from decimal import Decimal
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType

from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from portal.models import SchoolForm
from students.models import StudentProfile
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge
from finance.billing_engine import ChargeGenerationService

User = get_user_model()

class BillingFoundationTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="Billing School", subdomain="billing", abbreviation="BIL")
        
        # Academic Setup
        self.year = AcademicYear.objects.create(school=self.school, year="2026/2027", is_active=True, starts_at="2026-09-01", ended_at="2027-07-31")
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term='FIRST_TERM', is_active=True, starts_on="2026-09-01")
        self.form = SchoolForm.objects.create(school=self.school, name="Primary 4")
        
        # User Setup
        self.admin = User.objects.create_user(username="b_admin", email="admin@billing.com", password="pass", role="ADMIN", school=self.school)
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)
        
        # Add permissions
        ct = ContentType.objects.get_for_model(StudentCharge)
        for codename in [
            "manage_fee_categories", "view_fee_categories",
            "manage_fee_structures", "view_fee_structures",
            "generate_student_charges", "view_student_charges"
        ]:
            perm, _ = Permission.objects.get_or_create(codename=codename, content_type=ct)
            self.admin.user_permissions.add(perm)

        # Base Fee Setup
        self.category_tuition = FeeCategory.objects.create(school=self.school, name="Tuition")
        self.category_pta = FeeCategory.objects.create(school=self.school, name="PTA")

    def test_fee_structure_and_items_creation(self):
        """Test API creation of FeeStructure with nested items"""
        url = reverse("finance:feestructure-list")
        data = {
            "academic_year": self.year.id,
            "term": self.term.id,
            "school_form": self.form.id,
            "items": [
                {"fee_category": self.category_tuition.id, "amount": "500.00"},
                {"fee_category": self.category_pta.id, "amount": "50.00"}
            ]
        }
        response = self.client.post(url, data, format='json', HTTP_HOST=f"{self.school.subdomain}.localhost")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(FeeStructure.unfiltered_objects.filter(school=self.school).count(), 1)
        self.assertEqual(FeeItem.unfiltered_objects.filter(school=self.school).count(), 2)

    def test_charge_generation_engine(self):
        """Test memory efficient charge generation creates exactly 1 charge per student per item"""
        structure = FeeStructure.objects.create(school=self.school, academic_year=self.year, term=self.term, school_form=self.form)
        FeeItem.objects.create(school=self.school, fee_structure=structure, fee_category=self.category_tuition, amount=Decimal('500.00'))
        
        # Create 5 students
        for i in range(5):
            u = User.objects.create_user(username=f"stu{i}", role="STUDENT", school=self.school)
            sp = getattr(u, 'student_profile', None)
            if not sp:
                sp = StudentProfile.unfiltered_objects.filter(user=u).first()
            sp.form = self.form
            sp.is_active = True
            sp.save()
            
        # Ensure profiles created
        self.assertEqual(StudentProfile.unfiltered_objects.filter(form=self.form, is_active=True).count(), 5)
        
        print("FeeItem count before preview:", FeeItem.unfiltered_objects.filter(fee_structure=structure).count())
        
        # Preview
        preview = ChargeGenerationService.preview_charges(structure.id, self.school)
        print("PREVIEW:", preview)
        self.assertEqual(preview["student_count"], 5)
        self.assertEqual(preview["total_charge_amount"], Decimal('2500.00'))

        # Generate (first time)
        count, error = ChargeGenerationService.generate_charges_for_structure(structure.id, self.admin, self.school)
        self.assertEqual(count, 5)
        
        # Generate (second time - should not create duplicates)
        count, error = ChargeGenerationService.generate_charges_for_structure(structure.id, self.admin, self.school)
        self.assertEqual(count, 0)
        self.assertEqual(StudentCharge.unfiltered_objects.filter(school=self.school).count(), 5)

    def test_tenant_isolation(self):
        """Test that charge generation only processes students from the correct tenant"""
        school2 = School.objects.create(name="School 2", subdomain="s2")
        year2 = AcademicYear.objects.create(school=school2, year="2026/2027", is_active=True, starts_at="2026-09-01", ended_at="2027-07-31")
        term2 = AcademicTerm.objects.create(school=school2, year=year2, term='FIRST_TERM', is_active=True, starts_on="2026-09-01")
        form2 = SchoolForm.objects.create(school=school2, name="Primary 4")
        
        structure = FeeStructure.objects.create(school=school2, academic_year=year2, term=term2, school_form=form2)
        FeeItem.objects.create(school=school2, fee_structure=structure, fee_category=FeeCategory.objects.create(school=school2, name="T"), amount=Decimal('100.00'))
        
        # Create student in school 1 (should NOT be charged)
        u1 = User.objects.create_user(username="stu_1", role="STUDENT", school=self.school)
        sp1 = getattr(u1, 'student_profile', None)
        if not sp1:
            sp1 = StudentProfile.unfiltered_objects.filter(user=u1).first()
        sp1.form = self.form
        sp1.is_active = True
        sp1.save()
        
        # Generate for school 2
        count, error = ChargeGenerationService.generate_charges_for_structure(structure.id, self.admin, school2)
        self.assertEqual(count, 0) # No students in school 2 yet
