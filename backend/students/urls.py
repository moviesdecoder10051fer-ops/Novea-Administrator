from rest_framework.routers import DefaultRouter
from .views import PGStudentViewSet

router = DefaultRouter()
router.register("", PGStudentViewSet, basename="pg-students")

urlpatterns = router.urls
