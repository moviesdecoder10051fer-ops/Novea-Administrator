from django.conf import settings
from django.db import models


class Department(models.Model):
    name = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class Designation(models.Model):
    title = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["title"]

    def __str__(self) -> str:
        return self.title


class Course(models.Model):
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=30, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="courses")
    duration_years = models.PositiveSmallIntegerField(default=3)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        unique_together = [("name", "department")]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class AcademicYear(models.Model):
    label = models.CharField(max_length=20, unique=True)  # e.g. 2025-2026
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-start_date"]

    def __str__(self) -> str:
        return self.label


class InstitutionSettings(models.Model):
    institution_name = models.CharField(
        max_length=200,
        default="Vanguard Medical College & Hospital (Placeholder)",
    )
    short_name = models.CharField(max_length=30, default="VMCH")
    logo = models.ImageField(upload_to="institution/", null=True, blank=True)
    address = models.TextField(
        default="100 Institutional Campus Road, Academic District, City - 600001"
    )
    phone = models.CharField(max_length=40, default="+91-000-0000000")
    email = models.EmailField(default="admin@institution.example.org")
    website = models.URLField(blank=True, default="https://institution.example.org")
    date_format = models.CharField(max_length=20, default="YYYY-MM-DD")
    time_zone = models.CharField(max_length=64, default="Asia/Kolkata")
    academic_year_start_month = models.PositiveSmallIntegerField(default=6)
    academic_year_start_day = models.PositiveSmallIntegerField(default=1)
    about_description = models.TextField(
        default="Internal Administration & Automation System designed to centralize employee and postgraduate student records under the principle: Enter data once. Reuse it everywhere."
    )
    app_purpose = models.TextField(
        default="Streamline daily administrative workflows, eliminate duplicate manual entry, and generate standardized printable reports, Excel workbooks, and CSV exports."
    )
    app_version = models.CharField(max_length=20, default="1.0.0-phase1")
    developer_info = models.CharField(
        max_length=200,
        default="Internal Systems Engineering Team (Placeholder)",
    )
    support_contact = models.CharField(
        max_length=200,
        default="it-support@institution.example.org | Ext. 4001",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Institution Settings"
        verbose_name_plural = "Institution Settings"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class ReportSettings(models.Model):
    PAPER_CHOICES = [("A4", "A4")]
    ORIENTATION_CHOICES = [("portrait", "Portrait"), ("landscape", "Landscape")]

    report_header = models.CharField(
        max_length=255,
        default="INTERNAL ADMINISTRATIVE RECORD REPORT",
    )
    report_footer = models.CharField(
        max_length=255,
        default="Confidential — For Internal Institutional Use Only",
    )
    signature_left_label = models.CharField(max_length=100, default="Prepared By")
    signature_center_label = models.CharField(max_length=100, default="Verified By")
    signature_right_label = models.CharField(max_length=100, default="Authorized Signatory")
    default_paper_size = models.CharField(max_length=10, choices=PAPER_CHOICES, default="A4")
    default_orientation = models.CharField(
        max_length=15, choices=ORIENTATION_CHOICES, default="portrait"
    )
    include_logo = models.BooleanField(default=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class UserTablePreference(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="table_preferences",
    )
    table_key = models.CharField(max_length=50)  # 'employees' or 'pg_students'
    visible_columns = models.JSONField(default=list)
    column_widths = models.JSONField(default=dict)
    page_size = models.PositiveSmallIntegerField(default=20)
    density = models.CharField(max_length=20, default="comfortable")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("user", "table_key")]
        indexes = [
            models.Index(fields=["user", "table_key"]),
        ]


class AuditLog(models.Model):
    class Outcome(models.TextChoices):
        SUCCESS = "SUCCESS", "Success"
        FAILURE = "FAILURE", "Failure"
        DENIED = "DENIED", "Denied"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs",
    )
    actor_username = models.CharField(max_length=150, db_index=True)
    action = models.CharField(max_length=80, db_index=True)
    resource_type = models.CharField(max_length=60, db_index=True)
    resource_id = models.CharField(max_length=64, blank=True, default="")
    outcome = models.CharField(
        max_length=16, choices=Outcome.choices, default=Outcome.SUCCESS, db_index=True
    )
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["action", "created_at"]),
            models.Index(fields=["resource_type", "resource_id"]),
        ]


class BackupMetadata(models.Model):
    filename = models.CharField(max_length=255, unique=True)
    file_size_bytes = models.PositiveBigIntegerField(default=0)
    record_counts = models.JSONField(default=dict)
    checksum_sha256 = models.CharField(max_length=64)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    status = models.CharField(max_length=30, default="COMPLETED")
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class AutoTriggerConfig(models.Model):
    """Phase 1 intentionally disabled placeholder for future automation."""

    module_enabled = models.BooleanField(default=False)
    status_label = models.CharField(max_length=40, default="DISABLED_PHASE_1")
    description = models.TextField(
        default="Automated employee onboarding and trigger workflows are scheduled for Phase 2. All background jobs and auto-mutations are disabled in Phase 1."
    )
    planned_triggers = models.JSONField(
        default=list,
        blank=True,
    )
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def get_solo(cls):
        obj, created = cls.objects.get_or_create(pk=1)
        if created or not obj.planned_triggers:
            obj.module_enabled = False
            obj.status_label = "DISABLED_PHASE_1"
            obj.planned_triggers = [
                {
                    "key": "auto_create_employee_on_joining",
                    "name": "Auto-Create Employee Profile",
                    "description": "Automatically provision employee record upon approved appointment letter.",
                    "enabled": False,
                },
                {
                    "key": "auto_generate_pg_joining_packet",
                    "name": "PG Joining Document Packet",
                    "description": "Automatically generate joining form and ID card draft when PG student is confirmed.",
                    "enabled": False,
                },
                {
                    "key": "scheduled_monthly_summary",
                    "name": "Scheduled Monthly Admin Digest",
                    "description": "Generate monthly headcount and joining summary report for review.",
                    "enabled": False,
                },
            ]
            obj.save()
        return obj
