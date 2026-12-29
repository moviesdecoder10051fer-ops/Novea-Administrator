from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import User


class UserSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "role",
            "role_display",
            "department_name",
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
            "is_active",
            "last_login",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "last_login", "created_at", "updated_at"]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, style={"input_type": "password"})

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "full_name", "role", "department_name",
            "can_view_sensitive_declarations", "can_admin_recruitment", "can_screen_applications",
            "can_evaluate_interviews", "can_verify_onboarding", "can_convert_applicants",
            "can_manage_developer_masters", "can_view_faculty_reports", "can_export_faculty_reports",
            "can_print_faculty_reports", "can_view_report_sensitive_ids", "can_manage_attendance",
            "can_verify_attendance", "can_verify_nmc_teq", "can_manage_report_templates",
            "must_change_password",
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
            "email", "full_name", "role", "department_name",
            "can_view_sensitive_declarations", "can_admin_recruitment", "can_screen_applications",
            "can_evaluate_interviews", "can_verify_onboarding", "can_convert_applicants",
            "can_manage_developer_masters", "can_view_faculty_reports", "can_export_faculty_reports",
            "can_print_faculty_reports", "can_view_report_sensitive_ids", "can_manage_attendance",
            "can_verify_attendance", "can_verify_nmc_teq", "can_manage_report_templates",
            "must_change_password",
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
