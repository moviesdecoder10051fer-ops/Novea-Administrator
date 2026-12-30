import json
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import models
from django.utils.deconstruct import deconstructible
from employees.models import Employee
from .encryption import decrypt_value, encrypt_value, mask_sensitive


@deconstructible
class PrivateDeclarationStorage(FileSystemStorage):
    def __init__(self):
        super().__init__(location=str(settings.PRIVATE_DECLARATION_ROOT))


private_storage = PrivateDeclarationStorage()

DOCUMENT_KEYS = [
    "photo",
    "photo_id",
    "appointment_order",
    "joining_report",
    "experience_certs",
    "relieving_order",
    "form16",
    "form26as",
    "ug_teacher_letter",
    "pg_teacher_letter",
    "residence_proof",
    "degrees",
    "registrations",
    "pan_aadhaar",
    "letterhead",
    "met_certs",
    "allotment_letter",
]


class DeclarationTemplateConfig(models.Model):
    FORM_CHOICES = [
        ("faculty", "Faculty Declaration Form"),
        ("faculty_sr_tutor", "Faculty / SR / Tutor Declaration Form"),
        ("resident_sr", "Residency / SR Declaration Form"),
    ]

    form_id = models.CharField(max_length=32, choices=FORM_CHOICES, unique=True)
    version = models.CharField(max_length=32, default="v1.0-draft")
    title = models.CharField(max_length=200)
    is_approved = models.BooleanField(default=False)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    @classmethod
    def ensure_defaults(cls):
        defaults = [
            ("faculty", "v1.0-draft", "Faculty Declaration Form", "Transcription draft awaiting institutional proofread."),
            ("faculty_sr_tutor", "2024-25-V1.1-draft", "Faculty / SR / Tutor / Demonstrator Declaration Form", "Carries 2024-25 header and historical Form 16 wording; awaiting institutional sign-off."),
            ("resident_sr", "v1.0-draft", "Resident (SR) Declaration Form", "Checklist numbering skips 7 and 9 as supplied; awaiting institutional sign-off."),
        ]
        for fid, ver, title, notes in defaults:
            cls.objects.get_or_create(
                form_id=fid,
                defaults={"version": ver, "title": title, "is_approved": False, "notes": notes},
            )


class EmployeeDeclarationProfile(models.Model):
    employee = models.OneToOneField(
        Employee, on_delete=models.CASCADE, related_name="declaration_profile"
    )
    # Contact & residence
    present_address = models.TextField(blank=True, default="")
    permanent_address = models.TextField(blank=True, default="")
    alternative_address = models.TextField(blank=True, default="")
    hostel_room = models.CharField(max_length=60, blank=True, default="")
    office_phone = models.CharField(max_length=30, blank=True, default="")
    home_phone = models.CharField(max_length=30, blank=True, default="")
    residence_proof_verified = models.BooleanField(null=True, blank=True)

    # Encrypted sensitive identifiers (never stored in plaintext)
    aebas_id_encrypted = models.TextField(blank=True, default="")
    pan_encrypted = models.TextField(blank=True, default="")
    aadhaar_encrypted = models.TextField(blank=True, default="")
    hpr_id_encrypted = models.TextField(blank=True, default="")
    abha_id_encrypted = models.TextField(blank=True, default="")

    # Private validated employee photo (not in public MEDIA_ROOT)
    photo = models.ImageField(
        upload_to="photos/", storage=private_storage, null=True, blank=True
    )

    # Appointment & practice
    appointment_type = models.CharField(max_length=30, blank=True, default="")  # Regular / Contractual / Ad-hoc
    time_type = models.CharField(max_length=20, blank=True, default="")  # Full time / Part time
    work_from = models.CharField(max_length=20, blank=True, default="")
    work_to = models.CharField(max_length=20, blank=True, default="")
    appointment_order_attached = models.BooleanField(null=True, blank=True)
    joining_report_verified = models.BooleanField(null=True, blank=True)

    private_practice_type = models.CharField(max_length=40, blank=True, default="")
    private_practice_place = models.CharField(max_length=200, blank=True, default="")
    private_practice_city = models.CharField(max_length=100, blank=True, default="")
    private_practice_state = models.CharField(max_length=100, blank=True, default="")
    private_practice_from = models.CharField(max_length=20, blank=True, default="")
    private_practice_to = models.CharField(max_length=20, blank=True, default="")

    retired_govt = models.BooleanField(null=True, blank=True)
    retired_designation = models.CharField(max_length=150, blank=True, default="")

    # Last assessment & MET
    last_assessment_date = models.DateField(null=True, blank=True)
    last_assessment_level = models.CharField(max_length=50, blank=True, default="")
    last_assessment_college = models.CharField(max_length=200, blank=True, default="")
    last_assessment_same_college = models.BooleanField(null=True, blank=True)
    last_assessment_same_designation = models.BooleanField(null=True, blank=True)

    met_attended = models.BooleanField(null=True, blank=True)
    met_regional_centre = models.BooleanField(null=True, blank=True)
    met_observership = models.BooleanField(null=True, blank=True)
    met_observer = models.CharField(max_length=150, blank=True, default="")

    # Previous employment summary
    prev_institution = models.CharField(max_length=200, blank=True, default="")
    prev_designation = models.CharField(max_length=150, blank=True, default="")
    prev_relieved_date = models.DateField(null=True, blank=True)
    prev_reason = models.CharField(max_length=60, blank=True, default="")
    prev_relieving_order_verified = models.BooleanField(null=True, blank=True)

    # Publications & presentations (nullable so 0 is meaningful and None stays blank)
    pub_international = models.PositiveIntegerField(null=True, blank=True)
    pub_national = models.PositiveIntegerField(null=True, blank=True)
    pub_state = models.PositiveIntegerField(null=True, blank=True)
    pub_books = models.PositiveIntegerField(null=True, blank=True)
    pub_chapters = models.PositiveIntegerField(null=True, blank=True)
    pub_asst_prof = models.PositiveIntegerField(null=True, blank=True)
    pub_assoc_prof = models.PositiveIntegerField(null=True, blank=True)
    pub_professor = models.PositiveIntegerField(null=True, blank=True)

    oral_zonal = models.PositiveIntegerField(null=True, blank=True)
    oral_state = models.PositiveIntegerField(null=True, blank=True)
    oral_national = models.PositiveIntegerField(null=True, blank=True)
    oral_international = models.PositiveIntegerField(null=True, blank=True)
    posters = models.CharField(max_length=255, blank=True, default="")
    awards = models.TextField(blank=True, default="")
    other_info = models.TextField(blank=True, default="")

    # Tri-state supporting documents checklist: { key: true | false | null }
    documents_checklist = models.JSONField(default=dict, blank=True)

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def aebas_id(self) -> str:
        return decrypt_value(self.aebas_id_encrypted)

    @aebas_id.setter
    def aebas_id(self, val: str | None):
        self.aebas_id_encrypted = encrypt_value((val or "").strip()) if val else ""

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

    def masked_identifiers(self) -> dict[str, str]:
        return {
            "aebas_id": mask_sensitive(self.aebas_id, 4),
            "pan": mask_sensitive(self.pan, 4),
            "aadhaar": mask_sensitive(self.aadhaar, 4),
            "hpr_id": mask_sensitive(self.hpr_id, 4),
            "abha_id": mask_sensitive(self.abha_id, 4),
        }


class EmployeeQualification(models.Model):
    DEGREE_CHOICES = [
        ("mbbs", "MBBS"),
        ("md_ms", "MD/MS"),
        ("dm_mch", "DM/MCh"),
        ("phd", "PhD"),
    ]
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="qualifications")
    degree_type = models.CharField(max_length=20, choices=DEGREE_CHOICES)
    subject = models.CharField(max_length=150, blank=True, default="")
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    college = models.CharField(max_length=255, blank=True, default="")
    university = models.CharField(max_length=255, blank=True, default="")
    reg_no = models.CharField(max_length=100, blank=True, default="")
    reg_date = models.DateField(null=True, blank=True)
    council = models.CharField(max_length=200, blank=True, default="")

    class Meta:
        ordering = ["id"]


class EmployeeExperiencePeriod(models.Model):
    ROLE_CHOICES = [
        ("jr", "Junior Resident"),
        ("jr1", "Junior Resident 1"),
        ("jr2", "Junior Resident 2"),
        ("jr3", "Junior Resident 3"),
        ("sr", "Senior Resident"),
        ("tutor", "Tutor"),
        ("demonstrator", "Demonstrator"),
        ("asst_prof", "Asst. Professor"),
        ("assoc_prof", "Assoc. Professor"),
        ("professor", "Professor"),
        ("other", "Any Other"),
        ("graded", "Graded Specialist"),
        ("classified", "Classified Specialist"),
        ("advisor", "Advisor"),
    ]
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="experience_periods")
    role_key = models.CharField(max_length=30, choices=ROLE_CHOICES)
    designation_title = models.CharField(max_length=150, blank=True, default="")
    department = models.CharField(max_length=150, blank=True, default="")
    institution = models.CharField(max_length=255, blank=True, default="")
    institution_code = models.CharField(max_length=64, blank=True, default="")
    institution_location = models.CharField(max_length=255, blank=True, default="")
    from_date = models.DateField(null=True, blank=True)
    to_date = models.DateField(null=True, blank=True)
    is_ongoing = models.BooleanField(default=False)
    appointment_type = models.CharField(max_length=40, blank=True, default="")
    is_teaching = models.BooleanField(default=True)
    pg_residency_type = models.CharField(max_length=60, blank=True, default="")
    verification_status = models.CharField(max_length=30, blank=True, default="Pending")
    is_verified_eligible = models.BooleanField(null=True, blank=True)
    certificate_document_id = models.PositiveBigIntegerField(null=True, blank=True)
    remarks = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["from_date", "id"]


class EmployeeInspectionRecord(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="inspection_records")
    designation = models.CharField(max_length=150, blank=True, default="")
    subject = models.CharField(max_length=150, blank=True, default="")
    college = models.CharField(max_length=255, blank=True, default="")
    dates = models.CharField(max_length=120, blank=True, default="")

    class Meta:
        ordering = ["id"]


class EmployeeTeachingSession(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="teaching_sessions")
    session_date = models.DateField(null=True, blank=True)
    session_type = models.CharField(max_length=80, blank=True, default="")
    topic = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        ordering = ["session_date", "id"]


class EmployeeSalaryYear(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="salary_years")
    financial_year = models.CharField(max_length=20)  # e.g. 2025-26
    assessment_year = models.CharField(max_length=20, blank=True, default="")
    form16_fy = models.CharField(max_length=20, blank=True, default="")
    form16_ay = models.CharField(max_length=20, blank=True, default="")
    monthly_data_encrypted = models.TextField(blank=True, default="")

    class Meta:
        unique_together = [("employee", "financial_year")]
        ordering = ["-financial_year"]

    @property
    def monthly_data(self) -> dict:
        if not self.monthly_data_encrypted:
            return {}
        raw = decrypt_value(self.monthly_data_encrypted)
        if not raw:
            return {}
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return {}

    @monthly_data.setter
    def monthly_data(self, payload: dict):
        self.monthly_data_encrypted = encrypt_value(json.dumps(payload or {}))


class EmployeeEvidenceReference(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name="evidence_references")
    doc_key = models.CharField(max_length=50)
    title = models.CharField(max_length=200)
    reference_code = models.CharField(max_length=120, blank=True, default="")
    verified = models.BooleanField(null=True, blank=True)
    notes = models.TextField(blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["doc_key", "id"]
