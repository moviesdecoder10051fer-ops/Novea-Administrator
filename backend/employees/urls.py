from django.urls import path
from rest_framework.routers import DefaultRouter
from .hr_ops_views import (
    EmployeeAttendanceDetailView,
    EmployeeAttendanceExportView,
    EmployeeAttendanceImportView,
    EmployeeAttendanceListCreateView,
    EmployeeAttendanceTemplateView,
    EmployeeAttendanceVerifyView,
    EmployeeNMCVerifyView,
    EmployeePromotionView,
)
from .views import EmployeeViewSet

router = DefaultRouter()
router.register("", EmployeeViewSet, basename="employees")

urlpatterns = [
    path("attendance/", EmployeeAttendanceListCreateView.as_view()),
    path("attendance/<int:pk>/", EmployeeAttendanceDetailView.as_view()),
    path("attendance/<int:pk>/verify/", EmployeeAttendanceVerifyView.as_view()),
    path("attendance/template/", EmployeeAttendanceTemplateView.as_view()),
    path("attendance/import/", EmployeeAttendanceImportView.as_view()),
    path("attendance/export/", EmployeeAttendanceExportView.as_view()),
    path("<int:employee_id>/promotions/", EmployeePromotionView.as_view()),
    path("<int:employee_id>/promote/", EmployeePromotionView.as_view()),
    path("<int:employee_id>/verify-nmc-teq/", EmployeeNMCVerifyView.as_view()),
] + router.urls
