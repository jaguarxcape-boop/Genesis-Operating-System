from accounts.models import User
from portal.api.api_views import DashboardView
from django.db.models import Sum

user = User.unfiltered_objects.filter(role='ADMIN').first()
if not user:
    user = User.unfiltered_objects.first()

if user:
    print(f"Found user: {user.email} (Role: {user.role}, School: {user.school})")
    view = DashboardView()
    try:
        response = view._get_admin_dashboard(user)
        print(f"Status code: {response.status_code}")
        print(f"Data: {response.data}")
    except Exception as e:
        import traceback
        traceback.print_exc()
else:
    print("No user found at all")
