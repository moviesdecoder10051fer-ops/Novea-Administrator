from datetime import date
from django.db import transaction
from rest_framework import serializers
from core.calculations import calculate_student_progression, derive_student_batch
from core.models import InstitutionSettings
from .models import PGStudent


class PGStudentSerializer(serializers.ModelSerializer):
    academic_year_label = serializers.CharField(source="academic_year.label", read_only=True)
    course_name = serializers.CharField(source="course.name", read_only=True)
    course_code = serializers.CharField(source="course.code", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True)
    updated_by_username = serializers.CharField(source="updated_by.username", read_only=True)
    calculated_progression = serializers.SerializerMethodField()
    calculated_batch = serializers.SerializerMethodField()

    class Meta:
        model = PGStudent
        fields = [
            "id",
            "student_id",
            "registration_number",
            "full_name",
            "date_of_birth",
            "gender",
            "contact_number",
            "email",
            "address",
            "academic_year",
            "academic_year_label",
            "admission_number",
            "course",
            "course_name",
            "course_code",
            "department",
            "department_name",
            "specialization",
            "batch_label",
            "academic_start_date",
            "programme_duration_years",
            "progression_exception",
            "progression_offset_years",
            "completion_confirmed",
            "calculated_progression",
            "calculated_batch",
            "date_of_joining",
            "previous_qualification",
            "previous_institution",
            "admission_status",
            "student_status",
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
            "student_id": {"required": False, "allow_blank": True},
        }

    def get_calculated_progression(self, obj):
        inst = InstitutionSettings.get_solo()
        start_date = obj.academic_start_date or (obj.academic_year.start_date if obj.academic_year else obj.date_of_joining)
        duration = obj.programme_duration_years or (obj.course.duration_years if obj.course else 3)
        return calculate_student_progression(
            academic_start_date=start_date,
            programme_duration_years=duration,
            progression_exception=obj.progression_exception,
            progression_offset_years=obj.progression_offset_years,
            completion_confirmed=obj.completion_confirmed,
            student_status=obj.student_status,
            calendar_start_month=inst.academic_year_start_month,
            calendar_start_day=inst.academic_year_start_day,
        )

    def get_calculated_batch(self, obj):
        inst = InstitutionSettings.get_solo()
        start_date = obj.academic_start_date or (obj.academic_year.start_date if obj.academic_year else obj.date_of_joining)
        duration = obj.programme_duration_years or (obj.course.duration_years if obj.course else 3)
        return derive_student_batch(
            explicit_batch_label=obj.batch_label,
            academic_start_date=start_date,
            admission_academic_year_label=obj.academic_year.label if obj.academic_year else "",
            programme_duration_years=duration,
            calendar_start_month=inst.academic_year_start_month,
            calendar_start_day=inst.academic_year_start_day,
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
        stu_id = (validated_data.get("student_id") or "").strip()
        if not stu_id or stu_id.upper() == "AUTO":
            year = (validated_data.get("date_of_joining") or date.today()).year
            prefix = f"PG-{year}-"
            last = (
                PGStudent.objects.filter(student_id__startswith=prefix)
                .order_by("-student_id")
                .first()
            )
            seq = 1
            if last:
                try:
                    seq = int(last.student_id.split("-")[-1]) + 1
                except (ValueError, IndexError):
                    seq = PGStudent.objects.count() + 1
            stu_id = f"{prefix}{seq:04d}"
            while PGStudent.objects.filter(student_id=stu_id).exists():
                seq += 1
                stu_id = f"{prefix}{seq:04d}"
            validated_data["student_id"] = stu_id
        return super().create(validated_data)
