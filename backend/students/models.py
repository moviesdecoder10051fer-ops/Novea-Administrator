from django.conf import settings
from django.db import models
from core.models import AcademicYear, Course, Department


class PGStudent(models.Model):
    class Gender(models.TextChoices):
        MALE = "Male", "Male"
        FEMALE = "Female", "Female"
        OTHER = "Other", "Other"

    class AdmissionStatus(models.TextChoices):
        CONFIRMED = "Confirmed", "Confirmed"
        PROVISIONAL = "Provisional", "Provisional"
        PENDING = "Pending", "Pending"
        CANCELLED = "Cancelled", "Cancelled"

    class StudentStatus(models.TextChoices):
        ACTIVE = "Active", "Active"
        COMPLETED = "Completed", "Completed"
        DISCONTINUED = "Discontinued", "Discontinued"
        ON_LEAVE = "On Leave", "On Leave"
        ARCHIVED = "Archived", "Archived"

    class ProgressionException(models.TextChoices):
        NONE = "none", "None"
        LATE_ADMISSION = "late_admission", "Late Admission"
        ACADEMIC_INTERRUPTION = "academic_interruption", "Academic Interruption"
        REPEATED_YEAR = "repeated_year", "Repeated Year"
        DEFERRED_PROGRESSION = "deferred_progression", "Deferred Progression"
        TRANSFER = "transfer", "Transfer Student"

    student_id = models.CharField(max_length=32, unique=True, db_index=True)
    registration_number = models.CharField(max_length=50, unique=True, db_index=True)
    full_name = models.CharField(max_length=150, db_index=True)
    date_of_birth = models.DateField()
    gender = models.CharField(max_length=16, choices=Gender.choices)
    contact_number = models.CharField(max_length=20)
    email = models.EmailField(unique=True)
    address = models.TextField()

    academic_year = models.ForeignKey(
        AcademicYear, on_delete=models.PROTECT, related_name="pg_students"
    )
    admission_number = models.CharField(max_length=50, unique=True, db_index=True)
    course = models.ForeignKey(
        Course, on_delete=models.PROTECT, related_name="pg_students"
    )
    department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="pg_students"
    )
    specialization = models.CharField(max_length=150, blank=True, default="")
    batch_label = models.CharField(max_length=30, blank=True, default="")
    academic_start_date = models.DateField(null=True, blank=True)
    programme_duration_years = models.PositiveSmallIntegerField(null=True, blank=True)
    progression_exception = models.CharField(
        max_length=30,
        choices=ProgressionException.choices,
        default=ProgressionException.NONE,
    )
    progression_offset_years = models.SmallIntegerField(default=0)
    completion_confirmed = models.BooleanField(default=False)
    date_of_joining = models.DateField(db_index=True)
    previous_qualification = models.CharField(max_length=200)
    previous_institution = models.CharField(max_length=200)
    admission_status = models.CharField(
        max_length=20,
        choices=AdmissionStatus.choices,
        default=AdmissionStatus.CONFIRMED,
    )
    student_status = models.CharField(
        max_length=20,
        choices=StudentStatus.choices,
        default=StudentStatus.ACTIVE,
        db_index=True,
    )
    remarks = models.TextField(blank=True, default="")
    extra_fields = models.JSONField(default=dict, blank=True)

    is_archived = models.BooleanField(default=False, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students_created",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students_updated",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "student_id"]
        indexes = [
            models.Index(fields=["is_archived", "student_status"]),
            models.Index(fields=["academic_year", "course"]),
            models.Index(fields=["department", "student_status"]),
            models.Index(fields=["date_of_joining"]),
        ]

    def __str__(self) -> str:
        return f"{self.student_id} - {self.full_name}"
