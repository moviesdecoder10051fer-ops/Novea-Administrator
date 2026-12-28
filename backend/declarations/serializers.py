from rest_framework import serializers
from .models import (
    DeclarationTemplateConfig,
    EmployeeDeclarationProfile,
    EmployeeEvidenceReference,
    EmployeeExperiencePeriod,
    EmployeeInspectionRecord,
    EmployeeQualification,
    EmployeeSalaryYear,
    EmployeeTeachingSession,
)


class DeclarationTemplateConfigSerializer(serializers.ModelSerializer):
    approved_by_username = serializers.CharField(source="approved_by.username", read_only=True)

    class Meta:
        model = DeclarationTemplateConfig
        fields = [
            "form_id",
            "version",
            "title",
            "is_approved",
            "approved_by_username",
            "approved_at",
            "notes",
            "updated_at",
        ]


class EmployeeQualificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployeeQualification
        fields = ["id", "degree_type", "subject", "year", "college", "university", "reg_no", "reg_date", "council"]


class EmployeeExperiencePeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployeeExperiencePeriod
        fields = ["id", "role_key", "department", "institution", "from_date", "to_date", "is_ongoing"]


class EmployeeInspectionRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployeeInspectionRecord
        fields = ["id", "designation", "subject", "college", "dates"]


class EmployeeTeachingSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployeeTeachingSession
        fields = ["id", "session_date", "session_type", "topic"]


class EmployeeEvidenceReferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmployeeEvidenceReference
        fields = ["id", "doc_key", "title", "reference_code", "verified", "notes", "updated_at"]
        read_only_fields = ["updated_at"]


class EmployeeSalaryYearSerializer(serializers.ModelSerializer):
    monthly_data = serializers.JSONField(required=False)

    class Meta:
        model = EmployeeSalaryYear
        fields = ["id", "financial_year", "assessment_year", "form16_fy", "form16_ay", "monthly_data"]


class EmployeeDeclarationProfileSerializer(serializers.ModelSerializer):
    masked_identifiers = serializers.SerializerMethodField()
    has_photo = serializers.SerializerMethodField()
    aebas_id = serializers.CharField(required=False, allow_blank=True, write_only=True)
    pan = serializers.CharField(required=False, allow_blank=True, write_only=True)
    aadhaar = serializers.CharField(required=False, allow_blank=True, write_only=True)
    hpr_id = serializers.CharField(required=False, allow_blank=True, write_only=True)
    abha_id = serializers.CharField(required=False, allow_blank=True, write_only=True)

    class Meta:
        model = EmployeeDeclarationProfile
        fields = [
            "present_address",
            "permanent_address",
            "alternative_address",
            "hostel_room",
            "office_phone",
            "home_phone",
            "residence_proof_verified",
            "appointment_type",
            "time_type",
            "work_from",
            "work_to",
            "appointment_order_attached",
            "joining_report_verified",
            "private_practice_type",
            "private_practice_place",
            "private_practice_city",
            "private_practice_state",
            "private_practice_from",
            "private_practice_to",
            "retired_govt",
            "retired_designation",
            "last_assessment_date",
            "last_assessment_level",
            "last_assessment_college",
            "last_assessment_same_college",
            "last_assessment_same_designation",
            "met_attended",
            "met_regional_centre",
            "met_observership",
            "met_observer",
            "prev_institution",
            "prev_designation",
            "prev_relieved_date",
            "prev_reason",
            "prev_relieving_order_verified",
            "pub_international",
            "pub_national",
            "pub_state",
            "pub_books",
            "pub_chapters",
            "pub_asst_prof",
            "pub_assoc_prof",
            "pub_professor",
            "oral_zonal",
            "oral_state",
            "oral_national",
            "oral_international",
            "posters",
            "awards",
            "other_info",
            "documents_checklist",
            "masked_identifiers",
            "has_photo",
            "aebas_id",
            "pan",
            "aadhaar",
            "hpr_id",
            "abha_id",
            "updated_at",
        ]
        read_only_fields = ["updated_at", "masked_identifiers", "has_photo"]

    def get_masked_identifiers(self, obj):
        return obj.masked_identifiers()

    def get_has_photo(self, obj):
        return bool(obj.photo)
