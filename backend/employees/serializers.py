from datetime import date
from django.db import transaction
from rest_framework import serializers
from core.calculations import calculate_employee_experience
from .models import Employee


class EmployeeSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)
    designation_title = serializers.CharField(source="designation.title", read_only=True)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    updated_by_username = serializers.CharField(source="updated_by.username", read_only=True)
    calculated_experience = serializers.SerializerMethodField()
    calculated_age = serializers.SerializerMethodField()
    experience_summary = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = [
            "id",
            "employee_id",
            "full_name",
            "date_of_birth",
            "gender",
            "contact_number",
            "email",
            "address",
            "department",
            "department_name",
            "department_code",
            "designation",
            "designation_title",
            "employee_category",
            "date_of_joining",
            "employment_end_date",
            "employment_type",
            "employment_status",
            "qualification",
            "experience_years",
            "calculated_experience",
            "calculated_age",
            "experience_summary",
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

    def validate(self, attrs):
        dob = attrs.get("date_of_birth") or (self.instance.date_of_birth if self.instance else None)
        doj = attrs.get("date_of_joining") or (self.instance.date_of_joining if self.instance else None)
        today = date.today()
        if dob and dob >= today:
            raise serializers.ValidationError({"date_of_birth": "Date of birth must be in the past."})
        if dob and doj and doj <= dob:
            raise serializers.ValidationError({"date_of_joining": "Date of joining must be after date of birth."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        emp_id = (validated_data.get("employee_id") or "").strip()
        if not emp_id or emp_id.upper() == "AUTO":
            year = (validated_data.get("date_of_joining") or date.today()).year
            prefix = f"EMP-{year}-"
            last = (
                Employee.objects.filter(employee_id__startswith=prefix)
                .order_by("-employee_id")
                .first()
            )
            seq = 1
            if last:
                try:
                    seq = int(last.employee_id.split("-")[-1]) + 1
                except (ValueError, IndexError):
                    seq = Employee.objects.count() + 1
            emp_id = f"{prefix}{seq:04d}"
            while Employee.objects.filter(employee_id=emp_id).exists():
                seq += 1
                emp_id = f"{prefix}{seq:04d}"
            validated_data["employee_id"] = emp_id
        return super().create(validated_data)
