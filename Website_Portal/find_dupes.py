import os
import sys

# Add the project path to sys.path
sys.path.append(os.getcwd())
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')

import django
django.setup()

from portal.models import AcademicTerm
from django.db.models import Count

def find_duplicates():
    print("--- Checking for duplicate Starts On dates ---")
    start_dupes = AcademicTerm.objects.values('starts_on').annotate(count=Count('id')).filter(count__gt=1)
    for dupe in start_dupes:
        date = dupe['starts_on']
        terms = AcademicTerm.objects.filter(starts_on=date)
        print(f"Date: {date} (Found {dupe['count']} times)")
        for t in terms:
            print(f"  - [{t.id}] {t} (Year: {t.year})")

    print("\n--- Checking for duplicate Ends On dates ---")
    end_dupes = AcademicTerm.objects.values('ends_on').annotate(count=Count('id')).filter(count__gt=1)
    for dupe in end_dupes:
        date = dupe['ends_on']
        terms = AcademicTerm.objects.filter(ends_on=date)
        print(f"Date: {date} (Found {dupe['count']} times)")
        for t in terms:
            print(f"  - [{t.id}] {t} (Year: {t.year})")

if __name__ == "__main__":
    find_duplicates()
