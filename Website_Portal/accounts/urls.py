from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import UserViewSet, SchoolViewSet
from .api.views import RoleViewSet

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'schools', SchoolViewSet, basename='school')
router.register(r'roles', RoleViewSet, basename='role')

urlpatterns = [
    path('', include(router.urls)),
]
