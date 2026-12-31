from datetime import date
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from core.calculations import calculate_employee_experience
from core.models import DeveloperConfig
from core.validators import (
    calculate_calendar_duration,
    validate_email_address,
    validate_mobile_number,
    validate_person_name,
)
from .models import Employee, EmployeeAttendance, EmployeePromotionHistory


class EmployeeSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    designation_title = serializers.CharField(source="designation.title", read_only=True)
    unit_name = serializers.CharField(source="unit.unit_name", read_only=True, default="")
    nmc_teq_verified_by_username = serializers.CharField(source="nmc_teq_verified_by.username", read_only=True, default="")
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    updated_by_username = serializers.CharField(source="updated_by.username", read_only=True)
    calculated_experience = serializers.SerializerMethodField()
    calculated_age = serializers.SerializerMethodField()
    experience_summary = serializers.SerializerMethodField()
    qualifications = serializers.SerializerMethodField()
    experience_periods = serializers.SerializerMethodField()
    declaration_profile = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = [
            "id",
            "employee_id",
            "salutation",
            "first_name",
            "last_name",
            "full_name",
            "guardian_name",
            "guardian_relationship",
            "mother_tongue",
            "languages_known",
            "profession",
            "date_of_birth",
            "gender",
            "contact_number",
            "email",
            "address",
            "department",
            "department_name",
            "department_code",
            "unit",
            "unit_name",
            "designation",
            "designation_title",
            "employee_category",
            "faculty_category",
            "nature_of_employment",
            "full_part_time",
            "is_teaching",
            "date_of_joining",
            "current_position_joining_date",
            "employment_end_date",
            "relieving_date",
            "retirement_date",
            "employment_type",
            "employment_status",
            "qualification",
            "specialization",
            "medical_council_name",
            "medical_council_reg_no",
            "registration_date",
            "registration_validity",
            "nmc_teq_status",
            "nmc_teq_verified_date",
            "nmc_teq_verified_by_username",
            "nmc_teq_remarks",
            "nmc_teq_evidence",
            "report_eligible",
            "experience_years",
            "calculated_experience",
            "calculated_age",
            "experience_summary",
            "qualifications",
            "experience_periods",
            "declaration_profile",
            "remarks",
            "extra_fields",
            "is_archived",
            "created_by_username",
            "updated_by_username",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]
        extra_kwargs = {
            "employee_id": {"required": False, "allow_blank": True},
            "email": {"required": False, "allow_blank": True, "allow_null": True},
            "gender": {"required": False, "allow_blank": True},
            "contact_number": {"required": False, "allow_blank": True},
            "address": {"required": False, "allow_blank": True},
            "qualification": {"required": False, "allow_blank": True},
            "employee_category": {"required": False, "allow_blank": True},
            "employment_type": {"required": False, "allow_blank": True},
        }

    def get_calculated_experience(self, obj):
        return calculate_employee_experience(
            obj.date_of_joining,
            employment_end_date=obj.employment_end_date,
            employment_status=obj.employment_status,
        )

    def get_calculated_age(self, obj):
        if not obj.date_of_birth:
            return None
        today = date.today()
        if obj.date_of_birth > today:
            return None
        years = today.year - obj.date_of_birth.year
        if (today.month, today.day) < (obj.date_of_birth.month, obj.date_of_birth.day):
            years -= 1
        return max(0, years)

    def get_experience_summary(self, obj):
        from declarations.services import _duration_from_intervals

        today = date.today()
        vmch = self.get_calculated_experience(obj)
        prev_ivs = []
        teach_ivs = []
        for p in obj.experience_periods.all():
            end_d = today if p.is_ongoing else p.to_date
            if p.from_date and end_d and end_d >= p.from_date:
                prev_ivs.append((p.from_date, end_d))
                if p.role_key in ("jr", "jr1", "jr2", "jr3", "sr", "tutor", "asst_prof", "assoc_prof", "professor"):
                    teach_ivs.append((p.from_date, end_d))
        py, pm = _duration_from_intervals(prev_ivs)
        ty, tm = _duration_from_intervals(teach_ivs)
        prof_ivs = list(prev_ivs)
        if obj.date_of_joining:
            vmch_end = today
            if obj.employment_status in ("Inactive", "Resigned", "Retired", "Archived") and obj.employment_end_date:
                vmch_end = min(today, obj.employment_end_date)
            if vmch_end >= obj.date_of_joining:
                prof_ivs.append((obj.date_of_joining, vmch_end))
        fy, fm = _duration_from_intervals(prof_ivs)
        return {
            "vmch_service": vmch["display"],
            "previous_experience": f"{py} years, {pm} months",
            "total_professional_experience": f"{fy} years, {fm} months",
            "total_teaching_experience": f"{ty} years, {tm} months",
        }

    def get_qualifications(self, obj):
        return [
            {
                "id": q.id,
                "degree_type": q.degree_type,
                "subject": q.subject,
                "passing_year": str(q.year) if q.year else "",
                "year": q.year,
                "college_name": q.college,
                "college": q.college,
                "university_name": q.university,
                "university": q.university,
                "reg_no": q.reg_no,
                "reg_date": q.reg_date.isoformat() if q.reg_date else "",
                "council": q.council,
            }
            for q in obj.qualifications.all()
        ]

    def get_experience_periods(self, obj):
        return [
            {
                "id": p.id,
                "role_key": p.role_key,
                "designation_title": p.designation_title,
                "department": p.department,
                "institution": p.institution,
                "institution_code": p.institution_code,
                "institution_location": p.institution_location,
                "from_date": p.from_date.isoformat() if p.from_date else "",
                "to_date": p.to_date.isoformat() if p.to_date else "",
                "is_ongoing": p.is_ongoing,
                "appointment_type": p.appointment_type,
                "is_teaching": p.is_teaching,
                "pg_residency_type": p.pg_residency_type,
                "verification_status": p.verification_status,
                "is_verified_eligible": p.is_verified_eligible,
                "certificate_document_id": p.certificate_document_id,
                "remarks": p.remarks,
            }
            for p in obj.experience_periods.all()
        ]

    def get_declaration_profile(self, obj):
        prof = getattr(obj, "declaration_profile", None)
        if not prof:
            return None
        req = self.context.get("request")
        user = getattr(req, "user", None)
        can_sensitive = bool(
            user
            and getattr(user, "is_authenticated", False)
            and (
                getattr(user, "role", "") == "admin"
                or getattr(user, "can_write_records", False)
                or getattr(user, "can_view_sensitive_ids", False)
            )
        )
        data = {
            "present_address": prof.present_address,
            "permanent_address": prof.permanent_address,
            "alternative_address": prof.alternative_address,
            "hostel_room": prof.hostel_room,
            "office_phone": prof.office_phone,
            "home_phone": prof.home_phone,
            "appointment_type": prof.appointment_type,
            "time_type": prof.time_type,
        }
        if can_sensitive:
            data.update(
                {
                    "aebas_id": prof.aebas_id or "",
                    "hpr_id": prof.hpr_id or "",
                    "abha_id": prof.abha_id or "",
                    "pan": prof.pan or "",
                    "aadhaar": prof.aadhaar or "",
                }
            )
        return data

    def validate_full_name(self, value):
        text = (value or "").strip()
        if "<" in text or ">" in text:
            raise serializers.ValidationError("Full name must not contain HTML markup.")
        return text

    def validate_contact_number(self, value):
        if not value or not str(value).strip():
            return ""
        try:
            return validate_mobile_number(value, "Contact number")
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0])

    def validate_email(self, value):
        try:
            cleaned = validate_email_address(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0])
        if not cleaned:
            return None
        qs = Employee.objects.filter(email__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An employee with this email already exists.")
        return cleaned

    def validate(self, attrs):
        dob = attrs.get("date_of_birth") or (self.instance.date_of_birth if self.instance else None)
        doj = attrs.get("date_of_joining") or (self.instance.date_of_joining if self.instance else None)
        end_date = attrs.get("employment_end_date", self.instance.employment_end_date if self.instance else None)
        today = date.today()
        if dob and dob >= today:
            raise serializers.ValidationError({"date_of_birth": "Date of birth must be in the past."})
        if dob and doj and doj <= dob:
            raise serializers.ValidationError({"date_of_joining": "Date of joining must be after date of birth."})
        if doj and end_date and end_date < doj:
            raise serializers.ValidationError({"employment_end_date": "Employment end date cannot be before date of joining."})

        emp_status = attrs.get("employment_status") or (self.instance.employment_status if self.instance else Employee.EmploymentStatus.ACTIVE)
        if emp_status != Employee.EmploymentStatus.DRAFT:
            field_cfg = DeveloperConfig.get_config("form_field_config")
            required_fields = field_cfg.get("employee_required_fields") or []
            for req_field in required_fields:
                if req_field in ("full_name", "date_of_birth", "department", "designation", "date_of_joining"):
                    continue
                val = attrs.get(req_field) if req_field in attrs else (getattr(self.instance, req_field, None) if self.instance else None)
                if val is None or (isinstance(val, str) and not val.strip()):
                    raise serializers.ValidationError({req_field: f"{req_field.replace('_', ' ').title()} is required by institutional configuration."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        emp_id = (validated_data.get("employee_id") or "").strip()
        if not emp_id or emp_id.upper() == "AUTO":
            cfg = DeveloperConfig.get_config("employee_id_config")
            raw_prefix = str(cfg.get("prefix") or "EMP").strip()
            padding = int(cfg.get("padding") or 4)
            sep = str(cfg.get("separator") or "-")
            year = (validated_data.get("date_of_joining") or date.today()).year
            prefix = f"{raw_prefix}{sep}{year}{sep}" if sep else f"{raw_prefix}-{year}-"
            last = (
                Employee.objects.select_for_update()
                .filter(employee_id__startswith=prefix)
                .order_by("-employee_id")
                .first()
            )
            seq = 1
            if last:
                try:
                    seq = int(last.employee_id.replace(prefix, "")) + 1
                except (ValueError, IndexError):
                    seq = Employee.objects.count() + 1
            emp_id = f"{prefix}{seq:0{padding}d}"
            while Employee.objects.filter(employee_id=emp_id).exists():
                seq += 1
                emp_id = f"{prefix}{seq:0{padding}d}"
            validated_data["employee_id"] = emp_id
        return super().create(validated_data)


class EmployeePromotionHistorySerializer(serializers.ModelSerializer):
    previous_designation_title = serializers.CharField(source="previous_designation.title", read_only=True, default="")
    new_designation_title = serializers.CharField(source="new_designation.title", read_only=True)
    previous_department_name = serializers.CharField(source="previous_department.name", read_only=True, default="")
    new_department_name = serializers.CharField(source="new_department.name", read_only=True)
    previous_unit_name = serializers.CharField(source="previous_unit.unit_name", read_only=True, default="")
    new_unit_name = serializers.CharField(source="new_unit.unit_name", read_only=True, default="")
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, default="")

    class Meta:
        model = EmployeePromotionHistory
        fields = [
            "id", "employee", "previous_designation", "previous_designation_title",
            "new_designation", "new_designation_title", "previous_department",
            "previous_department_name", "new_department", "new_department_name",
            "previous_unit", "previous_unit_name", "new_unit", "new_unit_name",
            "effective_date", "end_date", "order_number", "remarks",
            "created_by_username", "created_at",
        ]
        read_only_fields = ["id", "created_by_username", "created_at"]


class EmployeeAttendanceSerializer(serializers.ModelSerializer):
    employee_code = serializers.CharField(source="employee.employee_id", read_only=True)
    employee_name = serializers.CharField(source="employee.full_name", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, default="")
    unit_name = serializers.CharField(source="unit.unit_name", read_only=True, default="")
    verified_by_username = serializers.CharField(source="verified_by.username", read_only=True, default="")
    attendance_percentage = serializers.FloatField(read_only=True)
    display_summary = serializers.CharField(read_only=True)

    class Meta:
        model = EmployeeAttendance
        fields = [
            "id", "employee", "employee_code", "employee_name",
            "department", "department_name", "unit", "unit_name",
            "month", "year", "eligible_working_days", "present_days",
            "approved_leave_days", "absent_days", "attendance_percentage",
            "display_summary", "verification_status", "verified_by_username",
            "verified_at", "remarks", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "verified_by_username", "verified_at", "created_at", "updated_at"]

    def validate(self, attrs):
        elig = attrs.get("eligible_working_days", getattr(self.instance, "eligible_working_days", 0))
        pres = attrs.get("present_days", getattr(self.instance, "present_days", 0))
        leave = attrs.get("approved_leave_days", getattr(self.instance, "approved_leave_days", 0))
        absent = attrs.get("absent_days", getattr(self.instance, "absent_days", 0))
        if elig < 0 or pres < 0 or leave < 0 or absent < 0:
            raise serializers.ValidationError("Attendance days cannot be negative.")
        if elig > 0 and pres > elig:
            raise serializers.ValidationError({"present_days": "Present days cannot exceed eligible working days."})
        if elig > 0 and (pres + leave + absent) > elig:
            raise serializers.ValidationError("Sum of present, leave, and absent days cannot exceed eligible working days.")
        month = attrs.get("month", getattr(self.instance, "month", None))
        if month is not None and not (1 <= int(month) <= 12):
            raise serializers.ValidationError({"month": "Month must be between 1 and 12 (or null for annual)."})
        return attrs
