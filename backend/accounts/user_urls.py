from rest_framework.routers import DefaultRouter
from .views import UserManagementViewSet

router = DefaultRouter()
router.register("", UserManagementViewSet, basename="user-management")

urlpatterns = router.urls
