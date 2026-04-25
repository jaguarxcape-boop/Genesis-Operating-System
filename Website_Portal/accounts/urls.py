from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import UserViewSet, SchoolViewSet

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'schools', SchoolViewSet, basename='school')

urlpatterns = [
    path('', include(router.urls)),
]
