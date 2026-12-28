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
