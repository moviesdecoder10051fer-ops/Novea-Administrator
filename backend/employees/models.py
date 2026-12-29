from django.conf import settings
from django.db import models
from core.models import Department, DepartmentUnit, Designation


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
    full_name = models.CharField(max_length=150, db_index=True)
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
