from django.contrib import admin
from django.apps import apps

# portal/admin.py
# --------------------------------------------------------------------------------
# Note: Admin registrations have been moved to their respective domain apps 
# (accounts, academics, students, staff, etc.) following the project's 
# modularization. This file exists as a fallback to auto-register all remaining models.
# --------------------------------------------------------------------------------

models = apps.get_models()
for model in models:
    # Ignore internal Django/third-party models
    if not model._meta.app_label.startswith('django.') and model._meta.app_label not in ['rest_framework', 'corsheaders', 'simplejwt', 'auth']:
        try:
            admin.site.register(model)
        except admin.sites.AlreadyRegistered:
            pass
