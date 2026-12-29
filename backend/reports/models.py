from django.conf import settings
from django.db import models


class ExportHistory(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="export_history",
    )
    module = models.CharField(max_length=40, db_index=True)
    export_format = models.CharField(max_length=10)  # xlsx, pdf, csv
    scope = models.CharField(max_length=20)  # all, filtered, selected, page
    record_count = models.PositiveIntegerField(default=0)
    file_name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class DocumentTemplate(models.Model):
    """Reusable template registry for future approved joining forms, certificates, and mark sheets."""

    TEMPLATE_TYPES = [
        ("joining_form", "Joining Form"),
        ("certificate", "Certificate"),
        ("mark_sheet", "Mark Sheet"),
        ("report", "Administrative Report"),
    ]
    MODULE_CHOICES = [
        ("employees", "Employees"),
        ("students", "PG Students"),
    ]

    name = models.CharField(max_length=150, unique=True)
    template_type = models.CharField(max_length=30, choices=TEMPLATE_TYPES)
    module = models.CharField(max_length=20, choices=MODULE_CHOICES)
    description = models.TextField(blank=True, default="")
    placeholders = models.JSONField(default=list, blank=True)
    is_approved = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["module", "name"]


class FacultyReportTemplateConfig(models.Model):
    REPORT_KEYS = [
        ("unit_wise", "Unit-wise Faculty and Senior Resident Details"),
        ("nmc_faculty", "Full-Time Faculty List as per NMC"),
        ("annexure_a", "Annexure A - NMC TEQ"),
    ]
    report_key = models.CharField(max_length=40, unique=True, choices=REPORT_KEYS)
    institution_heading = models.CharField(max_length=255, blank=True, default="")
    report_heading = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)
    font_size = models.PositiveSmallIntegerField(default=10)
    row_height = models.PositiveSmallIntegerField(default=31)
    margin_mm = models.PositiveSmallIntegerField(default=10)
    default_period = models.CharField(max_length=60, blank=True, default="")
    required_fields = models.JSONField(default=list, blank=True)
    column_widths = models.JSONField(default=dict, blank=True)
    version = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def ensure_defaults(cls):
        defaults = {
            "unit_wise": {
                "institution_heading": "",
                "report_heading": "Unit-wise faculty and Senior Resident details:",
                "font_size": 10,
                "row_height": 31,
                "required_fields": ["designation", "full_name", "date_of_joining", "contact_number", "email"],
            },
            "nmc_faculty": {
                "institution_heading": "VINAYAKA MISSIONS MEDICAL COLLEGE - KARAIKAL",
                "report_heading": "LIST OF FULLTIME FACULTIES WORKING AS PER NMC",
                "font_size": 10,
                "row_height": 56,
                "required_fields": ["full_name", "aebas_id", "medical_council_reg_no", "qualification", "department", "designation", "nature_of_employment"],
            },
            "annexure_a": {
                "institution_heading": "",
                "report_heading": "ANNEXURE - A",
                "font_size": 10,
                "row_height": 16,
                "required_fields": ["full_name", "designation", "aebas_id", "date_of_joining", "nmc_teq_status"],
            },
        }
        for key, vals in defaults.items():
            cls.objects.get_or_create(report_key=key, defaults=vals)


class ReportGenerationHistory(models.Model):
    reference_number = models.CharField(max_length=40, unique=True, db_index=True)
    report_key = models.CharField(max_length=40, db_index=True)
    report_name = models.CharField(max_length=150)
    department_name = models.CharField(max_length=150, blank=True, default="")
    unit_name = models.CharField(max_length=120, blank=True, default="")
    reporting_period = models.CharField(max_length=80, blank=True, default="")
    generated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="report_history"
    )
    employee_count = models.PositiveIntegerField(default=0)
    export_format = models.CharField(max_length=20, default="preview")  # preview, xlsx, pdf, print, all_three
    is_draft = models.BooleanField(default=False)
    filters_snapshot = models.JSONField(default=dict, blank=True)
    employee_ids = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
