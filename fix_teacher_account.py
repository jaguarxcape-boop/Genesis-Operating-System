import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'portal.settings')
django.setup()

from accounts.models import User

# Find the misspelled account
u = User.unfiltered_objects.filter(username='fred.aykpa').first()

if not u:
    # Maybe it was already corrected partially
    u = User.unfiltered_objects.filter(username='fred.ayikpa').first()

if u:
    print(f"Found user: {u.username} | Handle: {u.username_handle}")
    # Correct the username
    u.username = 'fred.ayikpa'
    u.is_active = True
    u.is_approved = True
    u.save()
    # Set the password
    u.set_password('Ayikpa@2026')
    u.save(update_fields=['password'])
    # Verify
    u.refresh_from_db()
    print(f"Updated username: {u.username}")
    print(f"New handle: {u.username_handle}")
    print(f"Active: {u.is_active}")
    print(f"Approved: {u.is_approved}")
    ok = u.check_password('Ayikpa@2026')
    print(f"Password 'Ayikpa@2026' correct: {ok}")
else:
    print("ERROR: User not found at all.")
    print("All usernames:", list(User.unfiltered_objects.values_list('username', flat=True)))
