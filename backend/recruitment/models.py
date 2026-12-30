from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils import timezone
from django.utils.deconstruct import deconstructible

from core.models import Department, Designation
from declarations.encryption import decrypt_value, encrypt_value, mask_sensitive
from employees.models import Employee


@deconstructible
class PrivateRecruitmentStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=str(settings.PRIVATE_RECRUITMENT_ROOT))


private_recruitment_storage = PrivateRecruitmentStorage()


class RecruitmentSettings(models.Model):
    application_base_url = models.URLField(
        max_length=255,
        default="https://vmch.vercel.app/apply",
    )
    employee_id_prefix = models.CharField(max_length=16, default="EMP")
    employee_id_padding = models.PositiveSmallIntegerField(default=4)
    applicant_retention_days = models.PositiveIntegerField(default=365)
    public_apply_enabled = models.BooleanField(default=True)
    privacy_notice_text = models.TextField(
        default=(
            "Information submitted in this application is used solely for institutional recruitment "
            "and onboarding verification at VMCH. "
            "Sensitive identity numbers (PAN, Aadhaar, AEBAS, HPR, ABHA) are collected only after selection."
        )
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Recruitment settings"

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class JobOpening(models.Model):
    title = models.CharField(max_length=180)
    code = models.CharField(max_length=32, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="job_openings")
    designation = models.ForeignKey(Designation, on_delete=models.PROTECT, related_name="job_openings")
    employment_type = models.CharField(max_length=30, default="Permanent")
    vacancies = models.PositiveSmallIntegerField(default=1)
    qualifications_required = models.TextField(blank=True, default="")
    description = models.TextField(blank=True, default="")
    is_published = models.BooleanField(default=True, db_index=True)
    closes_on = models.DateField(null=True, blank=True)
    require_dob = models.BooleanField(default=False)
    require_email = models.BooleanField(default=False)
    require_resume = models.BooleanField(default=False)
    required_documents = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.code} - {self.title}"


class Applicant(models.Model):
    salutation = models.CharField(max_length=20, blank=True, default="")
    first_name = models.CharField(max_length=100, blank=True, default="")
    last_name = models.CharField(max_length=100, blank=True, default="")
    full_name = models.CharField(max_length=150, db_index=True)
    date_of_birth = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=16, blank=True, default="")
    email = models.EmailField(blank=True, default="", db_index=True)
    contact_number = models.CharField(max_length=20)
    alternate_mobile = models.CharField(max_length=20, blank=True, default="")
    father_name = models.CharField(max_length=150, blank=True, default="")
    mother_name = models.CharField(max_length=150, blank=True, default="")
    guardian_name = models.CharField(max_length=150, blank=True, default="")
    guardian_relationship = models.CharField(max_length=80, blank=True, default="")
    mother_tongue = models.CharField(max_length=100, blank=True, default="")
    languages_known = models.JSONField(default=list, blank=True)
    present_address = models.TextField(blank=True, default="")
    permanent_address = models.TextField(blank=True, default="")
    present_location = models.JSONField(default=dict, blank=True)
    permanent_location = models.JSONField(default=dict, blank=True)
    birth_location = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.full_name} ({self.email})"


class Application(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "Submitted", "Submitted"
        UNDER_REVIEW = "Under Review", "Under Review"
        SHORTLISTED = "Shortlisted", "Shortlisted"
        INTERVIEW_SCHEDULED = "Interview Scheduled", "Interview Scheduled"
        INTERVIEW_COMPLETED = "Interview Completed", "Interview Completed"
        SELECTED = "Selected", "Selected"
        WAITLISTED = "Waitlisted", "Waitlisted"
        REJECTED = "Rejected", "Rejected"
        OFFER_ISSUED = "Offer Issued", "Offer Issued"
        OFFER_ACCEPTED = "Offer Accepted", "Offer Accepted"
        DOCUMENT_VERIFICATION = "Document Verification", "Document Verification"
        JOINING_CONFIRMED = "Joining Confirmed", "Joining Confirmed"
        CONVERTED_TO_EMPLOYEE = "Converted to Employee", "Converted to Employee"
        WITHDRAWN = "Withdrawn", "Withdrawn"

    ALLOWED_TRANSITIONS = {
        Status.SUBMITTED: {Status.UNDER_REVIEW, Status.SHORTLISTED, Status.REJECTED, Status.WITHDRAWN},
        Status.UNDER_REVIEW: {Status.SHORTLISTED, Status.WAITLISTED, Status.REJECTED, Status.WITHDRAWN},
        Status.SHORTLISTED: {Status.INTERVIEW_SCHEDULED, Status.REJECTED, Status.WAITLISTED, Status.WITHDRAWN},
        Status.INTERVIEW_SCHEDULED: {Status.INTERVIEW_COMPLETED, Status.REJECTED, Status.WITHDRAWN},
        Status.INTERVIEW_COMPLETED: {Status.SELECTED, Status.WAITLISTED, Status.REJECTED, Status.WITHDRAWN},
        Status.WAITLISTED: {Status.SHORTLISTED, Status.SELECTED, Status.REJECTED, Status.WITHDRAWN},
        Status.SELECTED: {Status.OFFER_ISSUED, Status.REJECTED, Status.WITHDRAWN},
        Status.OFFER_ISSUED: {Status.OFFER_ACCEPTED, Status.REJECTED, Status.WITHDRAWN},
        Status.OFFER_ACCEPTED: {Status.DOCUMENT_VERIFICATION, Status.JOINING_CONFIRMED, Status.WITHDRAWN},
        Status.DOCUMENT_VERIFICATION: {Status.JOINING_CONFIRMED, Status.REJECTED, Status.WITHDRAWN},
        Status.JOINING_CONFIRMED: {Status.CONVERTED_TO_EMPLOYEE, Status.WITHDRAWN},
        Status.CONVERTED_TO_EMPLOYEE: set(),
        Status.REJECTED: set(),
        Status.WITHDRAWN: set(),
    }

    reference_number = models.CharField(max_length=32, unique=True, db_index=True)
    tracking_token = models.CharField(max_length=64, unique=True, db_index=True)
    tracking_token_expires_at = models.DateTimeField()

    job_opening = models.ForeignKey(
        JobOpening, on_delete=models.SET_NULL, null=True, blank=True, related_name="applications"
    )
    applicant = models.ForeignKey(
        Applicant, on_delete=models.CASCADE, related_name="applications"
    )
    preferred_department = models.ForeignKey(
        Department, on_delete=models.PROTECT, related_name="recruitment_applications"
    )
    preferred_designation = models.ForeignKey(
        Designation, on_delete=models.PROTECT, related_name="recruitment_applications"
    )

    status = models.CharField(
        max_length=32, choices=Status.choices, default=Status.SUBMITTED, db_index=True
    )
    application_source = models.CharField(max_length=40, default="Website")
    experience_type = models.CharField(max_length=20, default="Fresher")
    highest_qualification = models.CharField(max_length=120, blank=True, default="")
    specialisation = models.CharField(max_length=150, blank=True, default="")
    medical_council_name = models.CharField(max_length=200, blank=True, default="")
    medical_council_reg_no = models.CharField(max_length=100, blank=True, default="")
    registration_state = models.CharField(max_length=120, blank=True, default="")
    extra_payload = models.JSONField(default=dict, blank=True)
    academic_summary = models.TextField(blank=True, default="")
    publications_count = models.PositiveIntegerField(null=True, blank=True)
    consent_accepted = models.BooleanField(default=False)
    consent_at = models.DateTimeField(null=True, blank=True)
    restricted_hr_notes = models.TextField(blank=True, default="")

    converted_employee = models.OneToOneField(
        Employee,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="source_application",
    )
    converted_at = models.DateTimeField(null=True, blank=True)
    converted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="converted_applications",
    )

    submitted_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-submitted_at"]

    def can_transition_to(self, next_status: str) -> bool:
        return next_status in self.ALLOWED_TRANSITIONS.get(self.status, set())

    def is_tracking_valid(self) -> bool:
        return bool(self.tracking_token_expires_at and self.tracking_token_expires_at >= timezone.now())

    def __str__(self) -> str:
        return f"{self.reference_number} - {self.applicant.full_name} ({self.status})"


class PublicApplicationDraft(models.Model):
    draft_token = models.CharField(max_length=80, unique=True, db_index=True)
    current_step = models.PositiveSmallIntegerField(default=1)
    payload = models.JSONField(default=dict, blank=True)
    expires_at = models.DateTimeField(db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class ApplicantQualification(models.Model):
    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="qualifications"
    )
    degree_type = models.CharField(max_length=20, default="mbbs")
    subject = models.CharField(max_length=150, blank=True, default="")
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    college = models.CharField(max_length=255, blank=True, default="")
    university = models.CharField(max_length=255, blank=True, default="")
    reg_no = models.CharField(max_length=100, blank=True, default="")
    reg_date = models.DateField(null=True, blank=True)
    council = models.CharField(max_length=200, blank=True, default="")

    class Meta:
        ordering = ["id"]


class ApplicantExperience(models.Model):
    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="experiences"
    )
    role_key = models.CharField(max_length=30, default="asst_prof")
    department = models.CharField(max_length=150, blank=True, default="")
    institution = models.CharField(max_length=255, blank=True, default="")
    from_date = models.DateField(null=True, blank=True)
    to_date = models.DateField(null=True, blank=True)
    is_ongoing = models.BooleanField(default=False)

    class Meta:
        ordering = ["from_date", "id"]


class ApplicantDocument(models.Model):
    class DocType(models.TextChoices):
        RESUME = "resume", "Resume / CV"
        PHOTO = "photo", "Passport Photograph"
        CERTIFICATE = "certificate", "Qualification / Registration Certificate"
        EXPERIENCE = "experience", "Experience / Relieving Certificate"
        OTHER = "other", "Other Supporting Document"

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="documents"
    )
    doc_type = models.CharField(max_length=20, choices=DocType.choices, default=DocType.RESUME)
    title = models.CharField(max_length=200)
    file = models.FileField(upload_to="docs/", storage=private_recruitment_storage)
    original_filename = models.CharField(max_length=255, blank=True, default="")
    content_type = models.CharField(max_length=100, blank=True, default="")
    file_size = models.PositiveIntegerField(default=0)
    verified = models.BooleanField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-uploaded_at", "id"]


class Interview(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = "Scheduled", "Scheduled"
        COMPLETED = "Completed", "Completed"
        CANCELLED = "Cancelled", "Cancelled"

    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="interviews"
    )
    scheduled_at = models.DateTimeField()
    mode = models.CharField(max_length=30, default="In-Person")
    location_or_link = models.CharField(max_length=255, blank=True, default="")
    panel_members = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SCHEDULED)
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-scheduled_at"]


class InterviewEvaluation(models.Model):
    interview = models.ForeignKey(
        Interview, on_delete=models.CASCADE, related_name="evaluations"
    )
    evaluator = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    technical_score = models.PositiveSmallIntegerField(default=0)
    communication_score = models.PositiveSmallIntegerField(default=0)
    teaching_score = models.PositiveSmallIntegerField(default=0)
    overall_recommendation = models.CharField(max_length=30, default="Hire")
    remarks = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ApplicationStatusHistory(models.Model):
    application = models.ForeignKey(
        Application, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=32, blank=True, default="")
    to_status = models.CharField(max_length=32)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class EmploymentOffer(models.Model):
    class OfferStatus(models.TextChoices):
        DRAFT = "Draft", "Draft"
        ISSUED = "Issued", "Issued"
        ACCEPTED = "Accepted", "Accepted"
        DECLINED = "Declined", "Declined"

    application = models.OneToOneField(
        Application, on_delete=models.CASCADE, related_name="offer"
    )
    offered_department = models.ForeignKey(Department, on_delete=models.PROTECT)
    offered_designation = models.ForeignKey(Designation, on_delete=models.PROTECT)
    appointment_type = models.CharField(max_length=30, default="Regular")
    employment_type = models.CharField(max_length=30, default="Permanent")
    proposed_joining_date = models.DateField(null=True, blank=True)
    offer_letter_ref = models.CharField(max_length=64, blank=True, default="")
    remarks = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=OfferStatus.choices, default=OfferStatus.DRAFT)
    issued_at = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class OnboardingRecord(models.Model):
    application = models.OneToOneField(
        Application, on_delete=models.CASCADE, related_name="onboarding"
    )
    aebas_id_encrypted = models.TextField(blank=True, default="")
    hpr_id_encrypted = models.TextField(blank=True, default="")
    abha_id_encrypted = models.TextField(blank=True, default="")
    pan_encrypted = models.TextField(blank=True, default="")
    aadhaar_encrypted = models.TextField(blank=True, default="")

    docs_verified = models.BooleanField(default=False)
    joining_confirmed = models.BooleanField(default=False)
    joining_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True, default="")
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    verified_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def aebas_id(self) -> str:
        return decrypt_value(self.aebas_id_encrypted)

    @aebas_id.setter
    def aebas_id(self, val: str | None):
        self.aebas_id_encrypted = encrypt_value((val or "").strip()) if val else ""

    @property
    def hpr_id(self) -> str:
        return decrypt_value(self.hpr_id_encrypted)

    @hpr_id.setter
    def hpr_id(self, val: str | None):
        self.hpr_id_encrypted = encrypt_value((val or "").strip()) if val else ""

    @property
    def abha_id(self) -> str:
        return decrypt_value(self.abha_id_encrypted)

    @abha_id.setter
    def abha_id(self, val: str | None):
        self.abha_id_encrypted = encrypt_value((val or "").strip()) if val else ""

    @property
    def pan(self) -> str:
        return decrypt_value(self.pan_encrypted)

    @pan.setter
    def pan(self, val: str | None):
        self.pan_encrypted = encrypt_value((val or "").strip().upper()) if val else ""

    @property
    def aadhaar(self) -> str:
        return decrypt_value(self.aadhaar_encrypted)

    @aadhaar.setter
    def aadhaar(self, val: str | None):
        self.aadhaar_encrypted = encrypt_value((val or "").strip()) if val else ""

    def masked_identifiers(self) -> dict[str, str]:
        return {
            "aebas_id": mask_sensitive(self.aebas_id, 4),
            "hpr_id": mask_sensitive(self.hpr_id, 4),
            "abha_id": mask_sensitive(self.abha_id, 4),
            "pan": mask_sensitive(self.pan, 4),
            "aadhaar": mask_sensitive(self.aadhaar, 4),
        }
