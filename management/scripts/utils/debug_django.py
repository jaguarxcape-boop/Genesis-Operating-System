print("Script starting...")
import os
import sys
print("Imports done.")
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import django
print("Setting up django...")
django.setup()
print("Django setup done.")
from students.models import StudentProfile
print("StudentProfile imported.")
print("Test finished.")
