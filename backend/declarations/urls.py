from django.urls import path
from .views import (
    DeclarationImportCommitView,
    DeclarationImportPreviewView,
    DeclarationImportTemplateView,
    DeclarationRenderPDFView,
    DeclarationTemplateApproveView,
    DeclarationTemplateListView,
    EmployeeDeclarationCompletenessView,
    EmployeeDeclarationPhotoView,
    EmployeeDeclarationProfileView,
)

urlpatterns = [
    path("templates/", DeclarationTemplateListView.as_view(), name="declaration-templates"),
    path("templates/<str:form_id>/approve/", DeclarationTemplateApproveView.as_view(), name="declaration-template-approve"),
    path("employees/<int:employee_id>/profile/", EmployeeDeclarationProfileView.as_view(), name="declaration-employee-profile"),
    path("employees/<int:employee_id>/photo/", EmployeeDeclarationPhotoView.as_view(), name="declaration-employee-photo"),
    path("employees/<int:employee_id>/completeness/", EmployeeDeclarationCompletenessView.as_view(), name="declaration-employee-completeness"),
    path("render/", DeclarationRenderPDFView.as_view(), name="declaration-render"),
    path("import-template/", DeclarationImportTemplateView.as_view(), name="declaration-import-template"),
    path("import-preview/", DeclarationImportPreviewView.as_view(), name="declaration-import-preview"),
    path("import-commit/", DeclarationImportCommitView.as_view(), name="declaration-import-commit"),
]
