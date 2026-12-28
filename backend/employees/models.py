from django.conf import settings
from django.db import models
from core.models import Department, Designation


class Employee(models.Model):
    class Gender(models.TextChoices):
        MALE = "Male", "Male"
        FEMALE = "Female", "Female"
        OTHER = "Other", "Other"

    class Category(models.TextChoices):
        TEACHING = "Teaching", "Teaching"
        NON_TEACHING = "Non-Teaching", "Non-Teaching"
        TECHNICAL = "Technical", "Technical"
        ADMINISTRATIVE = "Administrative", "Administrative"
        SUPPORT = "Support", "Support"

    class EmploymentType(models.TextChoices):
        PERMANENT = "Permanent", "Permanent"
        CONTRACTUAL = "Contractual", "Contractual"
        VISITING = "Visiting", "Visiting"
        PROBATION = "Probation", "Probation"
        TEMPORARY = "Temporary", "Temporary"

    class EmploymentStatus(models.TextChoices):
        DRAFT = "Draft", "Draft"
        ACTIVE = "Active", "Active"
        INACTIVE = "Inactive", "Inactive"
        ON_LEAVE = "On Leave", "On Leave"
        RESIGNED = "Resigned", "Resigned"
        RETIRED = "Retired", "Retired"
        ARCHIVED = "Archived", "Archived"

    employee_id = models.CharField(max_length=32, unique=True, db_index=True)
    full_name = models.CharField(max_length=150, db_index=True)
    date_of_birth = models.DateField()
    gender = models.CharField(max_length=16, choices=Gender.choices, blank=True, default="")
    contact_number = models.CharField(max_length=20, blank=True, default="")
    email = models.EmailField(unique=True, null=True, blank=True)
    address = models.TextField(blank=True, default="")

    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="employees"
    )
    designation = models.ForeignKey(
        Designation, on_delete=models.PROTECT, related_name="employees"
    )
    employee_category = models.CharField(
        max_length=60, default=Category.TEACHING, blank=True
    )
    date_of_joining = models.DateField(db_index=True)
    employment_end_date = models.DateField(null=True, blank=True)
    employment_type = models.CharField(
        max_length=60, default=EmploymentType.PERMANENT, blank=True
    )
    employment_status = models.CharField(
        max_length=30,
        choices=EmploymentStatus.choices,
        default=EmploymentStatus.ACTIVE,
        db_index=True,
    )
    qualification = models.CharField(max_length=200, blank=True, default="")
    experience_years = models.DecimalField(max_digits=4, decimal_places=1, default=0)
    remarks = models.TextField(blank=True, default="")
    extra_fields = models.JSONField(default=dict, blank=True)

    is_archived = models.BooleanField(default=False, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="employees_created",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="employees_updated",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "employee_id"]
        indexes = [
            models.Index(fields=["is_archived", "employment_status"]),
            models.Index(fields=["department", "employment_status"]),
            models.Index(fields=["date_of_joining"]),
        ]

    def __str__(self) -> str:
        return f"{self.employee_id} - {self.full_name}"
