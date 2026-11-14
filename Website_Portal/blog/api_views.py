from rest_framework import generics
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import BlogPost, BlogCategory
from .serializers import BlogPostSerializer, BlogCategorySerializer


class PublicBlogAPIMixin:
    """Blog content is public: no auth, so a stale or invalid token cannot cause a 401."""

    authentication_classes = []
    permission_classes = [AllowAny]


class BlogPostListAPIView(PublicBlogAPIMixin, generics.ListAPIView):
    """Public list of published blog posts."""

    serializer_class = BlogPostSerializer

    def get_queryset(self):
        return BlogPost.objects.published().select_related('category', 'author').prefetch_related('tags')


class BlogPostDetailAPIView(PublicBlogAPIMixin, generics.RetrieveAPIView):
    """Public detail of a single published blog post by slug."""

    serializer_class = BlogPostSerializer
    lookup_field = 'slug'

    def get_queryset(self):
        return BlogPost.objects.published().select_related('category', 'author').prefetch_related('tags')


class BlogCategoryListAPIView(PublicBlogAPIMixin, generics.ListAPIView):
    """Public list of blog categories."""

    queryset = BlogCategory.objects.all()
    serializer_class = BlogCategorySerializer


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
def blog_stats(request):
    """Public stats about published blog posts."""
    return Response({'published_post_count': BlogPost.objects.published().count()})
