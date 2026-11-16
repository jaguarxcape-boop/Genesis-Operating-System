"""
API views for WAEC Question Generator.

Provides REST endpoints for:
- Creating/listing question configs
- Triggering async generation
- Browsing question library
- Editing and approving questions
- Tracking generation status
"""

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.timezone import now
import json
import uuid

from lessons.models import CurriculumIndicator

from .models import (
    QuestionGeneratorConfig,
    GeneratedQuestion,
    QuestionEditHistory,
    QuestionUsageLog,
)
from .serializers import (
    QuestionGeneratorConfigSerializer,
    GeneratedQuestionDetailSerializer,
    GeneratedQuestionListSerializer,
    QuestionEditSerializer,
    QuestionApprovalSerializer,
    QuestionLibraryFilterSerializer,
    QuestionGenerationRequestSerializer,
    QuestionGenerationStatusSerializer,
    QuestionEditHistorySerializer,
    CurriculumIndicatorSerializer,
    PublicQuestionGenerationSerializer,
)
from .services import (
    RateLimitService,
    QuestionApprovalService,
    QuestionGeneratorService,
)
from .validators import WAECValidationService
from portal.services.ai_service import AIService
from lessons.rate_limits import ai_rate_limit_response


class StandardPagination(PageNumberPagination):
    """Standard pagination for API list views."""
    page_size = 25
    page_size_query_param = 'page_size'
    max_page_size = 100


class QuestionGeneratorConfigViewSet(viewsets.ModelViewSet):
    """
    Manage question generator configurations.
    
    List configs, create new, detail view, update, delete.
    """
    serializer_class = QuestionGeneratorConfigSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['difficulty_level', 'question_type']
    search_fields = ['name', 'indicator__description']
    ordering_fields = ['created_at', 'name']
    ordering = ['-created_at']

    def get_queryset(self):
        """Show configs created by current user."""
        return QuestionGeneratorConfig.objects.filter(
            created_by=self.request.user
        ).prefetch_related('indicator')

    def perform_create(self, serializer):
        """Auto-set created_by to current user."""
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=['post'])
    def generate_questions(self, request, pk=None):
        """
        Generate WAEC-standard objective questions from curriculum context.
        
        POST /api/v1/ai-coach/question-generator/configs/{id}/generate_questions/
        {
            "use_mock": false  # Optional: use mock data for testing
        }
        
        Returns 201 with generated questions or 400/429 on error.
        """
        config = self.get_object()

        # Check rate limits
        can_gen, reason, retry = RateLimitService.check_can_generate(
            request.user,
            config.quantity
        )
        if not can_gen:
            return Response(
                {
                    'error': reason,
                    'retry_after_seconds': retry,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        try:
            # Record generation attempt
            RateLimitService.record_generation(request.user, config.quantity)
            
            # Get curriculum context for AI
            curriculum_context = config.get_context_for_ai()
            
            # Check if this is a test request (use mock data)
            use_mock = request.data.get('use_mock', False)
            
            if use_mock:
                # Mock generation for testing
                generated_questions_data = self._generate_mock_questions(config)
                provider_used = 'mock'
            else:
                # Real generation using AIService
                generated_questions_data, error_msg, provider_used = AIService.generate_waec_questions(
                    curriculum_context=curriculum_context,
                    quantity=config.quantity,
                    temperature=0.3,  # Focused/reproducible questions
                    max_tokens=40 * 1000,  # Max tokens for batch
                    budget_seconds=30,  # Max 30s for entire batch
                )
                
                if error_msg:
                    rate_limit_resp = ai_rate_limit_response(error_msg)
                    if rate_limit_resp is not None:
                        return rate_limit_resp
                    return Response(
                        {
                            'error': f'AI generation failed: {error_msg}',
                            'provider': provider_used,
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            
            # Validate and save questions
            saved_questions = []
            stats = {
                'approved': 0,
                'approved_with_warnings': 0,
                'needs_refinement': 0,
                'rejected': 0,
            }
            
            validation_failures = []
            
            for idx, q_data in enumerate(generated_questions_data):
                try:
                    # Validate question
                    validator_input = {
                        'question_text': q_data['question_text'],
                        'options': q_data['options'],
                        'correct_answer': q_data['correct_answer'],
                        'explanation': q_data.get('explanation', ''),
                        'bloom_level': config.bloom_level,
                        'subject': config.indicator.content_standard.sub_strand.strand.subject.name,
                        'indicator_exemplars': config.indicator.exemplars or [],
                        'indicator_competencies': config.indicator.core_competencies or [],
                    }
                    
                    validation_result = WAECValidationService.validate_question(validator_input)
                    
                    # Create question
                    question = GeneratedQuestion.objects.create(
                        config=config,
                        indicator=config.indicator,
                        created_by=request.user,
                        question_text=q_data['question_text'],
                        options=q_data['options'],
                        correct_answer=q_data['correct_answer'],
                        explanation=q_data.get('explanation', ''),
                        bloom_level=config.bloom_level,
                        quality_score=validation_result['quality_score'],
                        critical_thinking_score=validation_result['critical_thinking_score'],
                        validation_notes=json.dumps(validation_result['issues']),
                    )
                    
                    # Auto-approve based on quality score
                    approval_status = QuestionApprovalService.auto_approve_question(question)
                    question.approval_status = approval_status
                    question.save()
                    
                    saved_questions.append(question)
                    stats[approval_status] += 1
                    
                except Exception as e:
                    validation_failures.append({
                        'question_index': idx,
                        'error': str(e),
                    })
            
            return Response(
                {
                    'config_id': str(config.id),
                    'total_generated': len(saved_questions),
                    'questions': GeneratedQuestionListSerializer(saved_questions, many=True).data,
                    'stats': stats,
                    'provider': provider_used,
                    'validation_failures': validation_failures if validation_failures else None,
                    'message': f'Successfully generated {len(saved_questions)} questions',
                },
                status=status.HTTP_201_CREATED,
            )
            
        except Exception as e:
            return Response(
                {'error': f'Generation failed: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def _generate_mock_questions(self, config):
        """Generate mock WAEC-style questions for testing (when use_mock=true)."""
        quantity = config.quantity
        questions = []
        
        for i in range(quantity):
            questions.append({
                'question_text': f'Which of the following best demonstrates {config.indicator.description[:40]}...?',
                'options': {
                    'A': f'This is option A for question {i+1}',
                    'B': f'This is option B for question {i+1}',
                    'C': f'This is option C for question {i+1}',
                    'D': f'This is option D for question {i+1}',
                },
                'correct_answer': ['A', 'B', 'C', 'D'][i % 4],
                'explanation': f'This is the correct answer because it best aligns with the curriculum indicator.',
                'difficulty': config.difficulty_level,
                'bloom_level': config.bloom_level,
            })
        
        return questions


class GeneratedQuestionViewSet(viewsets.ModelViewSet):
    """
    Browse and manage generated questions.
    
    List, detail, approve, edit, delete.
    """
    permission_classes = [IsAuthenticated]
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['approval_status', 'bloom_level']
    search_fields = ['question_text', 'explanation', 'indicator__code']
    ordering_fields = ['quality_score', 'created_at', 'bloom_level']
    ordering = ['-quality_score']

    def get_queryset(self):
        """
        Show questions visible to current user.
        For now: all questions are system-wide (visible to all).
        Later: may restrict to created_by or school scope.
        """
        return GeneratedQuestion.objects.select_related(
            'config', 'indicator', 'created_by'
        ).prefetch_related('edits')

    def get_serializer_class(self):
        """Use compact serializer for list, detailed for retrieve."""
        if self.action == 'retrieve':
            return GeneratedQuestionDetailSerializer
        return GeneratedQuestionListSerializer

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """
        Manually approve/reject a question.
        
        POST /api/v1/ai-coach/question-generator/questions/{id}/approve/
        {
            "status": "approved",
            "notes": "Well-formed question"
        }
        """
        question = self.get_object()
        serializer = QuestionApprovalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data['status']
        notes = serializer.validated_data.get('notes', '')

        question.approval_status = new_status
        if notes:
            question.validation_notes = (question.validation_notes or '') + f'\n[Manual: {notes}]'
        question.save()

        return Response(
            {
                'id': str(question.id),
                'status': new_status,
                'updated_at': question.updated_at,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=['post'])
    def edit(self, request, pk=None):
        """
        Edit an existing question (creates new version).
        
        POST /api/v1/ai-coach/question-generator/questions/{id}/edit/
        {
            "question_text": "Updated stem?",
            "reason": "Improved clarity"
        }
        """
        question = self.get_object()
        serializer = QuestionEditSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        edit_data = {
            'edited_by': request.user,
            'reason': serializer.validated_data['reason'],
        }

        # Add optional fields if provided
        for field in ['question_text', 'options', 'correct_answer', 'explanation']:
            if field in serializer.validated_data:
                edit_data[field] = serializer.validated_data[field]

        edited_question = question.create_edited_version(**edit_data)

        return Response(
            GeneratedQuestionDetailSerializer(edited_question).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['get'])
    def edit_history(self, request, pk=None):
        """
        Get edit history for a question.
        
        GET /api/v1/ai-coach/question-generator/questions/{id}/edit_history/
        """
        question = self.get_object()
        edits = QuestionEditHistory.objects.filter(question=question).order_by('-created_at')
        serializer = QuestionEditHistorySerializer(edits, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def library(self, request):
        """
        Advanced filtering for question library.
        
        GET /api/v1/ai-coach/question-generator/questions/library/?approval_status=approved&bloom_level=4&quality_score_min=70
        """
        queryset = self.get_queryset()

        # Parse filter params
        filter_serializer = QuestionLibraryFilterSerializer(data=request.query_params)
        filter_serializer.is_valid(raise_exception=True)
        filters = filter_serializer.validated_data

        # Apply filters
        if filters.get('approval_status'):
            queryset = queryset.filter(
                approval_status__in=filters['approval_status']
            )
        if filters.get('bloom_level'):
            queryset = queryset.filter(
                bloom_level__in=[int(b) for b in filters['bloom_level']]
            )
        if filters.get('subject'):
            queryset = queryset.filter(
                indicator__content_standard__sub_strand__strand__subject__name=filters['subject']
            )
        if filters.get('quality_score_min'):
            queryset = queryset.filter(
                quality_score__gte=filters['quality_score_min']
            )
        if filters.get('quality_score_max'):
            queryset = queryset.filter(
                quality_score__lte=filters['quality_score_max']
            )
        if filters.get('created_after'):
            queryset = queryset.filter(created_at__gte=filters['created_after'])
        if filters.get('created_before'):
            queryset = queryset.filter(created_at__lte=filters['created_before'])
        if filters.get('search'):
            search_term = filters['search']
            queryset = queryset.filter(
                Q(question_text__icontains=search_term) |
                Q(explanation__icontains=search_term)
            )

        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = GeneratedQuestionListSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = GeneratedQuestionListSerializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def use(self, request, pk=None):
        """
        Record usage of a question (for analytics).
        
        POST /api/v1/ai-coach/question-generator/questions/{id}/use/
        {
            "context": "practice_quiz",
            "school_id": "...",
            "student_id": "..."
        }
        """
        question = self.get_object()

        QuestionUsageLog.objects.create(
            question=question,
            user=request.user,
            context=request.data.get('context', 'manual'),
            metadata=request.data.get('metadata', {}),
        )

        return Response(
            {'message': 'Usage recorded'},
            status=status.HTTP_201_CREATED,
        )


class QuestionBulkActionViewSet(viewsets.ViewSet):
    """Bulk actions on multiple questions."""

    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=['post'])
    def bulk_approve(self, request):
        """
        Approve multiple questions at once.
        
        POST /api/v1/ai-coach/question-generator/bulk-actions/bulk_approve/
        {
            "question_ids": ["uuid1", "uuid2"],
            "status": "approved"
        }
        """
        question_ids = request.data.get('question_ids', [])
        new_status = request.data.get('status', 'approved')

        if not question_ids:
            return Response(
                {'error': 'question_ids required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        questions = GeneratedQuestion.objects.filter(id__in=question_ids)
        updated = questions.update(approval_status=new_status)

        return Response(
            {'updated_count': updated},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['post'])
    def bulk_delete(self, request):
        """Delete multiple questions."""
        question_ids = request.data.get('question_ids', [])

        if not question_ids:
            return Response(
                {'error': 'question_ids required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        questions = GeneratedQuestion.objects.filter(id__in=question_ids)
        deleted_count, _ = questions.delete()

        return Response(
            {'deleted_count': deleted_count},
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=['post'])
    def bulk_export(self, request):
        """
        Export questions to JSON/CSV.
        
        POST /api/v1/ai-coach/question-generator/bulk-actions/bulk_export/
        {
            "question_ids": ["uuid1", "uuid2"],
            "format": "json"
        }
        """
        question_ids = request.data.get('question_ids', [])
        fmt = request.data.get('format', 'json')

        if not question_ids:
            return Response(
                {'error': 'question_ids required'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        questions = GeneratedQuestion.objects.filter(id__in=question_ids)

        if fmt == 'json':
            serializer = GeneratedQuestionDetailSerializer(questions, many=True)
            return Response(
                {
                    'format': 'json',
                    'count': len(serializer.data),
                    'questions': serializer.data,
                },
            )
        else:
            return Response(
                {'error': f'Format {fmt} not yet supported'},
                status=status.HTTP_400_BAD_REQUEST,
            )


class CurriculumIndicatorViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Read-only endpoints for curriculum indicators.
    Used for indicator selection in question generation UI.
    """
    queryset = CurriculumIndicator.objects.select_related(
        'content_standard__sub_strand__strand__subject',
        'content_standard__sub_strand__strand__level',
    )
    serializer_class = CurriculumIndicatorSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    search_fields = [
        'code', 'description', 'content_standard__description',
        'content_standard__sub_strand__name',
        'content_standard__sub_strand__strand__name',
        'content_standard__sub_strand__strand__subject__name',
    ]
    filterset_fields = [
        'content_standard__sub_strand__strand__subject__name',
        'content_standard__sub_strand__strand__level__name',
    ]
    ordering_fields = ['code', 'description']
    ordering = ['code']


class PublicCurriculumIndicatorViewSet(CurriculumIndicatorViewSet):
    """Public curriculum lookup, without access to private question records."""
    permission_classes = [AllowAny]
    authentication_classes = []


class PublicQuestionGenerationThrottle(AnonRateThrottle):
    scope = 'public_question_generation'


class PublicQuestionGenerationView(APIView):
    """Generate an ephemeral question batch for the Learn guest workspace."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicQuestionGenerationThrottle]

    def post(self, request):
        serializer = PublicQuestionGenerationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        indicators = data['indicators']

        # Reserve the system quota before making a paid provider request.
        with transaction.atomic():
            tracker = RateLimitService.get_or_create_system_tracker()
            tracker = type(tracker).objects.select_for_update().get(pk=tracker.pk)
            allowed, reason, retry = tracker.check_rate_limit()
            if not allowed:
                return Response(
                    {'error': reason, 'retry_after_seconds': retry},
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            if (tracker.questions_generated_hour + data['quantity'] > RateLimitService.HOURLY_LIMIT_SYSTEM
                    or tracker.questions_generated_day + data['quantity'] > RateLimitService.DAILY_LIMIT_SYSTEM):
                return Response(
                    {
                        'error': 'System question generation limit reached. Please wait for the current window to reset before generating more questions.',
                        'rate_limited': True,
                        'retry_after_seconds': retry or 3600,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            tracker.increment_usage(data['quantity'])

        config = QuestionGeneratorConfig(
            indicator=indicators[0],
            quantity=min(max(1, data['quantity']), 40),
            bloom_level=int(data['bloom_level']),
            difficulty_level=data['difficulty_level'],
            question_type='MC',
        )
        context = config.get_context_for_ai()
        if len(indicators) > 1:
            context['indicators'] = []
            for indicator in indicators:
                config.indicator = indicator
                indicator_context = config.get_context_for_ai()['indicator']
                context['indicators'].append({'id': indicator.pk, **indicator_context})
        questions, error, provider = AIService.generate_waec_questions(
            curriculum_context=context,
            quantity=config.quantity,
            temperature=0.3,
            max_tokens=config.quantity * 1000,
            budget_seconds=30,
        )
        if error:
            rate_limit_resp = ai_rate_limit_response(error)
            if rate_limit_resp is not None:
                return rate_limit_resp
            return Response({'error': error}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not questions:
            return Response(
                {'error': 'No questions were generated. Please try again.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        indicators_by_id = {str(indicator.pk): indicator for indicator in indicators}
        if len(indicators) > 1:
            used_ids = {str(question.get('indicator_id', '')) for question in questions[:config.quantity]}
            if not used_ids.issubset(indicators_by_id) or used_ids != set(indicators_by_id):
                return Response(
                    {'error': 'The generated questions did not cover every selected indicator. Please try again.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        results = []
        for question in questions[:config.quantity]:
            indicator = indicators_by_id[str(question['indicator_id'])] if len(indicators) > 1 else indicators[0]
            validation = WAECValidationService.validate_question({
                **question,
                'bloom_level': config.bloom_level,
                'subject': context['subject']['name'],
                'indicator_exemplars': indicator.exemplars or [],
                'indicator_competencies': indicator.core_competencies or [],
            })
            results.append({
                'question_text': question['question_text'],
                'options': question['options'],
                'correct_answer': question['correct_answer'],
                'explanation': question.get('explanation', ''),
                'quality_score': validation['quality_score'],
                'validation_issues': validation['issues'],
                'validation_warnings': validation['warnings'],
                'indicator_code': indicator.code,
            })
        return Response({'questions': results, 'provider': provider}, status=status.HTTP_200_OK)

