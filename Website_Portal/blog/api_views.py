from django.db.models import Case, Count, IntegerField, Q, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import BlogCategory, BlogPost
from .serializers import (
    BlogCategoryWithCountSerializer,
    BlogPostSerializer,
    BlogPostSummarySerializer,
)


class PublicBlogAPIMixin:
    """Blog content is public: no auth, so a stale or invalid token cannot cause a 401."""

    authentication_classes = []
    permission_classes = [AllowAny]


class BlogPostPagination(PageNumberPagination):
    page_size = 9
    page_size_query_param = 'page_size'
    max_page_size = 50


class BlogPostListAPIView(PublicBlogAPIMixin, generics.ListAPIView):
    """Public list of published blog posts with category, tag, search, ordering, and pagination."""

    serializer_class = BlogPostSerializer
    pagination_class = BlogPostPagination

    def get_queryset(self):
        qs = BlogPost.objects.published().select_related('category', 'author').prefetch_related('tags')
        params = self.request.query_params
        needs_distinct = False

        category = params.get('category', '').strip()
        if category:
            qs = qs.filter(category__slug=category)

        tag = params.get('tag', '').strip()
        if tag:
            qs = qs.filter(tags__slug=tag)
            needs_distinct = True

        search = (params.get('search') or params.get('q') or '').strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(excerpt__icontains=search)
                | Q(content__icontains=search)
                | Q(tags__name__icontains=search)
                | Q(category__name__icontains=search)
            )
            needs_distinct = True

        if needs_distinct:
            qs = qs.distinct()

        ordering = params.get('ordering', '').strip()
        if ordering == 'oldest':
            qs = qs.order_by('published_at', 'created_at')
        else:
            qs = qs.order_by('-published_at', '-created_at')

        return qs


class BlogPostDetailAPIView(PublicBlogAPIMixin, generics.RetrieveAPIView):
    """Public detail of a single published blog post by slug."""

    serializer_class = BlogPostSerializer
    lookup_field = 'slug'

    def get_queryset(self):
        return BlogPost.objects.published().select_related('category', 'author').prefetch_related('tags')


class BlogPostRelatedAPIView(PublicBlogAPIMixin, generics.ListAPIView):
    """Up to 3 related published posts prioritized by category and shared tags."""

    serializer_class = BlogPostSummarySerializer
    pagination_class = None

    def get_queryset(self):
        post = get_object_or_404(BlogPost.objects.published(), slug=self.kwargs['slug'])
        tag_ids = list(post.tags.values_list('id', flat=True))

        qs = (
            BlogPost.objects.published()
            .exclude(pk=post.pk)
            .select_related('category', 'author')
            .prefetch_related('tags')
        )

        same_category_expr = (
            Case(
                When(category_id=post.category_id, then=Value(1)),
                default=Value(0),
                output_field=IntegerField(),
            )
            if post.category_id
            else Value(0, output_field=IntegerField())
        )

        shared_tags_expr = (
            Count('tags', filter=Q(tags__in=tag_ids), distinct=True)
            if tag_ids
            else Value(0, output_field=IntegerField())
        )

        return (
            qs.annotate(
                same_category=same_category_expr,
                shared_tags=shared_tags_expr,
            )
            .order_by('-same_category', '-shared_tags', '-published_at')[:3]
        )


class BlogCategoryListAPIView(PublicBlogAPIMixin, generics.ListAPIView):
    """Public list of blog categories annotated with published post counts."""

    serializer_class = BlogCategoryWithCountSerializer
    pagination_class = None

    def get_queryset(self):
        now = timezone.now()
        return (
            BlogCategory.objects.annotate(
                post_count=Count(
                    'posts',
                    filter=Q(
                        posts__status=BlogPost.STATUS_PUBLISHED,
                        posts__is_published=True,
                        posts__published_at__lte=now,
                    ),
                    distinct=True,
                )
            )
            .order_by('name')
        )


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def blog_stats(request):
    """Public stats about published blog posts."""
    return Response({'published_post_count': BlogPost.objects.published().count()})
