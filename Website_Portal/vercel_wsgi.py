import os
import sys

# Add the Website_Portal directory to the Python path
sys.path.append(os.path.dirname(__file__))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")

from django.core.wsgi import get_wsgi_application

# Vercel Serverless expects an object named 'app'
app = get_wsgi_application()
