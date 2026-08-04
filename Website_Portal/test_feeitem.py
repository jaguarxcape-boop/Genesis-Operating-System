import os
import django
import sys

# Setup django
sys.path.append(r"C:\Users\user\Documents\GitHub\Genesis-Operating-System-master\Website_Portal")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "portal.settings")
django.setup()

from decimal import Decimal
from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from portal.models import SchoolForm
from finance.billing_models import FeeCategory, FeeStructure, FeeItem
from django.contrib.auth import get_user_model

# Clear db just in case
School.objects.all().delete()
school = School.objects.create(name="Billing School", subdomain="billing", abbreviation="BIL")
year = AcademicYear.objects.create(school=school, year="2026/2027", is_active=True, starts_at="2026-09-01", ended_at="2027-07-31")
term = AcademicTerm.objects.create(school=school, year=year, term='FIRST_TERM', is_active=True, starts_on="2026-09-01")
form = SchoolForm.objects.create(school=school, name="Primary 4")

cat = FeeCategory.objects.create(school=school, name="Tuition")

structure = FeeStructure.objects.create(school=school, academic_year=year, term=term, school_form=form)
item = FeeItem.objects.create(school=school, fee_structure=structure, fee_category=cat, amount=Decimal('500.00'))

items = FeeItem.unfiltered_objects.filter(fee_structure=structure)
print(f"Items found: {items.count()}")
for i in items:
    print(i.amount)
