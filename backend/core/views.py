import hashlib
import json
from datetime import date, timedelta
from pathlib import Path

from django.conf import settings as django_settings
from django.core.management import call_command
from django.db import transaction
from django.db.models import Count, Q
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdministrator, ReadOnlyOrAdmin
from employees.models import Employee
from students.models import PGStudent
from .audit import log_audit
from .master_views import MasterAuditMixin
from .models import (
    AcademicYear,
    AuditLog,
    AutoTriggerConfig,
    BackupMetadata,
    Course,
    Department,
    DepartmentUnit,
    Designation,
    InstitutionSettings,
    ReportSettings,
    UserTablePreference,
)
from .serializers import (
    AcademicYearSerializer,
    AuditLogSerializer,
    AutoTriggerConfigSerializer,
    BackupMetadataSerializer,
    CourseSerializer,
    DepartmentSerializer,
    DepartmentUnitSerializer,
    DesignationSerializer,
    InstitutionSettingsSerializer,
    ReportSettingsSerializer,
    UserTablePreferenceSerializer,
)


class DepartmentViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = Department.objects.select_related("created_by", "updated_by").all()
    serializer_class = DepartmentSerializer
    master_resource_type = "Department"

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class DepartmentUnitViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = DepartmentUnit.objects.select_related("department", "created_by", "updated_by").all()
    serializer_class = DepartmentUnitSerializer
    master_resource_type = "DepartmentUnit"

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        dept = self.request.query_params.get("department")
        if dept and str(dept).isdigit():
            qs = qs.filter(department_id=int(dept))
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(unit_name__icontains=search) | Q(unit_code__icontains=search))
        return qs

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.employees.exists():
            return Response(
                {"detail": "Cannot delete a unit referenced by employees; deactivate it instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return super().destroy(request, *args, **kwargs)


class DesignationViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = Designation.objects.select_related("created_by", "updated_by").all()
    serializer_class = DesignationSerializer
    master_resource_type = "Designation"

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(code__icontains=search))
        return qs


class CourseViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = Course.objects.select_related("department", "created_by", "updated_by").all()
    serializer_class = CourseSerializer
    master_resource_type = "Course"

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search))
        return qs


class AcademicYearViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = AcademicYear.objects.select_related("created_by", "updated_by").all()
    serializer_class = AcademicYearSerializer
    master_resource_type = "AcademicYear"

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(label__icontains=search)
        return qs


class PublicBrandingView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        inst = InstitutionSettings.get_solo()
        data = InstitutionSettingsSerializer(inst, context={"request": request}).data
        return Response(
            {
                "institution_name": data["institution_name"],
                "short_name": data["short_name"],
                "logo_url": data["logo_url"],
                "app_version": data["app_version"],
            }
        )


class DashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        emp_qs = Employee.objects.filter(is_archived=False)
        stu_qs = PGStudent.objects.filter(is_archived=False)

        total_employees = emp_qs.count()
        active_employees = emp_qs.filter(employment_status=Employee.EmploymentStatus.ACTIVE).count()
        inactive_employees = emp_qs.exclude(employment_status=Employee.EmploymentStatus.ACTIVE).count()

        month_start = timezone.now().date().replace(day=1)
        employees_joined_this_month = emp_qs.filter(date_of_joining__gte=month_start).count()

        total_students = stu_qs.count()
        active_pg_students = stu_qs.filter(student_status=PGStudent.StudentStatus.ACTIVE).count()
        students_joined_this_month = stu_qs.filter(date_of_joining__gte=month_start).count()
        current_ay = AcademicYear.objects.filter(is_current=True, is_active=True).first()
        if current_ay is None:
            current_ay = AcademicYear.objects.filter(is_active=True).order_by("-start_date").first()
        current_ay_students = (
            stu_qs.filter(academic_year=current_ay).count() if current_ay else total_students
        )

        recent_employees = list(
            emp_qs.select_related("department", "designation")
            .order_by("-created_at")[:5]
            .values(
                "id",
                "employee_id",
                "full_name",
                "department__name",
                "designation__title",
                "employment_status",
                "date_of_joining",
                "created_at",
            )
        )

        recent_students = list(
            stu_qs.select_related("course", "department", "academic_year")
            .order_by("-created_at")[:5]
            .values(
                "id",
                "student_id",
                "registration_number",
                "full_name",
                "course__name",
                "department__name",
                "academic_year__label",
                "student_status",
                "date_of_joining",
                "created_at",
            )
        )

        emp_dept_dist = list(
            emp_qs.values("department__name", "department__code")
            .annotate(count=Count("id"))
            .order_by("-count")[:10]
        )

        stu_course_dist = list(
            stu_qs.values("course__name", "course__code")
            .annotate(count=Count("id"))
            .order_by("-count")[:10]
        )

        # Monthly joining statistics for last 6 months
        six_months_ago = (timezone.now().date().replace(day=1) - timedelta(days=150)).replace(day=1)
        emp_monthly = {
            row["month"].strftime("%Y-%m"): row["count"]
            for row in emp_qs.filter(date_of_joining__gte=six_months_ago)
            .annotate(month=TruncMonth("date_of_joining"))
            .values("month")
            .annotate(count=Count("id"))
            if row["month"]
        }
        stu_monthly = {
            row["month"].strftime("%Y-%m"): row["count"]
            for row in stu_qs.filter(date_of_joining__gte=six_months_ago)
            .annotate(month=TruncMonth("date_of_joining"))
            .values("month")
            .annotate(count=Count("id"))
            if row["month"]
        }
        all_months = sorted(set(emp_monthly.keys()) | set(stu_monthly.keys()))
        monthly_joining = [
            {
                "month": m,
                "employees": emp_monthly.get(m, 0),
                "students": stu_monthly.get(m, 0),
            }
            for m in all_months
        ]

        recent_activity = list(
            AuditLog.objects.order_by("-created_at")[:8].values(
                "id",
                "actor_username",
                "action",
                "resource_type",
                "resource_id",
                "outcome",
                "created_at",
            )
        )

        return Response(
            {
                "stats": {
                    "total_employees": total_employees,
                    "active_employees": active_employees,
                    "inactive_employees": inactive_employees,
                    "employees_joined_this_month": employees_joined_this_month,
                    "total_pg_students": total_students,
                    "active_pg_students": active_pg_students,
                    "students_joined_this_month": students_joined_this_month,
                    "current_academic_year_students": current_ay_students,
                    "current_academic_year_label": current_ay.label if current_ay else "Active Cohort",
                },
                "recent_employees": recent_employees,
                "recent_students": recent_students,
                "employee_department_distribution": [
                    {
                        "name": row["department__name"],
                        "code": row["department__code"],
                        "count": row["count"],
                    }
                    for row in emp_dept_dist
                ],
                "student_course_distribution": [
                    {
                        "name": row["course__name"],
                        "code": row["course__code"],
                        "count": row["count"],
                    }
                    for row in stu_course_dist
                ],
                "monthly_joining": monthly_joining,
                "recent_activity": recent_activity,
            }
        )


class SettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()
        return Response(
            {
                "institution": InstitutionSettingsSerializer(inst, context={"request": request}).data,
                "report": ReportSettingsSerializer(rep).data,
            }
        )

    def patch(self, request):
        if not request.user.is_admin_role:
            return Response(
                {"detail": "Only administrators can update system settings."},
                status=status.HTTP_403_FORBIDDEN,
            )

        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()

        inst_data = request.data.get("institution")
        rep_data = request.data.get("report")

        if inst_data is not None:
            inst_ser = InstitutionSettingsSerializer(
                inst, data=inst_data, partial=True, context={"request": request}
            )
            inst_ser.is_valid(raise_exception=True)
            inst_ser.save(updated_by=request.user)

        if rep_data is not None:
            rep_ser = ReportSettingsSerializer(rep, data=rep_data, partial=True)
            rep_ser.is_valid(raise_exception=True)
            rep_ser.save(updated_by=request.user)

        log_audit(
            request,
            action="SETTINGS_UPDATED",
            resource_type="Settings",
            resource_id="1",
            details={"sections": [k for k in ("institution", "report") if request.data.get(k) is not None]},
        )
        return Response(
            {
                "institution": InstitutionSettingsSerializer(inst, context={"request": request}).data,
                "report": ReportSettingsSerializer(rep).data,
            }
        )


class UserTablePreferenceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, table_key):
        default_density = "compact" if "report" in table_key else "comfortable"
        pref, _ = UserTablePreference.objects.get_or_create(
            user=request.user,
            table_key=table_key,
            defaults={"visible_columns": [], "column_widths": {}, "page_size": 30, "density": default_density},
        )
        return Response(UserTablePreferenceSerializer(pref).data)

    def put(self, request, table_key):
        pref, _ = UserTablePreference.objects.get_or_create(
            user=request.user,
            table_key=table_key,
        )
        serializer = UserTablePreferenceSerializer(pref, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(table_key=table_key)
        return Response(serializer.data)


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdministrator]

    def get_queryset(self):
        qs = super().get_queryset()
        action_filter = self.request.query_params.get("action")
        outcome_filter = self.request.query_params.get("outcome")
        search = self.request.query_params.get("search")
        if action_filter:
            qs = qs.filter(action__icontains=action_filter)
        if outcome_filter:
            qs = qs.filter(outcome=outcome_filter)
        if search:
            qs = qs.filter(
                Q(actor_username__icontains=search)
                | Q(action__icontains=search)
                | Q(resource_type__icontains=search)
                | Q(resource_id__icontains=search)
            )
        return qs


class AutoTriggerView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        cfg = AutoTriggerConfig.get_solo()
        return Response(AutoTriggerConfigSerializer(cfg).data)

    def post(self, request):
        return Response(
            {"detail": "Auto Trigger module is intentionally disabled in Phase 1."},
            status=status.HTTP_403_FORBIDDEN,
        )

    def patch(self, request):
        return Response(
            {"detail": "Auto Trigger module is intentionally disabled in Phase 1."},
            status=status.HTTP_403_FORBIDDEN,
        )


class BackupViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = BackupMetadata.objects.select_related("created_by").all()
    serializer_class = BackupMetadataSerializer
    permission_classes = [IsAdministrator]

    @action(detail=False, methods=["post"], url_path="create-backup")
    def create_backup(self, request):
        backup_dir = Path(django_settings.BACKUP_ROOT)
        backup_dir.mkdir(parents=True, exist_ok=True)
        timestamp = timezone.now().strftime("%Y%m%d_%H%M%S")
        filename = f"vmch_backup_{timestamp}.json"
        filepath = backup_dir / filename

        with open(filepath, "w", encoding="utf-8") as f:
            call_command(
                "dumpdata",
                "core",
                "employees",
                "students",
                "reports",
                "declarations",
                "recruitment",
                indent=2,
                stdout=f,
            )

        content_bytes = filepath.read_bytes()
        checksum = hashlib.sha256(content_bytes).hexdigest()
        counts = {
            "employees": Employee.objects.count(),
            "pg_students": PGStudent.objects.count(),
            "departments": Department.objects.count(),
            "courses": Course.objects.count(),
        }
        meta = BackupMetadata.objects.create(
            filename=filename,
            file_size_bytes=len(content_bytes),
            record_counts=counts,
            checksum_sha256=checksum,
            created_by=request.user,
            status="COMPLETED",
            notes=request.data.get("notes", ""),
        )
        log_audit(
            request,
            action="BACKUP_CREATED",
            resource_type="Backup",
            resource_id=str(meta.id),
            details={"filename": filename, "counts": counts},
        )
        return Response(BackupMetadataSerializer(meta).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="restore")
    def restore_backup(self, request, pk=None):
        meta = self.get_object()
        if not request.data.get("confirm"):
            return Response(
                {"detail": "Explicit confirmation (confirm: true) is required to restore a backup."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        filepath = Path(django_settings.BACKUP_ROOT) / meta.filename
        if not filepath.exists():
            return Response(
                {"detail": "Backup file no longer exists on server storage."},
                status=status.HTTP_404_NOT_FOUND,
            )

        actual_checksum = hashlib.sha256(filepath.read_bytes()).hexdigest()
        if actual_checksum != meta.checksum_sha256:
            log_audit(
                request,
                action="BACKUP_RESTORE_FAILED",
                resource_type="Backup",
                resource_id=str(meta.id),
                outcome=AuditLog.Outcome.FAILURE,
                details={"reason": "Checksum mismatch"},
            )
            return Response(
                {"detail": "Backup integrity check failed (SHA-256 checksum mismatch)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            json.loads(filepath.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return Response(
                {"detail": "Backup file is not valid JSON."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            call_command("loaddata", str(filepath))

        log_audit(
            request,
            action="BACKUP_RESTORED",
            resource_type="Backup",
            resource_id=str(meta.id),
            details={"filename": meta.filename},
        )
        return Response({"detail": f"Backup {meta.filename} validated and restored successfully."})
