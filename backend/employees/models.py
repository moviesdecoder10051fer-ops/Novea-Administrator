from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils.deconstruct import deconstructible
from core.models import Department, DepartmentUnit, Designation


@deconstructible
class PrivateEmployeeDocStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=str(settings.BASE_DIR / "private_employee_docs"))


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
    salutation = models.CharField(max_length=20, blank=True, default="")
    first_name = models.CharField(max_length=100, blank=True, default="")
    last_name = models.CharField(max_length=100, blank=True, default="")
    full_name = models.CharField(max_length=150, db_index=True)
    guardian_name = models.CharField(max_length=150, blank=True, default="")
    guardian_relationship = models.CharField(max_length=80, blank=True, default="")
    mother_tongue = models.CharField(max_length=100, blank=True, default="")
    languages_known = models.JSONField(default=list, blank=True)
    profession = models.CharField(max_length=120, blank=True, default="")
    date_of_birth = models.DateField()
    gender = models.CharField(max_length=16, choices=Gender.choices, blank=True, default="")
    contact_number = models.CharField(max_length=20, blank=True, default="")
    email = models.EmailField(unique=True, null=True, blank=True)
    address = models.TextField(blank=True, default="")

    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="employees"
    )
    unit = models.ForeignKey(
        DepartmentUnit, on_delete=models.SET_NULL, null=True, blank=True, related_name="employees"
    )
    designation = models.ForeignKey(
        Designation, on_delete=models.PROTECT, related_name="employees"
    )
    employee_category = models.CharField(
        max_length=60, default=Category.TEACHING, blank=True
    )
    faculty_category = models.CharField(max_length=60, blank=True, default="")
    nature_of_employment = models.CharField(max_length=60, blank=True, default="")
    full_part_time = models.CharField(max_length=30, blank=True, default="Full-Time")
    is_teaching = models.BooleanField(default=True)
    date_of_joining = models.DateField(db_index=True)
    current_position_joining_date = models.DateField(null=True, blank=True)
    employment_end_date = models.DateField(null=True, blank=True)
    relieving_date = models.DateField(null=True, blank=True)
    retirement_date = models.DateField(null=True, blank=True)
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
    specialization = models.CharField(max_length=150, blank=True, default="")
    medical_council_name = models.CharField(max_length=200, blank=True, default="")
    medical_council_reg_no = models.CharField(max_length=100, blank=True, default="")
    registration_date = models.DateField(null=True, blank=True)
    registration_validity = models.DateField(null=True, blank=True)
    nmc_teq_status = models.CharField(max_length=30, default="Pending Verification", blank=True)
    nmc_teq_verified_date = models.DateField(null=True, blank=True)
    nmc_teq_verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    nmc_teq_remarks = models.TextField(blank=True, default="")
    nmc_teq_evidence = models.TextField(blank=True, default="")
    report_eligible = models.BooleanField(default=True)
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


class EmployeePromotionHistory(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="promotion_history")
    previous_designation = models.ForeignKey(
        Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    new_designation = models.ForeignKey(
        Designation, on_delete=models.PROTECT, related_name="+"
    )
    previous_department = models.ForeignKey(
        Department, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    new_department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="+"
    )
    previous_unit = models.ForeignKey(
        DepartmentUnit, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    new_unit = models.ForeignKey(
        DepartmentUnit, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    effective_date = models.DateField(db_index=True)
    end_date = models.DateField(null=True, blank=True)
    order_number = models.CharField(max_length=100, blank=True, default="")
    remarks = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-effective_date", "-id"]


class EmployeeAttendance(models.Model):
    class VerificationStatus(models.TextChoices):
        PENDING = "Pending", "Pending"
        VERIFIED = "Verified", "Verified"
        REJECTED = "Rejected", "Rejected"

    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="attendance_records")
    department = models.ForeignKey(Department, on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    unit = models.ForeignKey(DepartmentUnit, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    month = models.PositiveSmallIntegerField(null=True, blank=True)  # 1-12 or null for annual
    year = models.PositiveSmallIntegerField(db_index=True)
    eligible_working_days = models.PositiveIntegerField(default=0)
    present_days = models.PositiveIntegerField(default=0)
    approved_leave_days = models.PositiveIntegerField(default=0)
    absent_days = models.PositiveIntegerField(default=0)
    verification_status = models.CharField(
        max_length=30, choices=VerificationStatus.choices, default=VerificationStatus.PENDING
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-year", "-month", "employee__employee_id"]
        unique_together = [("employee", "year", "month")]

    @property
    def attendance_percentage(self) -> float | None:
        if not self.eligible_working_days:
            return None
        return round((self.present_days / self.eligible_working_days) * 100, 1)

    @property
    def display_summary(self) -> str:
        if not self.eligible_working_days:
            return ""
        pct = round((self.present_days / self.eligible_working_days) * 100)
        return f"{self.present_days} ({pct}%)"


class EmployeeRegistrationDraft(models.Model):
    class Status(models.TextChoices):
        DRAFT = "Draft", "Draft"
        SUBMITTED = "Submitted", "Submitted"
        DISCARDED = "Discarded", "Discarded"

    draft_ref = models.CharField(max_length=32, unique=True, db_index=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="employee_drafts"
    )
    target_employee = models.ForeignKey(
        Employee, on_delete=models.SET_NULL, null=True, blank=True, related_name="registration_drafts"
    )
    source_application = models.ForeignKey(
        "recruitment.Application",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="employee_drafts",
    )
    current_step = models.PositiveSmallIntegerField(default=1)
    payload = models.JSONField(default=dict, blank=True)
    reviewed_confirmed = models.BooleanField(default=False)
    verification_snapshot_hash = models.CharField(max_length=64, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.draft_ref} ({self.status})"


class EmployeeDocument(models.Model):
    class VerificationStatus(models.TextChoices):
        UPLOADED = "Uploaded", "Uploaded"
        VERIFIED = "Verified", "Verified"
        REJECTED = "Rejected", "Rejected"

    employee = models.ForeignKey(
        Employee, on_delete=models.CASCADE, null=True, blank=True, related_name="documents"
    )
    draft = models.ForeignKey(
        EmployeeRegistrationDraft,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="documents",
    )
    category = models.CharField(max_length=64, db_index=True)
    document_name = models.CharField(max_length=150)
    requirement = models.CharField(max_length=20, default="Optional")
    file = models.FileField(storage=PrivateEmployeeDocStorage(), upload_to="uploads/%Y/%m/")
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100, blank=True, default="")
    file_size = models.PositiveIntegerField(default=0)
    verification_status = models.CharField(
        max_length=20, choices=VerificationStatus.choices, default=VerificationStatus.UPLOADED
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_remarks = models.TextField(blank=True, default="")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["category", "-uploaded_at"]

    def __str__(self) -> str:
        return f"{self.document_name} ({self.verification_status})"
