# ai_coach_questions/tasks.py (Deprecated - Celery removed)
"""
Note: This module previously contained Celery async tasks.
Celery has been removed from the project.

Question generation is now handled synchronously in views.py via the
QuestionGeneratorConfigViewSet.generate_questions() action.

Future enhancement: When async processing is needed again, this file
can be restored and integrated with Celery or another async queue system.
"""

import logging
from django.utils import timezone
from decimal import Decimal

logger = logging.getLogger(__name__)

