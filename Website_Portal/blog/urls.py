from django.urls import path
from .views import (
    BlogCategoryDetailView,
    BlogDetailView,
    BlogDraftPreviewView,
    BlogListView,
    BlogRedirectView,
)

app_name = 'blog'

urlpatterns = [
    path('', BlogListView.as_view(), name='post_list'),
    path('preview/<uuid:pk>/', BlogDraftPreviewView.as_view(), name='post_preview'),
    path('category/<slug:slug>/', BlogCategoryDetailView.as_view(), name='category_detail'),
    path('category/<slug:slug>', BlogRedirectView.as_view(pattern_name='blog:category_detail')),
    path('<slug:slug>/', BlogDetailView.as_view(), name='post_detail'),
    path('<slug:slug>', BlogRedirectView.as_view(pattern_name='blog:post_detail')),
]