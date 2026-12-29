"""
Lessons views package.

Exposes all view classes, honesty guards, constants, and helper functions
with complete backward compatibility with the previous monolith views.py.
"""

from portal.services.ai_service import AIService
from .constants import (
    ASSESSMENT_GAP_NOTICE,
    COVERAGE_AI_BUDGET_SECONDS,
    COVERAGE_MIN_CALL_SECONDS,
    EXEMPLAR_SCOPE_ALL_ALIASES,
    EXEMPLAR_SCOPE_AUTO,
    LEARNER_NOTES_UNAVAILABLE,
    SERVE_DRAFT_NOTES,
    WEEK_OVERVIEW_NOTES_NOTICE,
    _coverage_plan_is_requested,
    _env_seconds,
    _normalise_exemplar_text,
    _served_content_status,
)
from .guards import PlanGuardsMixin
from .fallbacks import DeterministicPlanMixin
from .coverage import ExemplarCoverageMixin
from .catalog import (
    B5ScienceCurriculumTreeView,
    CurriculumBootstrapView,
    CurriculumCatalogView,
    CurriculumTreeView,
    CurriculumSearchIndexView,
)
from .indicator import CurriculumIndicatorDetailView
from .plan_detail import (
    GeneratedLessonPlanDetailView,
    GeneratedLessonPlanListView,
)
from .copilot import AILessonCopilotView
from .ai_plan import (
    AILessonPlanView,
    PublicAILessonPlanView,
    PublicPlanFeedbackView,
)
from .stream_notes import (
    PublicStreamLearnerNotesView,
    StreamLearnerNotesView,
)
from .stream_lesson import (
    PublicStreamLessonPlanView,
    StreamLessonPlanView,
)
from .study_notes_chat import (
    PublicStudyNotesChatStreamView,
    StudyNotesChatStateSyncView,
    StudyNotesChatStreamView,
)
from .support_notes import LessonSupportNotesView, PublicLessonSupportNotesView
from .source_extraction import (
    LessonSourceMaterialExtractionView,
    PublicLessonSourceMaterialExtractionView,
)
from .drafts import LessonPlanDraftCollectionView, LessonPlanDraftDetailView

__all__ = [
    # Constants & honesty guards
    'LEARNER_NOTES_UNAVAILABLE',
    'SERVE_DRAFT_NOTES',
    'EXEMPLAR_SCOPE_AUTO',
    'EXEMPLAR_SCOPE_ALL_ALIASES',
    'WEEK_OVERVIEW_NOTES_NOTICE',
    'ASSESSMENT_GAP_NOTICE',
    'COVERAGE_AI_BUDGET_SECONDS',
    'COVERAGE_MIN_CALL_SECONDS',
    '_env_seconds',
    '_normalise_exemplar_text',
    '_coverage_plan_is_requested',
    '_served_content_status',
    # Mixins
    'PlanGuardsMixin',
    'DeterministicPlanMixin',
    'ExemplarCoverageMixin',
    # Views
    'CurriculumCatalogView',
    'CurriculumBootstrapView',
    'CurriculumTreeView',
    'B5ScienceCurriculumTreeView',
    'CurriculumSearchIndexView',
    'AILessonPlanView',
    'PublicAILessonPlanView',
    'PublicPlanFeedbackView',
    'StreamLearnerNotesView',
    'PublicStreamLearnerNotesView',
    'StreamLessonPlanView',
    'PublicStreamLessonPlanView',
    'StudyNotesChatStreamView',
    'PublicStudyNotesChatStreamView',
    'StudyNotesChatStateSyncView',
    'GeneratedLessonPlanDetailView',
    'GeneratedLessonPlanListView',
    'CurriculumIndicatorDetailView',
    'AILessonCopilotView',
    'LessonSupportNotesView',
    'LessonSourceMaterialExtractionView',
    'PublicLessonSourceMaterialExtractionView',
    'LessonPlanDraftCollectionView',
    'LessonPlanDraftDetailView',
]
