"""Compatibility imports for the portal API views.

The implementation is split across focused modules, but this module keeps the
original import path stable for URL configuration and external imports.
"""

from .common import *
from .health_views import *
from .auth_views import *
from .dashboard_views import *
from .student_views import *
from .teacher_views import *
from .admin_views import *
from .import_export_views import *
from .disabled_views import *
 