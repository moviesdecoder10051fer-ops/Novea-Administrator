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
