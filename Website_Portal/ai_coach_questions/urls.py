"""
URL routing for ai_coach_questions app.

Routes:
- /api/v1/ai-coach/question-generator/configs/ - Question generator configs
- /api/v1/ai-coach/question-generator/questions/ - Generated questions
- /api/v1/ai-coach/question-generator/indicators/ - Curriculum indicators
- /api/v1/ai-coach/question-generator/bulk-actions/ - Bulk operations
"""

from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (
    QuestionGeneratorConfigViewSet,
    GeneratedQuestionViewSet,
    QuestionBulkActionViewSet,
    CurriculumIndicatorViewSet,
    PublicCurriculumIndicatorViewSet,
    PublicQuestionGenerationView,
)

app_name = 'ai_coach_questions'

# Create router and register viewsets
router = DefaultRouter()
router.register(
    r'configs',
    QuestionGeneratorConfigViewSet,
    basename='config'
)
router.register(
    r'questions',
    GeneratedQuestionViewSet,
    basename='question'
)
router.register(
    r'indicators',
    CurriculumIndicatorViewSet,
    basename='indicator'
)
router.register(
    r'public/indicators',
    PublicCurriculumIndicatorViewSet,
    basename='public-indicator'
)
router.register(
    r'bulk-actions',
    QuestionBulkActionViewSet,
    basename='bulk-action'
)

urlpatterns = [
    path('public/generate/', PublicQuestionGenerationView.as_view(), name='public-generate'),
    path('', include(router.urls)),
]
