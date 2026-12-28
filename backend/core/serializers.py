from rest_framework import serializers
from .models import (
    AcademicYear,
    AuditLog,
    AutoTriggerConfig,
    BackupMetadata,
    Course,
    Department,
    Designation,
    InstitutionSettings,
    ReportSettings,
    UserTablePreference,
)


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "name", "code", "description", "is_active", "created_at", "updated_at"]


class DesignationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Designation
        fields = ["id", "title", "code", "is_active", "created_at", "updated_at"]


class CourseSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)

    class Meta:
        model = Course
        fields = [
            "id",
            "name",
            "code",
            "department",
            "department_name",
            "duration_years",
            "is_active",
            "created_at",
            "updated_at",
        ]


class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = ["id", "label", "start_date", "end_date", "is_current", "is_active", "created_at", "updated_at"]


class InstitutionSettingsSerializer(serializers.ModelSerializer):
    logo_url = serializers.SerializerMethodField()

    class Meta:
        model = InstitutionSettings
        fields = [
            "institution_name",
            "short_name",
            "logo",
            "logo_url",
            "address",
            "phone",
            "email",
            "website",
            "date_format",
            "time_zone",
            "academic_year_start_month",
            "academic_year_start_day",
            "about_description",
            "app_purpose",
            "app_version",
            "developer_info",
            "support_contact",
            "updated_at",
        ]

    def get_logo_url(self, obj):
        if obj.logo:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.logo.url)
            return obj.logo.url
        return None


class ReportSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportSettings
        fields = [
            "report_header",
            "report_footer",
            "signature_left_label",
            "signature_center_label",
            "signature_right_label",
            "default_paper_size",
            "default_orientation",
            "include_logo",
            "updated_at",
        ]


class UserTablePreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserTablePreference
        fields = ["table_key", "visible_columns", "column_widths", "page_size", "density", "updated_at"]


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_username",
            "action",
            "resource_type",
            "resource_id",
            "outcome",
            "details",
            "ip_address",
            "created_at",
        ]


class BackupMetadataSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)

    class Meta:
        model = BackupMetadata
        fields = [
            "id",
            "filename",
            "file_size_bytes",
            "record_counts",
            "checksum_sha256",
            "created_by_username",
            "status",
            "notes",
            "created_at",
        ]


class AutoTriggerConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = AutoTriggerConfig
        fields = ["module_enabled", "status_label", "description", "planned_triggers", "updated_at"]
