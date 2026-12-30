from datetime import date
from rest_framework import serializers

from declarations.services import compute_age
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


class RecruitmentSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = RecruitmentSettings
        fields = [
            "application_base_url",
            "employee_id_prefix",
            "employee_id_padding",
            "applicant_retention_days",
            "public_apply_enabled",
            "privacy_notice_text",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]


class JobOpeningSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    designation_title = serializers.CharField(source="designation.title", read_only=True)
    applications_count = serializers.IntegerField(source="applications.count", read_only=True)

    class Meta:
        model = JobOpening
        fields = [
            "id",
            "title",
            "code",
            "department",
            "department_name",
            "designation",
            "designation_title",
            "employment_type",
            "vacancies",
            "qualifications_required",
            "description",
            "is_published",
            "closes_on",
            "require_dob",
            "require_email",
            "require_resume",
            "required_documents",
            "applications_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ApplicantSerializer(serializers.ModelSerializer):
    calculated_age = serializers.SerializerMethodField()

    class Meta:
        model = Applicant
        fields = [
            "id",
            "salutation",
            "first_name",
            "last_name",
            "full_name",
            "date_of_birth",
            "calculated_age",
            "gender",
            "email",
            "contact_number",
            "alternate_mobile",
            "father_name",
            "mother_name",
            "guardian_name",
            "guardian_relationship",
            "mother_tongue",
            "languages_known",
            "present_address",
            "permanent_address",
            "present_location",
            "permanent_location",
            "birth_location",
        ]

    def get_calculated_age(self, obj):
        return compute_age(obj.date_of_birth, date.today())


class ApplicantQualificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApplicantQualification
        fields = [
            "id",
            "degree_type",
            "subject",
            "year",
            "college",
            "university",
            "reg_no",
            "reg_date",
            "council",
        ]


class ApplicantExperienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = ApplicantExperience
        fields = [
            "id",
            "role_key",
            "department",
            "institution",
            "from_date",
            "to_date",
            "is_ongoing",
        ]


class ApplicantDocumentSerializer(serializers.ModelSerializer):
    verified_by_username = serializers.CharField(source="verified_by.username", read_only=True)

    class Meta:
        model = ApplicantDocument
        fields = [
            "id",
            "doc_type",
            "title",
            "original_filename",
            "content_type",
            "file_size",
            "verified",
            "verified_by_username",
            "verified_at",
            "uploaded_at",
        ]


class InterviewEvaluationSerializer(serializers.ModelSerializer):
    evaluator_name = serializers.CharField(source="evaluator.full_name", read_only=True)

    class Meta:
        model = InterviewEvaluation
        fields = [
            "id",
            "evaluator",
            "evaluator_name",
            "technical_score",
            "communication_score",
            "teaching_score",
            "overall_recommendation",
            "remarks",
            "created_at",
        ]
        read_only_fields = ["id", "evaluator", "created_at"]


class InterviewSerializer(serializers.ModelSerializer):
    evaluations = InterviewEvaluationSerializer(many=True, read_only=True)
    applicant_name = serializers.CharField(source="application.applicant.full_name", read_only=True)
    reference_number = serializers.CharField(source="application.reference_number", read_only=True)

    class Meta:
        model = Interview
        fields = [
            "id",
            "application",
            "reference_number",
            "applicant_name",
            "scheduled_at",
            "mode",
            "location_or_link",
            "panel_members",
            "status",
            "notes",
            "evaluations",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "application", "created_at", "updated_at"]


class ApplicationStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_username = serializers.CharField(source="changed_by.username", read_only=True)

    class Meta:
        model = ApplicationStatusHistory
        fields = ["id", "from_status", "to_status", "changed_by_username", "note", "created_at"]


class EmploymentOfferSerializer(serializers.ModelSerializer):
    offered_department_name = serializers.CharField(source="offered_department.name", read_only=True)
    offered_designation_title = serializers.CharField(source="offered_designation.title", read_only=True)

    class Meta:
        model = EmploymentOffer
        fields = [
            "id",
            "offered_department",
            "offered_department_name",
            "offered_designation",
            "offered_designation_title",
            "appointment_type",
            "employment_type",
            "proposed_joining_date",
            "offer_letter_ref",
            "remarks",
            "status",
            "issued_at",
            "accepted_at",
        ]


class OnboardingRecordSerializer(serializers.ModelSerializer):
    masked_identifiers = serializers.SerializerMethodField()
    verified_by_username = serializers.CharField(source="verified_by.username", read_only=True)

    class Meta:
        model = OnboardingRecord
        fields = [
            "docs_verified",
            "joining_confirmed",
            "joining_date",
            "remarks",
            "masked_identifiers",
            "verified_by_username",
            "verified_at",
            "updated_at",
        ]

    def get_masked_identifiers(self, obj):
        return obj.masked_identifiers()


class ApplicationListSerializer(serializers.ModelSerializer):
    applicant_name = serializers.CharField(source="applicant.full_name", read_only=True)
    applicant_email = serializers.CharField(source="applicant.email", read_only=True)
    applicant_contact = serializers.CharField(source="applicant.contact_number", read_only=True)
    department_name = serializers.CharField(source="preferred_department.name", read_only=True)
    designation_title = serializers.CharField(source="preferred_designation.title", read_only=True)
    job_title = serializers.CharField(source="job_opening.title", read_only=True)
    converted_employee_code = serializers.CharField(
        source="converted_employee.employee_id", read_only=True
    )

    class Meta:
        model = Application
        fields = [
            "id",
            "reference_number",
            "status",
            "applicant_name",
            "applicant_email",
            "applicant_contact",
            "preferred_department",
            "department_name",
            "preferred_designation",
            "designation_title",
            "job_opening",
            "job_title",
            "converted_employee",
            "converted_employee_code",
            "submitted_at",
            "updated_at",
        ]
