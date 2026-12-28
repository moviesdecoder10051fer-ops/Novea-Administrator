from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    DocumentTemplateViewSet,
    EmployeeExportView,
    EmployeeReportPreviewView,
    ExportHistoryViewSet,
    PGStudentExportView,
    PGStudentReportPreviewView,
)

router = DefaultRouter()
router.register("reports/templates", DocumentTemplateViewSet, basename="document-templates")
router.register("exports/history", ExportHistoryViewSet, basename="export-history")

urlpatterns = [
    path("", include(router.urls)),
    path("reports/employees/", EmployeeReportPreviewView.as_view(), name="report-employees"),
    path("reports/students/", PGStudentReportPreviewView.as_view(), name="report-students"),
    path("exports/employees/", EmployeeExportView.as_view(), name="export-employees"),
    path("exports/students/", PGStudentExportView.as_view(), name="export-students"),
]
