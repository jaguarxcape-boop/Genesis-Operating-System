import os
import sys
import django

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User

def seed_superuser():
    """
    Idempotent script to create a platform superuser using environment variables.
    """
    username = os.environ.get('SUPERUSER_USERNAME')
    password = os.environ.get('SUPERUSER_PASSWORD')
    email = os.environ.get('SUPERUSER_EMAIL', 'admin@genesisos.com')

    if not username or not password:
        print(">>> Skipping superuser seeding: SUPERUSER_USERNAME or SUPERUSER_PASSWORD not set in environment.")
        return

    # Check if any superuser already exists
    if not User.objects.filter(is_superuser=True).exists():
        print(f">>> Initializing Genesis OS Platform Admin: {username}...")
        try:
            User.objects.create_superuser(
                username=username,
                email=email,
                password=password,
                first_name="Platform",
                last_name="Admin"
            )
            print(">>> Superuser created successfully. Access at /genesis-admin/")
        except Exception as e:
            print(f">>> Failed to create superuser: {e}")
    else:
        print(">>> Superuser already exists. Skipping seeding.")

if __name__ == "__main__":
    seed_superuser()
