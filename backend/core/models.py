import unicodedata
from django.conf import settings
from django.db import models


def ascii_fold_location(text: str) -> str:
    """Return lowercase ASCII-folded text for accent-insensitive location search."""
    if not text:
        return ""
    norm = unicodedata.normalize("NFKD", str(text))
    return "".join(ch for ch in norm if not unicodedata.combining(ch)).strip().lower()


class Department(models.Model):
    name = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    priority = models.PositiveIntegerField(default=50, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class DepartmentUnit(models.Model):
    unit_code = models.CharField(max_length=32, unique=True, db_index=True)
    unit_name = models.CharField(max_length=120)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="units")
    unit_head = models.CharField(max_length=150, blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)
    effective_date = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["department__display_order", "display_order", "unit_name"]
        unique_together = [("department", "unit_name")]

    def __str__(self) -> str:
        return f"{self.department.name} - {self.unit_name}"


class Designation(models.Model):
    title = models.CharField(max_length=120, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    priority = models.PositiveIntegerField(default=50, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "title"]

    def __str__(self) -> str:
        return self.title


class Course(models.Model):
    name = models.CharField(max_length=150)
    code = models.CharField(max_length=30, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="courses")
    duration_years = models.PositiveSmallIntegerField(default=3)
    description = models.TextField(blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    priority = models.PositiveIntegerField(default=50, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        unique_together = [("name", "department")]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class AcademicYear(models.Model):
    label = models.CharField(max_length=20, unique=True)  # e.g. 2025-2026
    start_date = models.DateField()
    end_date = models.DateField()
    description = models.TextField(blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    is_current = models.BooleanField(default=False, db_index=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "-start_date"]

    def __str__(self) -> str:
        return self.label


class InstitutionSettings(models.Model):
    institution_name = models.CharField(
        max_length=200,
        default="VMCH",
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
    app_version = models.CharField(max_length=20, default="1.5.0")
    developer_info = models.CharField(
        max_length=200,
        default="NOVEA — Developed by Martin",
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


class MasterItem(models.Model):
    class Category(models.TextChoices):
        QUALIFICATION = "qualification", "Qualification"
        SPECIALIZATION = "specialization", "Specialization"
        EMPLOYEE_CATEGORY = "employee_category", "Employee Category"
        TEACHING_CATEGORY = "teaching_category", "Teaching / Non-Teaching Category"
        EMPLOYMENT_TYPE = "employment_type", "Employment Type"
        APPOINTMENT_TYPE = "appointment_type", "Appointment Type"
        BATCH = "batch", "Batch"
        UNIVERSITY = "university", "University"
        MEDICAL_COUNCIL = "medical_council", "Medical Council"
        REGISTRATION_TYPE = "registration_type", "Registration Type"
        DOCUMENT_TYPE = "document_type", "Document Type"
        EXPERIENCE_CATEGORY = "experience_category", "Experience Category"
        INSTITUTION = "institution", "Institution"
        RECRUITMENT_JOB_CATEGORY = "recruitment_job_category", "Recruitment Job Category"
        INTERVIEW_TYPE = "interview_type", "Interview Type"
        INTERVIEW_PANEL = "interview_panel", "Interview Panel"
        LANGUAGE = "language", "Language"
        PROFESSION = "profession", "Profession"
        RELATIONSHIP = "relationship", "Relationship"

    category = models.CharField(max_length=50, choices=Category.choices, db_index=True)
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    display_order = models.PositiveIntegerField(default=0)
    priority = models.PositiveIntegerField(default=50, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["category", "display_order", "name"]
        unique_together = [("category", "code"), ("category", "name")]
        indexes = [
            models.Index(fields=["category", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.get_category_display()}: {self.name} ({self.code})"


class DeveloperConfig(models.Model):
    CONFIG_DEFAULTS = {
        "employee_id_config": {
            "display_name": "Employee ID Configuration",
            "description": "Controls automatic Employee ID prefix, zero-padding, separator, and auto-generation.",
            "config": {"prefix": "EMP", "padding": 4, "separator": "", "auto_generate": True},
        },
        "application_id_config": {
            "display_name": "Application ID Configuration",
            "description": "Controls automatic Application Reference Number prefix, padding, and year format.",
            "config": {"prefix": "VMCH-APP", "padding": 4, "include_year": True},
        },
        "form_field_config": {
            "display_name": "Form Field Configuration",
            "description": "Configure which optional Employee fields are required during creation.",
            "config": {
                "employee_required_fields": [
                    "full_name",
                    "date_of_birth",
                    "department",
                    "designation",
                    "date_of_joining",
                ],
                "configurable_optional_fields": [
                    "gender",
                    "contact_number",
                    "email",
                    "address",
                    "qualification",
                    "employee_category",
                    "employment_type",
                ],
            },
        },
        "recruitment_config": {
            "display_name": "Recruitment Configuration",
            "description": "Controls public recruitment portal URL, retention days, and public apply availability.",
            "config": {
                "application_base_url": "https://vmch.vercel.app/apply",
                "applicant_retention_days": 365,
                "public_apply_enabled": True,
            },
        },
        "report_config": {
            "display_name": "Report Configuration",
            "description": "Controls default A4 report header, footer, orientation, and signatory labels.",
            "config": {
                "default_paper_size": "A4",
                "default_orientation": "portrait",
                "include_logo": True,
            },
        },
    }

    key = models.CharField(max_length=64, unique=True, db_index=True)
    display_name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default="")
    config = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]

    @classmethod
    def get_config(cls, key: str) -> dict:
        obj = cls.objects.filter(key=key).first()
        if obj and isinstance(obj.config, dict):
            return obj.config
        return dict(cls.CONFIG_DEFAULTS.get(key, {}).get("config", {}))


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


class CountryMaster(models.Model):
    code = models.CharField(max_length=8, unique=True, db_index=True)  # ISO-3166 alpha-2 e.g. IN
    iso3 = models.CharField(max_length=8, blank=True, default="")
    geoname_id = models.PositiveBigIntegerField(unique=True, null=True, blank=True)
    name = models.CharField(max_length=150, db_index=True)
    local_name = models.CharField(max_length=150, blank=True, default="")
    search_name = models.CharField(max_length=150, db_index=True, blank=True, default="")
    has_districts = models.BooleanField(default=True)
    source = models.CharField(max_length=40, default="geonames")
    source_version = models.CharField(max_length=40, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs):
        self.search_name = ascii_fold_location(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class StateMaster(models.Model):
    country = models.ForeignKey(CountryMaster, on_delete=models.CASCADE, related_name="states")
    code = models.CharField(max_length=32, db_index=True)
    full_code = models.CharField(max_length=64, unique=True, db_index=True)  # e.g. IN.22
    geoname_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    name = models.CharField(max_length=180, db_index=True)
    local_name = models.CharField(max_length=180, blank=True, default="")
    search_name = models.CharField(max_length=180, db_index=True, blank=True, default="")
    location_type = models.CharField(max_length=40, default="State")
    source = models.CharField(max_length=40, default="geonames")
    source_version = models.CharField(max_length=40, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["country", "is_active", "name"]),
        ]

    def save(self, *args, **kwargs):
        self.search_name = ascii_fold_location(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.country.code})"


class DistrictMaster(models.Model):
    country = models.ForeignKey(CountryMaster, on_delete=models.CASCADE, related_name="districts")
    state = models.ForeignKey(StateMaster, on_delete=models.CASCADE, null=True, blank=True, related_name="districts")
    code = models.CharField(max_length=40, db_index=True)
    full_code = models.CharField(max_length=96, unique=True, db_index=True)  # e.g. IN.22.637
    geoname_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    name = models.CharField(max_length=180, db_index=True)
    local_name = models.CharField(max_length=180, blank=True, default="")
    search_name = models.CharField(max_length=180, db_index=True, blank=True, default="")
    location_type = models.CharField(max_length=40, default="District")
    source = models.CharField(max_length=40, default="geonames")
    source_version = models.CharField(max_length=40, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["state", "is_active", "name"]),
            models.Index(fields=["country", "is_active", "name"]),
        ]

    def save(self, *args, **kwargs):
        self.search_name = ascii_fold_location(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.full_code})"


class LocationMaster(models.Model):
    country = models.ForeignKey(CountryMaster, on_delete=models.CASCADE, related_name="locations")
    state = models.ForeignKey(StateMaster, on_delete=models.CASCADE, null=True, blank=True, related_name="locations")
    district = models.ForeignKey(DistrictMaster, on_delete=models.CASCADE, null=True, blank=True, related_name="locations")
    settlement_code = models.CharField(max_length=64, unique=True, db_index=True)
    geoname_id = models.PositiveBigIntegerField(unique=True, null=True, blank=True)
    name = models.CharField(max_length=200, db_index=True)
    local_name = models.CharField(max_length=200, blank=True, default="")
    search_name = models.CharField(max_length=200, db_index=True, blank=True, default="")
    location_type = models.CharField(max_length=40, default="City")  # City / Town / Village / Locality
    population = models.BigIntegerField(default=0)
    source = models.CharField(max_length=40, default="geonames")
    source_version = models.CharField(max_length=40, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["name"]
        indexes = [
            models.Index(fields=["district", "is_active", "name"]),
            models.Index(fields=["state", "is_active", "name"]),
            models.Index(fields=["country", "is_active", "name"]),
            models.Index(fields=["state", "is_active", "search_name"]),
            models.Index(fields=["country", "is_active", "search_name"]),
        ]

    def save(self, *args, **kwargs):
        self.search_name = ascii_fold_location(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.settlement_code})"


class InstitutionMaster(models.Model):
    institution_id = models.CharField(max_length=64, unique=True, db_index=True)
    official_name = models.CharField(max_length=255, db_index=True)
    alternate_names = models.CharField(max_length=255, blank=True, default="")
    institution_type = models.CharField(max_length=64, db_index=True, default="Medical College")
    is_medical = models.BooleanField(default=True, db_index=True)
    ownership_type = models.CharField(max_length=40, blank=True, default="Private")
    country = models.CharField(max_length=120, default="India")
    state = models.CharField(max_length=150, blank=True, default="", db_index=True)
    district = models.CharField(max_length=150, blank=True, default="")
    city = models.CharField(max_length=150, blank=True, default="")
    affiliated_university = models.CharField(max_length=255, blank=True, default="")
    source_identifier = models.CharField(max_length=80, blank=True, default="NMC/UGC")
    source_url = models.URLField(blank=True, default="")
    last_updated_date = models.DateField(auto_now=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["official_name"]
        indexes = [
            models.Index(fields=["institution_type", "is_active", "official_name"]),
            models.Index(fields=["state", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"{self.official_name} ({self.institution_id})"


class ProposedInstitution(models.Model):
    proposed_name = models.CharField(max_length=255)
    institution_type = models.CharField(max_length=64, blank=True, default="Other")
    city = models.CharField(max_length=150, blank=True, default="")
    state = models.CharField(max_length=150, blank=True, default="")
    country = models.CharField(max_length=120, blank=True, default="India")
    submitted_via = models.CharField(max_length=40, default="public_apply")
    status = models.CharField(max_length=30, default="Pending Review")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
