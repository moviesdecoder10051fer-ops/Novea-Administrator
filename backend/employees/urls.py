from django.urls import path
from rest_framework.routers import DefaultRouter
from .hr_ops_views import (
    EmployeeAttendanceDetailView,
    EmployeeAttendanceExportView,
    EmployeeAttendanceImportView,
    EmployeeAttendanceListCreateView,
    EmployeeAttendanceTemplateView,
    EmployeeAttendanceVerifyView,
    EmployeeExperienceImportTemplateView,
    EmployeeExperienceImportView,
    EmployeeNMCVerifyView,
    EmployeePromotionView,
)
from .registration_views import (
    EmployeeDocumentDetailView,
    EmployeeDocumentDownloadView,
    EmployeeDocumentListCreateView,
    EmployeeDocumentVerifyView,
    EmployeeDraftDetailView,
    EmployeeDraftFinalizeView,
    EmployeeDraftListCreateView,
    EmployeeExperienceSummaryView,
    EmployeeRegistrationPDFView,
    EmployeeValidateExperienceView,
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
    path("drafts/", EmployeeDraftListCreateView.as_view()),
    path("drafts/<int:pk>/", EmployeeDraftDetailView.as_view()),
    path("drafts/<int:pk>/finalize/", EmployeeDraftFinalizeView.as_view()),
    path("documents/", EmployeeDocumentListCreateView.as_view()),
    path("documents/<int:pk>/", EmployeeDocumentDetailView.as_view()),
    path("documents/<int:pk>/download/", EmployeeDocumentDownloadView.as_view()),
    path("documents/<int:pk>/verify/", EmployeeDocumentVerifyView.as_view()),
    path("experience-summary/", EmployeeExperienceSummaryView.as_view()),
    path("validate-experience/", EmployeeValidateExperienceView.as_view()),
    path("experience-import/template/", EmployeeExperienceImportTemplateView.as_view()),
    path("experience-import/", EmployeeExperienceImportView.as_view()),
    path("registration-pdf/", EmployeeRegistrationPDFView.as_view()),
] + router.urls
