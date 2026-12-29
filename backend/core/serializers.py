from rest_framework import serializers
from .models import (
    AcademicYear,
    AuditLog,
    AutoTriggerConfig,
    BackupMetadata,
    Course,
    Department,
    DepartmentUnit,
    Designation,
    DeveloperConfig,
    InstitutionSettings,
    MasterItem,
    ReportSettings,
    UserTablePreference,
)


class DepartmentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = Department
        fields = [
            "id", "name", "code", "description", "display_order", "is_active",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]


class DepartmentUnitSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = DepartmentUnit
        fields = [
            "id", "unit_code", "unit_name", "department", "department_name",
            "unit_head", "display_order", "is_active", "effective_date",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]


class DesignationSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = Designation
        fields = [
            "id", "title", "code", "description", "display_order", "priority", "is_active",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]


class CourseSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = Course
        fields = [
            "id", "name", "code", "department", "department_name", "duration_years",
            "description", "display_order", "is_active",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]


class AcademicYearSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = AcademicYear
        fields = [
            "id", "label", "start_date", "end_date", "description", "display_order",
            "is_current", "is_active",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]


class MasterItemSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = MasterItem
        fields = [
            "id", "category", "category_display", "code", "name", "description",
            "display_order", "is_active", "metadata",
            "created_by", "created_by_name", "updated_by", "updated_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_by", "updated_by", "created_at", "updated_at"]

    def validate(self, attrs):
        category = attrs.get("category", getattr(self.instance, "category", None))
        code = (attrs.get("code", getattr(self.instance, "code", "")) or "").strip()
        name = (attrs.get("name", getattr(self.instance, "name", "")) or "").strip()
        if not code:
            raise serializers.ValidationError({"code": "Code is required."})
        if not name:
            raise serializers.ValidationError({"name": "Display name is required."})
        attrs["code"] = code
        attrs["name"] = name

        qs = MasterItem.objects.filter(category=category)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.filter(code__iexact=code).exists():
            raise serializers.ValidationError({"code": f"Code '{code}' already exists in this master."})
        if qs.filter(name__iexact=name).exists():
            raise serializers.ValidationError({"name": f"Name '{name}' already exists in this master."})
        return attrs


class DeveloperConfigSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.CharField(source="updated_by.full_name", read_only=True, default="")

    class Meta:
        model = DeveloperConfig
        fields = [
            "id", "key", "display_name", "description", "config", "is_active",
            "updated_by", "updated_by_name", "created_at", "updated_at",
        ]
        read_only_fields = ["key", "updated_by", "created_at", "updated_at"]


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
