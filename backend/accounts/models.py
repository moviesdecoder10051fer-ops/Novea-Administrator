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
