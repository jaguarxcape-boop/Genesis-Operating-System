"""Compatibility imports for academics API viewsets.

The implementation is split across focused modules, but this module keeps the
original import path stable for routers and external imports.
"""

from .view_common import *
from .core_viewsets import *
from .report_viewsets import *
from .lifecycle_viewsets import *
from .onboarding_viewsets import *
