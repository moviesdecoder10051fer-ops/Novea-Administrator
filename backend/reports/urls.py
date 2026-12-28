from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    DocumentTemplateViewSet,
    EmployeeExportView,
    EmployeeReportPreviewView,
    ExportHistoryViewSet,
    ImportCommitView,
    ImportErrorReportView,
    ImportPreviewView,
    ImportTemplateView,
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
    path("imports/<str:module>/template/", ImportTemplateView.as_view(), name="import-template"),
    path("imports/<str:module>/preview/", ImportPreviewView.as_view(), name="import-preview"),
    path("imports/<str:module>/commit/", ImportCommitView.as_view(), name="import-commit"),
    path("imports/error-report/", ImportErrorReportView.as_view(), name="import-error-report"),
]
