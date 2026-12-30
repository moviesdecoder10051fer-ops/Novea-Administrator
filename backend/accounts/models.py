from django.contrib.auth.models import AbstractUser
from django.db import models


class SecurityRole(models.Model):
    code = models.CharField(max_length=50, unique=True, db_index=True)
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True, default="")
    base_legacy_role = models.CharField(max_length=20, default="viewer")
    is_system = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMINISTRATOR = "admin", "Administrator"
        DATA_ENTRY_OPERATOR = "operator", "Data Entry Operator"
        VIEWER = "viewer", "Viewer"

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    mobile_number = models.CharField(max_length=20, blank=True, default="")
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.VIEWER,
        db_index=True,
    )
    security_role = models.ForeignKey(
        SecurityRole,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="users",
    )
    linked_employee = models.OneToOneField(
        "employees.Employee",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="login_account",
    )
    department_name = models.CharField(max_length=120, blank=True, default="")
    can_manage_security = models.BooleanField(default=False)
    can_view_sensitive_declarations = models.BooleanField(default=False)
    can_admin_recruitment = models.BooleanField(default=False)
    can_screen_applications = models.BooleanField(default=False)
    can_evaluate_interviews = models.BooleanField(default=False)
    can_verify_onboarding = models.BooleanField(default=False)
    can_convert_applicants = models.BooleanField(default=False)
    can_manage_developer_masters = models.BooleanField(default=False)
    can_view_faculty_reports = models.BooleanField(default=False)
    can_export_faculty_reports = models.BooleanField(default=False)
    can_print_faculty_reports = models.BooleanField(default=False)
    can_view_report_sensitive_ids = models.BooleanField(default=False)
    can_manage_attendance = models.BooleanField(default=False)
    can_verify_attendance = models.BooleanField(default=False)
    can_verify_nmc_teq = models.BooleanField(default=False)
    can_manage_report_templates = models.BooleanField(default=False)
    must_change_password = models.BooleanField(default=False)
    account_expires_at = models.DateTimeField(null=True, blank=True)
    failed_login_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    REQUIRED_FIELDS = ["email", "full_name"]

    class Meta:
        ordering = ["full_name", "username"]
        indexes = [
            models.Index(fields=["role", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.full_name or self.username} ({self.get_role_display()})"

    @property
    def is_admin_role(self) -> bool:
        return self.role == self.Role.ADMINISTRATOR or self.is_superuser

    @property
    def can_write_records(self) -> bool:
        return self.role in (self.Role.ADMINISTRATOR, self.Role.DATA_ENTRY_OPERATOR) or self.is_superuser

    @property
    def can_delete_records(self) -> bool:
        return self.role == self.Role.ADMINISTRATOR or self.is_superuser

    @property
    def can_archive_records(self) -> bool:
        return self.role in (self.Role.ADMINISTRATOR, self.Role.DATA_ENTRY_OPERATOR) or self.is_superuser

    @property
    def can_export_data(self) -> bool:
        return self.is_active

    @property
    def has_hr_admin(self) -> bool:
        return self.is_admin_role or self.can_admin_recruitment

    @property
    def has_hr_screening(self) -> bool:
        return self.is_admin_role or self.can_admin_recruitment or self.can_screen_applications

    @property
    def has_hr_evaluation(self) -> bool:
        return self.is_admin_role or self.can_admin_recruitment or self.can_evaluate_interviews

    @property
    def has_hr_onboarding(self) -> bool:
        return self.is_admin_role or self.can_admin_recruitment or self.can_verify_onboarding

    @property
    def has_hr_conversion(self) -> bool:
        return self.is_admin_role or self.can_admin_recruitment or self.can_convert_applicants

    @property
    def has_developer_access(self) -> bool:
        return bool(self.is_active and (self.can_manage_developer_masters or self.can_manage_security))

    @property
    def has_security_admin(self) -> bool:
        return bool(self.is_active and self.can_manage_security)

    @property
    def has_faculty_report_view(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_view_faculty_reports))

    @property
    def has_faculty_report_export(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_export_faculty_reports))

    @property
    def has_faculty_report_print(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_print_faculty_reports))

    @property
    def has_report_sensitive_access(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_view_report_sensitive_ids or self.can_view_sensitive_declarations))

    @property
    def has_attendance_manage(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_manage_attendance))

    @property
    def has_attendance_verify(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_verify_attendance))

    @property
    def has_nmc_teq_verify(self) -> bool:
        return bool(self.is_active and (self.is_admin_role or self.can_verify_nmc_teq))

    @property
    def has_report_template_manage(self) -> bool:
        return bool(self.is_active and (self.is_admin_role and self.can_manage_developer_masters or self.can_manage_report_templates))

    @property
    def has_any_hr_access(self) -> bool:
        return (
            self.has_hr_admin
            or self.has_hr_screening
            or self.has_hr_evaluation
            or self.has_hr_onboarding
            or self.has_hr_conversion
        )


class RolePermission(models.Model):
    role = models.ForeignKey(SecurityRole, on_delete=models.CASCADE, related_name="permissions")
    module_key = models.CharField(max_length=64, db_index=True)
    action_key = models.CharField(max_length=32, db_index=True)
    allowed = models.BooleanField(default=False)

    class Meta:
        unique_together = [("role", "module_key", "action_key")]


class UserPermissionOverride(models.Model):
    class Effect(models.TextChoices):
        INHERIT = "inherit", "Inherit Role"
        ALLOW = "allow", "Allow"
        DENY = "deny", "Deny"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="permission_overrides")
    module_key = models.CharField(max_length=64, db_index=True)
    action_key = models.CharField(max_length=32, db_index=True)
    effect = models.CharField(max_length=16, choices=Effect.choices, default=Effect.INHERIT)
    reason = models.CharField(max_length=255, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("user", "module_key", "action_key")]


class UserDepartmentScope(models.Model):
    class ScopeMode(models.TextChoices):
        ALL = "all", "All Permitted Records"
        ASSIGNED_DEPARTMENTS = "departments", "Assigned Departments"
        ASSIGNED_UNITS = "units", "Assigned Units"
        OWN_RECORD = "own_record", "Own Employee Record"
        ASSIGNED_RECRUITMENT = "assigned_recruitment", "Assigned Recruitment Applications"
        READONLY_ASSIGNED = "readonly_assigned", "Read-only Assigned Records"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="department_scope")
    scope_mode = models.CharField(max_length=32, choices=ScopeMode.choices, default=ScopeMode.ALL)
    department_ids = models.JSONField(default=list)
    unit_ids = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)


class FieldPermission(models.Model):
    class Visibility(models.TextChoices):
        HIDDEN = "hidden", "Hidden"
        MASKED = "masked", "Masked"
        FULL = "full", "Full access"

    role = models.ForeignKey(SecurityRole, null=True, blank=True, on_delete=models.CASCADE, related_name="field_permissions")
    user = models.ForeignKey(User, null=True, blank=True, on_delete=models.CASCADE, related_name="field_permissions")
    entity_type = models.CharField(max_length=32, default="employee", db_index=True)
    field_key = models.CharField(max_length=64, db_index=True)
    can_view = models.BooleanField(default=True)
    can_edit = models.BooleanField(default=True)
    can_view_full = models.BooleanField(default=False)
    can_export = models.BooleanField(default=False)
    can_print = models.BooleanField(default=False)
    visibility_level = models.CharField(max_length=16, choices=Visibility.choices, default=Visibility.FULL)

    class Meta:
        indexes = [models.Index(fields=["entity_type", "field_key"])]


class UserSessionRecord(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="session_records")
    session_key_hash = models.CharField(max_length=64, db_index=True)
    session_label = models.CharField(max_length=24, blank=True, default="")
    device_info = models.CharField(max_length=255, blank=True, default="")
    ip_address = models.CharField(max_length=64, blank=True, default="")
    login_at = models.DateTimeField(auto_now_add=True)
    last_activity_at = models.DateTimeField(auto_now=True)
    is_revoked = models.BooleanField(default=False, db_index=True)

    class Meta:
        ordering = ["-last_activity_at"]


class PermissionChangeHistory(models.Model):
    performed_by = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="performed_permission_changes"
    )
    affected_user = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="received_permission_changes"
    )
    affected_role = models.ForeignKey(
        SecurityRole, null=True, blank=True, on_delete=models.SET_NULL, related_name="permission_changes"
    )
    module_key = models.CharField(max_length=64, blank=True, default="")
    action = models.CharField(max_length=80, db_index=True)
    previous_value = models.TextField(blank=True, default="")
    new_value = models.TextField(blank=True, default="")
    reason = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
