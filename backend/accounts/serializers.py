from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import (
    FieldPermission,
    PermissionChangeHistory,
    SecurityRole,
    User,
    UserDepartmentScope,
    UserSessionRecord,
)


class SecurityRoleSerializer(serializers.ModelSerializer):
    assigned_users_count = serializers.IntegerField(source="users.count", read_only=True)

    class Meta:
        model = SecurityRole
        fields = [
            "id",
            "code",
            "name",
            "description",
            "base_legacy_role",
            "is_system",
            "is_active",
            "assigned_users_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_system", "created_at", "updated_at"]


class UserSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    security_role_name = serializers.CharField(source="security_role.name", read_only=True, default="")
    security_role_code = serializers.CharField(source="security_role.code", read_only=True, default="")
    linked_employee_code = serializers.CharField(source="linked_employee.employee_id", read_only=True, default="")
    active_sessions_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "mobile_number",
            "role",
            "role_display",
            "security_role",
            "security_role_name",
            "security_role_code",
            "linked_employee",
            "linked_employee_code",
            "department_name",
            "can_manage_security",
            "can_view_sensitive_declarations",
            "can_admin_recruitment",
            "can_screen_applications",
            "can_evaluate_interviews",
            "can_verify_onboarding",
            "can_convert_applicants",
            "can_manage_developer_masters",
            "can_view_faculty_reports",
            "can_export_faculty_reports",
            "can_print_faculty_reports",
            "can_view_report_sensitive_ids",
            "can_manage_attendance",
            "can_verify_attendance",
            "can_verify_nmc_teq",
            "can_manage_report_templates",
            "must_change_password",
            "account_expires_at",
            "failed_login_attempts",
            "locked_until",
            "is_active",
            "last_login",
            "active_sessions_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "last_login", "created_at", "updated_at"]

    def get_active_sessions_count(self, obj) -> int:
        return obj.session_records.filter(is_revoked=False).count()


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, style={"input_type": "password"})

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "full_name", "mobile_number", "role", "security_role",
            "linked_employee", "department_name", "can_manage_security",
            "can_view_sensitive_declarations", "can_admin_recruitment", "can_screen_applications",
            "can_evaluate_interviews", "can_verify_onboarding", "can_convert_applicants",
            "can_manage_developer_masters", "can_view_faculty_reports", "can_export_faculty_reports",
            "can_print_faculty_reports", "can_view_report_sensitive_ids", "can_manage_attendance",
            "can_verify_attendance", "can_verify_nmc_teq", "can_manage_report_templates",
            "must_change_password", "account_expires_at",
            "is_active", "password",
        ]

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "email", "full_name", "mobile_number", "role", "security_role",
            "linked_employee", "department_name", "can_manage_security",
            "can_view_sensitive_declarations", "can_admin_recruitment", "can_screen_applications",
            "can_evaluate_interviews", "can_verify_onboarding", "can_convert_applicants",
            "can_manage_developer_masters", "can_view_faculty_reports", "can_export_faculty_reports",
            "can_print_faculty_reports", "can_view_report_sensitive_ids", "can_manage_attendance",
            "can_verify_attendance", "can_verify_nmc_teq", "can_manage_report_templates",
            "must_change_password", "account_expires_at",
            "is_active",
        ]


class PasswordResetByAdminSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class ChangeOwnPasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value):
        validate_password(value)
        return value


class UserSessionRecordSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    role_name = serializers.CharField(source="user.get_role_display", read_only=True)

    class Meta:
        model = UserSessionRecord
        fields = [
            "id",
            "user",
            "username",
            "full_name",
            "role_name",
            "session_label",
            "device_info",
            "ip_address",
            "login_at",
            "last_activity_at",
            "is_revoked",
        ]


class PermissionChangeHistorySerializer(serializers.ModelSerializer):
    performed_by_username = serializers.CharField(source="performed_by.username", read_only=True, default="")
    affected_username = serializers.CharField(source="affected_user.username", read_only=True, default="")
    affected_role_name = serializers.CharField(source="affected_role.name", read_only=True, default="")

    class Meta:
        model = PermissionChangeHistory
        fields = [
            "id",
            "performed_by_username",
            "affected_username",
            "affected_role_name",
            "module_key",
            "action",
            "previous_value",
            "new_value",
            "reason",
            "created_at",
        ]


class UserDepartmentScopeSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserDepartmentScope
        fields = ["scope_mode", "department_ids", "unit_ids", "updated_at"]


class FieldPermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FieldPermission
        fields = [
            "id", "role", "user", "entity_type", "field_key",
            "can_view", "can_edit", "can_view_full", "can_export", "can_print", "visibility_level",
        ]
