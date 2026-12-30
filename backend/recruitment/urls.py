from django.urls import path
from . import views

urlpatterns = [
    # Public /apply endpoints
    path("public/meta/", views.PublicMetaView.as_view()),
    path("public/apply/", views.PublicApplyView.as_view()),
    path("public/track/", views.PublicTrackView.as_view()),
    path("public/validate-experience/", views.PublicValidateExperienceView.as_view()),
    path("public/drafts/", views.PublicDraftView.as_view()),
    path("public/drafts/<str:token>/", views.PublicDraftView.as_view()),

    # Authenticated HR Management endpoints
    path("dashboard/", views.RecruitmentDashboardView.as_view()),
    path("settings/", views.RecruitmentSettingsView.as_view()),
    path("jobs/", views.JobOpeningListCreateView.as_view()),
    path("jobs/<int:pk>/", views.JobOpeningDetailView.as_view()),

    path("applications/", views.ApplicationListView.as_view()),
    path("applications/<int:pk>/", views.ApplicationDetailView.as_view()),
    path("applications/<int:pk>/status/", views.ApplicationStatusUpdateView.as_view()),
    path("applications/<int:pk>/interviews/", views.ApplicationInterviewView.as_view()),
    path("interviews/", views.InterviewListView.as_view()),
    path("interviews/<int:pk>/evaluate/", views.InterviewEvaluateView.as_view()),
    path("applications/<int:pk>/offer/", views.ApplicationOfferView.as_view()),
    path("applications/<int:pk>/onboarding/", views.ApplicationOnboardingView.as_view()),
    path("applications/<int:pk>/conversion-preview/", views.ApplicationConversionPreviewView.as_view()),
    path("applications/<int:pk>/convert/", views.ApplicationConvertView.as_view()),

    path("documents/<int:pk>/download/", views.ApplicantDocumentDownloadView.as_view()),
    path("documents/<int:pk>/verify/", views.ApplicantDocumentVerifyView.as_view()),
    path("reports/", views.RecruitmentReportView.as_view()),
    path("reports/export/", views.RecruitmentReportExportView.as_view()),
]
