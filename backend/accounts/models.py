from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMINISTRATOR = "admin", "Administrator"
        DATA_ENTRY_OPERATOR = "operator", "Data Entry Operator"
        VIEWER = "viewer", "Viewer"

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.VIEWER,
        db_index=True,
    )
    department_name = models.CharField(max_length=120, blank=True, default="")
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
        return bool(self.is_active and self.can_manage_developer_masters)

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
