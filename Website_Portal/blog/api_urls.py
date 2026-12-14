from django.urls import path
from .api_views import (
    BlogPostListAPIView,
    BlogPostDetailAPIView,
    BlogCategoryListAPIView,
    blog_stats,
)

urlpatterns = [
    path('posts/', BlogPostListAPIView.as_view(), name='api_post_list'),
    path('posts/<slug:slug>/', BlogPostDetailAPIView.as_view(), name='api_post_detail'),
    path('categories/', BlogCategoryListAPIView.as_view(), name='api_category_list'),
    path('stats/', blog_stats, name='api_blog_stats'),
]