import json
import logging

from django.db import DatabaseError, IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from ..models import LessonPlanDraft

logger = logging.getLogger('portal')
MAX_DRAFT_DATA_BYTES = 2_000_000
MAX_DRAFTS_PER_USER = 100


def _draft_summary(draft):
    data = draft.draft_data
    subject = data.get('selectedSubject') if isinstance(data.get('selectedSubject'), str) else ''
    level = data.get('selectedLevel') if isinstance(data.get('selectedLevel'), str) else ''
    doc_type = data.get('docType') if isinstance(data.get('docType'), str) else ''
    material_label = {
        'lesson_plan': 'Lesson plan',
        'learner_notes': 'Learner notes',
        'coverage_plan': 'Coverage plan',
    }.get(doc_type, 'Lesson plan')
    title = ', '.join(value for value in (subject.strip(), level.strip()) if value)
    if not title:
        title = 'New lesson-plan draft'
    step = data.get('activeStep')
    if isinstance(step, bool) or not isinstance(step, int) or not 1 <= step <= 9:
        step = 1
    return {
        'id': str(draft.pk),
        'title': title,
        'material': material_label,
        'active_step': step,
        'revision': draft.revision,
        'created_at': draft.created_at.isoformat(),
        'updated_at': draft.updated_at.isoformat(),
    }


def _validate_draft_data(raw_data):
    if not isinstance(raw_data, dict):
        return None, 'draft_data must be an object.'
    try:
        encoded = json.dumps(raw_data, ensure_ascii=False, allow_nan=False).encode('utf-8')
    except (TypeError, ValueError):
        return None, 'draft_data contains values that cannot be saved.'
    if len(encoded) > MAX_DRAFT_DATA_BYTES:
        return None, 'This draft is too large to save.'
    return raw_data, ''


class LessonPlanDraftCollectionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        drafts = LessonPlanDraft.objects.filter(teacher=request.user).order_by('-updated_at')
        return Response({
            'drafts': [_draft_summary(draft) for draft in drafts[:MAX_DRAFTS_PER_USER]],
        })


class LessonPlanDraftDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, draft_id, *args, **kwargs):
        draft = LessonPlanDraft.objects.filter(
            pk=draft_id,
            teacher=request.user,
        ).first()
        if draft is None:
            return Response({'error': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            **_draft_summary(draft),
            'draft_data': draft.draft_data,
        })

    def put(self, request, draft_id, *args, **kwargs):
        payload = request.data if isinstance(request.data, dict) else {}
        draft_data, error = _validate_draft_data(payload.get('draft_data'))
        if error:
            return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)

        expected_revision = payload.get('expected_revision')
        if expected_revision is not None and (
            isinstance(expected_revision, bool)
            or not isinstance(expected_revision, int)
            or expected_revision < 0
        ):
            return Response(
                {'error': 'expected_revision must be a non-negative integer.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                draft = LessonPlanDraft.objects.select_for_update().filter(
                    pk=draft_id,
                    teacher=request.user,
                ).first()
                if draft is None:
                    if LessonPlanDraft.objects.filter(pk=draft_id).exists():
                        return Response(
                            {'error': 'Draft not found.'},
                            status=status.HTTP_404_NOT_FOUND,
                        )
                    if expected_revision not in (None, 0):
                        return Response(
                            {'error': 'Draft changed before it could be saved.', 'code': 'stale_draft'},
                            status=status.HTTP_409_CONFLICT,
                        )
                    draft = LessonPlanDraft.objects.create(
                        pk=draft_id,
                        teacher=request.user,
                        draft_data=draft_data,
                    )
                else:
                    if expected_revision != draft.revision:
                        return Response(
                            {
                                'error': 'This draft changed in another tab or device. Reload it before saving again.',
                                'code': 'stale_draft',
                                'current_revision': draft.revision,
                            },
                            status=status.HTTP_409_CONFLICT,
                        )
                    updated = LessonPlanDraft.objects.filter(
                        pk=draft.pk,
                        teacher=request.user,
                        revision=expected_revision,
                    ).update(
                        draft_data=draft_data,
                        revision=F('revision') + 1,
                        updated_at=timezone.now(),
                    )
                    if not updated:
                        draft.refresh_from_db()
                        return Response(
                            {
                                'error': 'This draft changed in another tab or device. Reload it before saving again.',
                                'code': 'stale_draft',
                                'current_revision': draft.revision,
                            },
                            status=status.HTTP_409_CONFLICT,
                        )
                    draft.refresh_from_db()
        except IntegrityError:
            return Response(
                {'error': 'This draft could not be created because its ID is already in use.'},
                status=status.HTTP_409_CONFLICT,
            )
        except DatabaseError:
            logger.exception('Could not save lesson-plan draft for user %s.', request.user.pk)
            return Response(
                {'error': 'The draft is saved locally, but could not be synced to your account.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response({
            **_draft_summary(draft),
            'draft_data': draft.draft_data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, draft_id, *args, **kwargs):
        deleted, _ = LessonPlanDraft.objects.filter(
            pk=draft_id,
            teacher=request.user,
        ).delete()
        if not deleted:
            return Response({'error': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)
