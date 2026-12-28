from django.contrib import admin
from .models import (
    Applicant,
    ApplicantDocument,
    ApplicantExperience,
    ApplicantQualification,
    Application,
    ApplicationStatusHistory,
    EmploymentOffer,
    Interview,
    InterviewEvaluation,
    JobOpening,
    OnboardingRecord,
    RecruitmentSettings,
)

admin.site.register([
    RecruitmentSettings,
    JobOpening,
    Applicant,
    Application,
    ApplicantQualification,
    ApplicantExperience,
    ApplicantDocument,
    Interview,
    InterviewEvaluation,
    ApplicationStatusHistory,
    EmploymentOffer,
    OnboardingRecord,
])
