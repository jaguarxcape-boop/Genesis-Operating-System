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
    PublicMathDiagramGenerationView,
    PublicScienceDiagramGenerationView,
    PublicQuestionSourceExtractionView,
    LearnerTopicGenerationView,
    LearnerLessonGenerationView,
    LearnerObjectivesGenerationView,
    PublicQuestionTutorView,
    PublicAnswerChallengeView,
    PublicAnswerChallengeResponseView,
    PublicQuestionTranscriptionView,
    PublicQuestionSpeechView,
    VoiceTutorStreamingDiagnosticView,
    PublicQuestionEventView,
    PublicQuestionTimingView,
    PublicQuestionFeedbackView,
    PublicQuestionRecentView,
)
from .stream_views import PublicQuestionStreamView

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
    path('public/generate/stream/', PublicQuestionStreamView.as_view(), name='public-generate-stream'),
    path(
        'public/math-diagrams/generate/',
        PublicMathDiagramGenerationView.as_view(),
        name='public-math-diagrams-generate',
    ),
    path(
        'public/science-diagrams/generate/',
        PublicScienceDiagramGenerationView.as_view(),
        name='public-science-diagrams-generate',
    ),
    path('public/source-material/extract/', PublicQuestionSourceExtractionView.as_view(), name='public-source-material-extract'),
    path('public/learner-topic/', LearnerTopicGenerationView.as_view(), name='learner-topic'),
    path('public/learner-lesson/', LearnerLessonGenerationView.as_view(), name='learner-lesson'),
    path('public/learner-objectives/', LearnerObjectivesGenerationView.as_view(), name='learner-objectives'),
    path('public/tutor/', PublicQuestionTutorView.as_view(), name='public-tutor'),
    path('public/challenge/', PublicAnswerChallengeView.as_view(), name='public-challenge'),
    path(
        'public/challenge/<int:challenge_id>/response/',
        PublicAnswerChallengeResponseView.as_view(),
        name='public-challenge-response',
    ),
    path('public/tutor/transcribe/', PublicQuestionTranscriptionView.as_view(), name='public-tutor-transcribe'),
    path('public/tutor/speech/', PublicQuestionSpeechView.as_view(), name='public-tutor-speech'),
    path(
        'public/tutor/speech-stream-test/',
        VoiceTutorStreamingDiagnosticView.as_view(),
        name='public-tutor-speech-stream-test',
    ),
    path('public/events/', PublicQuestionEventView.as_view(), name='public-events'),
    path('public/timings/', PublicQuestionTimingView.as_view(), name='public-timings'),
    path('public/feedback/', PublicQuestionFeedbackView.as_view(), name='public-feedback'),
    path('public/recent/', PublicQuestionRecentView.as_view(), name='public-recent'),
    path('', include(router.urls)),
]
