import csv
import io
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from openpyxl import load_workbook
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanManageDeveloperMasters, ReadOnlyOrDeveloper
from reports.exporters import sanitize_csv_cell
from .audit import log_audit
from .models import (
    AcademicYear,
    AuditLog,
    Course,
    Department,
    Designation,
    DeveloperConfig,
    MasterItem,
    ReportSettings,
)
from .serializers import (
    AcademicYearSerializer,
    AuditLogSerializer,
    CourseSerializer,
    DepartmentSerializer,
    DesignationSerializer,
    DeveloperConfigSerializer,
    MasterItemSerializer,
)


class MasterAuditMixin:
    permission_classes = [ReadOnlyOrDeveloper]
    pagination_class = None
    master_resource_type = "Master"

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user, updated_by=self.request.user)
        log_audit(
            self.request,
            action="MASTER_CREATED",
            resource_type=self.master_resource_type,
            resource_id=str(obj.pk),
            details={"name": str(obj), "code": getattr(obj, "code", "")},
        )

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        log_audit(
            self.request,
            action="MASTER_UPDATED",
            resource_type=self.master_resource_type,
            resource_id=str(obj.pk),
            details={"name": str(obj), "is_active": getattr(obj, "is_active", True)},
        )

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if hasattr(obj, "is_active") and obj.is_active:
            obj.is_active = False
            if hasattr(obj, "updated_by"):
                obj.updated_by = request.user
                obj.save(update_fields=["is_active", "updated_by", "updated_at"])
            else:
                obj.save(update_fields=["is_active", "updated_at"])
            log_audit(
                request,
                action="MASTER_DEACTIVATED",
                resource_type=self.master_resource_type,
                resource_id=str(obj.pk),
                details={"name": str(obj)},
            )
        return Response(
            {"detail": "Master record deactivated; existing references remain intact.", "is_active": False},
            status=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["post"], permission_classes=[CanManageDeveloperMasters])
    def activate(self, request, pk=None):
        obj = self.get_object()
        obj.is_active = True
        if hasattr(obj, "updated_by"):
            obj.updated_by = request.user
            obj.save(update_fields=["is_active", "updated_by", "updated_at"])
        else:
            obj.save(update_fields=["is_active", "updated_at"])
        log_audit(
            request,
            action="MASTER_ACTIVATED",
            resource_type=self.master_resource_type,
            resource_id=str(obj.pk),
            details={"name": str(obj)},
        )
        return Response(self.get_serializer(obj).data)

    @action(detail=True, methods=["post"], permission_classes=[CanManageDeveloperMasters])
    def deactivate(self, request, pk=None):
        return self.destroy(request)


class MasterItemViewSet(MasterAuditMixin, viewsets.ModelViewSet):
    queryset = MasterItem.objects.select_related("created_by", "updated_by").all()
    serializer_class = MasterItemSerializer
    master_resource_type = "MasterItem"

    def get_queryset(self):
        qs = super().get_queryset()
        category = self.request.query_params.get("category")
        if category:
            qs = qs.filter(category=category)
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(is_active=True)
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(code__icontains=search) | Q(name__icontains=search) | Q(description__icontains=search)
            )
        ordering = self.request.query_params.get("ordering")
        if ordering in ("display_order", "-display_order", "name", "-name", "code", "-code", "updated_at", "-updated_at"):
            qs = qs.order_by(ordering, "name")
        return qs

    @action(detail=False, methods=["get"], permission_classes=[CanManageDeveloperMasters], url_path="audit-history")
    def audit_history(self, request):
        logs = AuditLog.objects.filter(
            resource_type__in=[
                "Master", "MasterItem", "Department", "Designation",
                "Course", "AcademicYear", "DeveloperConfig",
            ]
        ).order_by("-created_at")[:100]
        return Response(AuditLogSerializer(logs, many=True).data)

    @action(detail=False, methods=["get"], permission_classes=[CanManageDeveloperMasters])
    def export(self, request):
        qs = self.get_queryset()
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="vmch_masters_export.csv"'
        writer = csv.writer(response)
        writer.writerow(["Category", "Code", "Display Name", "Description", "Display Order", "Active"])
        for item in qs:
            writer.writerow([
                sanitize_csv_cell(item.category),
                sanitize_csv_cell(item.code),
                sanitize_csv_cell(item.name),
                sanitize_csv_cell(item.description),
                item.display_order,
                "Active" if item.is_active else "Inactive",
            ])
        return response

    @action(detail=False, methods=["post"], permission_classes=[CanManageDeveloperMasters], url_path="import")
    def import_items(self, request):
        category = (request.data.get("category") or "").strip()
        valid_categories = {c[0] for c in MasterItem.Category.choices}
        if category not in valid_categories:
            return Response({"detail": "Invalid master category."}, status=status.HTTP_400_BAD_REQUEST)

        upload = request.FILES.get("file")
        if not upload:
            return Response({"detail": "CSV or XLSX file is required."}, status=status.HTTP_400_BAD_REQUEST)

        rows = []
        fname = (upload.name or "").lower()
        if fname.endswith(".xlsx"):
            wb = load_workbook(upload, read_only=True, data_only=True)
            ws = wb.active
            data_rows = list(ws.iter_rows(values_only=True))
            if data_rows:
                headers = [str(h or "").strip().lower() for h in data_rows[0]]
                for raw in data_rows[1:]:
                    if not any(raw):
                        continue
                    rows.append({headers[i]: raw[i] for i in range(min(len(headers), len(raw)))})
        else:
            decoded = upload.read().decode("utf-8-sig", errors="replace")
            reader = csv.DictReader(io.StringIO(decoded))
            for r in reader:
                rows.append({(k or "").strip().lower(): v for k, v in r.items()})

        created_count = 0
        updated_count = 0
        errors = []
        with transaction.atomic():
            for idx, r in enumerate(rows, start=2):
                code = str(r.get("code") or "").strip()
                name = str(r.get("name") or r.get("display name") or r.get("display_name") or "").strip()
                desc = str(r.get("description") or "").strip()
                try:
                    order = int(r.get("display_order") or r.get("display order") or 0)
                except (TypeError, ValueError):
                    order = 0
                if not code or not name:
                    errors.append({"row": idx, "error": "Both code and display name are required."})
                    continue
                obj, created = MasterItem.objects.update_or_create(
                    category=category,
                    code=code,
                    defaults={
                        "name": name,
                        "description": desc,
                        "display_order": order,
                        "is_active": True,
                        "updated_by": request.user,
                    },
                )
                if created:
                    obj.created_by = request.user
                    obj.save(update_fields=["created_by"])
                    created_count += 1
                else:
                    updated_count += 1

        log_audit(
            request,
            action="MASTER_IMPORTED",
            resource_type="MasterItem",
            resource_id=category,
            details={"created": created_count, "updated": updated_count, "errors": len(errors)},
        )
        return Response({
            "created": created_count,
            "updated": updated_count,
            "errors": errors,
        })


class DeveloperConfigViewSet(viewsets.ModelViewSet):
    queryset = DeveloperConfig.objects.select_related("updated_by").all()
    serializer_class = DeveloperConfigSerializer
    permission_classes = [ReadOnlyOrDeveloper]
    lookup_field = "key"
    pagination_class = None

    def perform_update(self, serializer):
        obj = serializer.save(updated_by=self.request.user)
        # Keep RecruitmentSettings / ReportSettings in sync when updated
        if obj.key == "recruitment_config" and isinstance(obj.config, dict):
            from recruitment.models import RecruitmentSettings
            rs = RecruitmentSettings.get_solo()
            if "application_base_url" in obj.config:
                rs.application_base_url = obj.config["application_base_url"]
            if "applicant_retention_days" in obj.config:
                rs.applicant_retention_days = int(obj.config["applicant_retention_days"])
            if "public_apply_enabled" in obj.config:
                rs.public_apply_enabled = bool(obj.config["public_apply_enabled"])
            rs.save()
        elif obj.key == "report_config" and isinstance(obj.config, dict):
            rep = ReportSettings.get_solo()
            if "default_orientation" in obj.config:
                rep.default_orientation = obj.config["default_orientation"]
            if "include_logo" in obj.config:
                rep.include_logo = bool(obj.config["include_logo"])
            rep.updated_by = self.request.user
            rep.save()

        log_audit(
            self.request,
            action="DEVELOPER_CONFIG_UPDATED",
            resource_type="DeveloperConfig",
            resource_id=obj.key,
            details={"config": obj.config},
        )


class MasterOptionsView(APIView):
    """Read-only endpoint exposing active dropdown options across all 25 masters to authenticated users."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        active_items = MasterItem.objects.filter(is_active=True).order_by("category", "display_order", "name")
        grouped: dict[str, list[dict]] = {c[0]: [] for c in MasterItem.Category.choices}
        for item in active_items:
            grouped.setdefault(item.category, []).append({
                "id": item.id,
                "code": item.code,
                "name": item.name,
                "description": item.description,
                "display_order": item.display_order,
                "metadata": item.metadata,
            })

        return Response({
            "departments": DepartmentSerializer(
                Department.objects.filter(is_active=True).order_by("display_order", "name"), many=True
            ).data,
            "designations": DesignationSerializer(
                Designation.objects.filter(is_active=True).order_by("display_order", "title"), many=True
            ).data,
            "courses": CourseSerializer(
                Course.objects.filter(is_active=True).select_related("department").order_by("display_order", "name"),
                many=True,
            ).data,
            "academic_years": AcademicYearSerializer(
                AcademicYear.objects.filter(is_active=True).order_by("display_order", "-start_date"), many=True
            ).data,
            "masters": grouped,
            "configs": {
                "employee_id_config": DeveloperConfig.get_config("employee_id_config"),
                "application_id_config": DeveloperConfig.get_config("application_id_config"),
                "form_field_config": DeveloperConfig.get_config("form_field_config"),
                "recruitment_config": DeveloperConfig.get_config("recruitment_config"),
                "report_config": DeveloperConfig.get_config("report_config"),
            },
        })
