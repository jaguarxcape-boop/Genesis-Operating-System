from django.urls import path
from .views import (
    B5ScienceCurriculumTreeView,
    CurriculumBootstrapView,
    CurriculumCatalogView,
    CurriculumTreeView,
    CurriculumSearchIndexView,
    AILessonPlanView,
    PublicAILessonPlanView,
    PublicPlanFeedbackView,
    StreamLearnerNotesView,
    PublicStreamLearnerNotesView,
    StreamLessonPlanView,
    PublicStreamLessonPlanView,
    StudyNotesChatStreamView,
    PublicStudyNotesChatStreamView,
    StudyNotesChatStateSyncView,
    GeneratedLessonPlanDetailView,
    GeneratedLessonPlanListView,
    CurriculumIndicatorDetailView,
    AILessonCopilotView,
    LessonSupportNotesView,
    PublicLessonSupportNotesView,
    LessonSourceMaterialExtractionView,
    PublicLessonSourceMaterialExtractionView,
    LessonPlanDraftCollectionView,
    LessonPlanDraftDetailView,
)

app_name = 'lessons'

urlpatterns = [
    path('bootstrap/', CurriculumBootstrapView.as_view(), name='curriculum_bootstrap'),
    # Every seeded (subject, level) pair: drives the frontend dropdowns.
    path('catalog/', CurriculumCatalogView.as_view(), name='curriculum_catalog'),

    # Generic cascading selector tree: /api/lessons/tree/?subject=Mathematics&level=Basic 5
    # (defaults to Science / Basic 5 when no params are given).
    path('tree/', CurriculumTreeView.as_view(), name='curriculum_tree'),

    # Compact full-curriculum search index for high-speed client-side searching
    path('search-index/', CurriculumSearchIndexView.as_view(), name='curriculum_search_index'),

    # Backwards-compatible alias for older clients (Science / Basic 5).
    path('b5-science/tree/', B5ScienceCurriculumTreeView.as_view(), name='b5_science_tree'),

    # Public Unauthenticated AI Lesson Plan Generator (rate-limited, localStorage persisted)
    path('public/generate-plan/', PublicAILessonPlanView.as_view(), name='public_generate_plan'),
    path('public/stream-notes/', PublicStreamLearnerNotesView.as_view(), name='public_stream_learner_notes'),
    path('public/stream-plan/', PublicStreamLessonPlanView.as_view(), name='public_stream_lesson_plan'),
    path('public/study-notes-chat/', PublicStudyNotesChatStreamView.as_view(), name='public_study_notes_chat'),
    path(
        'public/source-material/extract/',
        PublicLessonSourceMaterialExtractionView.as_view(),
        name='public_extract_source_material',
    ),
    path('public/feedback/', PublicPlanFeedbackView.as_view(), name='public_plan_feedback'),

    # AI Lesson Plan Generator & Persistence (Authenticated staff)
    path('ai-plan/', AILessonPlanView.as_view(), name='ai_lesson_plan'),
    path('generate-plan/', AILessonPlanView.as_view(), name='generate_plan'),
    path('generate-ai-plan/', AILessonPlanView.as_view(), name='generate_ai_lesson_plan'),
    path('stream-notes/', StreamLearnerNotesView.as_view(), name='stream_learner_notes'),
    path('stream-plan/', StreamLessonPlanView.as_view(), name='stream_lesson_plan'),
    path('study-notes-chat/', StudyNotesChatStreamView.as_view(), name='study_notes_chat'),
    path(
        'source-material/extract/',
        LessonSourceMaterialExtractionView.as_view(),
        name='extract_source_material',
    ),
    path('drafts/', LessonPlanDraftCollectionView.as_view(), name='lesson_plan_drafts'),
    path(
        'drafts/<uuid:draft_id>/',
        LessonPlanDraftDetailView.as_view(),
        name='lesson_plan_draft_detail',
    ),

    # Saved Lesson Plans
    path('plans/<int:pk>/study-chat-state/', StudyNotesChatStateSyncView.as_view(), name='study_notes_chat_state'),
    path('plans/<int:pk>/', GeneratedLessonPlanDetailView.as_view(), name='plan_detail'),
    path('plans/', GeneratedLessonPlanListView.as_view(), name='plan_list'),

    # Direct Indicator Inspection
    path('indicators/<str:code>/', CurriculumIndicatorDetailView.as_view(), name='indicator_detail'),

    # AI Pedagogical Copilot Assistant
    path('copilot/', AILessonCopilotView.as_view(), name='ai_copilot'),
    path('plans/<int:plan_id>/support-notes/', LessonSupportNotesView.as_view(), name='support_notes'),
    path('public/support-notes/', PublicLessonSupportNotesView.as_view(), name='public_support_notes'),
]
