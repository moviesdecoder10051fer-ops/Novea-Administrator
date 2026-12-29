import secrets
from datetime import date

from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.audit import log_audit
from .faculty_reports import (
    build_faculty_excel_workbook,
    build_faculty_pdf,
    normalize_faculty_report,
)
from .models import FacultyReportTemplateConfig, ReportGenerationHistory

REPORT_TITLES = {
    "unit_wise": "Unit-wise Faculty and Senior Resident Details",
    "nmc_faculty": "Full-Time Faculty List as per NMC",
    "annexure_a": "Annexure A - NMC TEQ",
    "all_three": "All Three Institutional Faculty Reports",
}


def _gen_report_ref() -> str:
    return f"RPT-{date.today().year}-{secrets.token_hex(3).upper()}"


class FacultyReportPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not request.user.has_faculty_report_view:
            return Response({"detail": "Faculty report view permission required."}, status=status.HTTP_403_FORBIDDEN)

        data = request.data or {}
        report_key = (data.get("report_key") or "unit_wise").strip()
        if report_key not in ("unit_wise", "nmc_faculty", "annexure_a", "all_three"):
            return Response({"detail": "Invalid report_key."}, status=status.HTTP_400_BAD_REQUEST)

        filters = data.get("filters") or {}
        selected_ids = data.get("selected_ids") or []
        visible_columns = data.get("visible_columns")
        include_sensitive = request.user.has_report_sensitive_access

        keys = ["unit_wise", "nmc_faculty", "annexure_a"] if report_key == "all_three" else [report_key]
        sheets = [
            normalize_faculty_report(
                k,
                filters=filters,
                selected_ids=selected_ids,
                include_sensitive=include_sensitive,
                visible_columns=visible_columns if report_key != "all_three" else None,
            )
            for k in keys
        ]

        if data.get("record_history"):
            primary = sheets[0]
            ReportGenerationHistory.objects.create(
                reference_number=_gen_report_ref(),
                report_key=report_key,
                report_name=REPORT_TITLES.get(report_key, report_key),
                department_name=str(filters.get("department_name") or ""),
                unit_name=primary.get("unit_label", ""),
                reporting_period=f"{primary['month_name']} {primary['year']}",
                generated_by=request.user,
                employee_count=primary["total_employees"],
                export_format="preview",
                is_draft=primary["incomplete_count"] > 0,
                filters_snapshot=filters,
                employee_ids=selected_ids,
            )

        return Response({
            "report_key": report_key,
            "sheets": sheets,
            "sensitive_included": include_sensitive,
        })


class FacultyReportExportView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        fmt = (request.query_params.get("file_format") or data.get("format") or "xlsx").lower()
        if fmt == "pdf" and not request.user.has_faculty_report_print:
            return Response({"detail": "Faculty report print/PDF permission required."}, status=status.HTTP_403_FORBIDDEN)
        if fmt != "pdf" and not request.user.has_faculty_report_export:
            return Response({"detail": "Faculty report export permission required."}, status=status.HTTP_403_FORBIDDEN)

        report_key = (data.get("report_key") or "unit_wise").strip()
        if report_key not in ("unit_wise", "nmc_faculty", "annexure_a", "all_three"):
            return Response({"detail": "Invalid report_key."}, status=status.HTTP_400_BAD_REQUEST)

        filters = data.get("filters") or {}
        selected_ids = data.get("selected_ids") or []
        visible_columns = data.get("visible_columns")
        include_sensitive = request.user.has_report_sensitive_access

        keys = ["unit_wise", "nmc_faculty", "annexure_a"] if report_key == "all_three" else [report_key]
        payloads = [
            normalize_faculty_report(
                k,
                filters=filters,
                selected_ids=selected_ids,
                include_sensitive=include_sensitive,
                visible_columns=visible_columns if report_key != "all_three" else None,
            )
            for k in keys
        ]
        primary = payloads[0]
        month_cap = primary["month_name"].title()
        yr = primary["year"]

        if report_key == "unit_wise":
            base_name = f"VMCH_Unit_Wise_Faculty_{yr}"
        elif report_key == "nmc_faculty":
            base_name = f"VMCH_NMC_Faculty_{month_cap}_{yr}"
        elif report_key == "annexure_a":
            base_name = f"VMCH_Annexure_A_{yr}"
        else:
            base_name = f"VMCH_All_Faculty_Reports_{month_cap}_{yr}"

        ReportGenerationHistory.objects.create(
            reference_number=_gen_report_ref(),
            report_key=report_key,
            report_name=REPORT_TITLES.get(report_key, report_key),
            department_name=str(filters.get("department_name") or ""),
            unit_name=primary.get("unit_label", ""),
            reporting_period=f"{primary['month_name']} {yr}",
            generated_by=request.user,
            employee_count=primary["total_employees"],
            export_format=fmt,
            is_draft=primary["incomplete_count"] > 0,
            filters_snapshot=filters,
            employee_ids=selected_ids,
        )
        log_audit(
            request,
            "FACULTY_REPORT_EXPORTED",
            "FacultyReport",
            report_key,
            "success",
            {"format": fmt, "employee_count": primary["total_employees"]},
        )

        if fmt == "pdf":
            pdf_bytes = build_faculty_pdf(payloads)
            resp = HttpResponse(pdf_bytes, content_type="application/pdf")
            resp["Content-Disposition"] = f'attachment; filename="{base_name}.pdf"'
            resp["Cache-Control"] = "no-store, private"
            return resp

        xlsx_bytes = build_faculty_excel_workbook(payloads, blank=False)
        resp = HttpResponse(
            xlsx_bytes,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = f'attachment; filename="{base_name}.xlsx"'
        resp["Cache-Control"] = "no-store, private"
        return resp


class FacultyReportBlankTemplateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not request.user.has_faculty_report_view:
            return Response({"detail": "Faculty report view permission required."}, status=status.HTTP_403_FORBIDDEN)
        report_key = (request.query_params.get("report_key") or "all_three").strip()
        if report_key not in ("unit_wise", "nmc_faculty", "annexure_a", "all_three"):
            return Response({"detail": "Invalid report_key."}, status=status.HTTP_400_BAD_REQUEST)
        keys = ["unit_wise", "nmc_faculty", "annexure_a"] if report_key == "all_three" else [report_key]
        payloads = [normalize_faculty_report(k, selected_ids=[-1]) for k in keys]
        xlsx_bytes = build_faculty_excel_workbook(payloads, blank=True)
        fname = "VMCH_Blank_Report_Templates.xlsx" if report_key == "all_three" else f"VMCH_Blank_{report_key}.xlsx"
        resp = HttpResponse(
            xlsx_bytes,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = f'attachment; filename="{fname}"'
        return resp


class FacultyReportHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not request.user.has_faculty_report_view:
            return Response({"detail": "Faculty report view permission required."}, status=status.HTTP_403_FORBIDDEN)
        qs = ReportGenerationHistory.objects.select_related("generated_by").all()
        if request.query_params.get("report_key"):
            qs = qs.filter(report_key=request.query_params["report_key"])
        if request.query_params.get("export_format"):
            qs = qs.filter(export_format=request.query_params["export_format"])
        if request.query_params.get("department"):
            qs = qs.filter(department_name__icontains=request.query_params["department"])
        rows = [
            {
                "id": r.id,
                "reference_number": r.reference_number,
                "report_key": r.report_key,
                "report_name": r.report_name,
                "department_name": r.department_name,
                "unit_name": r.unit_name,
                "reporting_period": r.reporting_period,
                "generated_by_username": r.generated_by.username if r.generated_by else "system",
                "employee_count": r.employee_count,
                "export_format": r.export_format,
                "is_draft": r.is_draft,
                "filters_snapshot": r.filters_snapshot,
                "employee_ids": r.employee_ids,
                "created_at": r.created_at,
            }
            for r in qs[:200]
        ]
        return Response(rows)


class FacultyReportTemplateConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        FacultyReportTemplateConfig.ensure_defaults()
        qs = FacultyReportTemplateConfig.objects.all().order_by("report_key")
        return Response([
            {
                "report_key": c.report_key,
                "institution_heading": c.institution_heading,
                "report_heading": c.report_heading,
                "is_active": c.is_active,
                "font_size": c.font_size,
                "row_height": c.row_height,
                "margin_mm": c.margin_mm,
                "default_period": c.default_period,
                "required_fields": c.required_fields,
                "version": c.version,
                "updated_at": c.updated_at,
            }
            for c in qs
        ])

    def patch(self, request):
        if not request.user.has_report_template_manage:
            return Response({"detail": "Developer report template permission required."}, status=status.HTTP_403_FORBIDDEN)
        FacultyReportTemplateConfig.ensure_defaults()
        key = (request.data.get("report_key") or "").strip()
        cfg = FacultyReportTemplateConfig.objects.filter(report_key=key).first()
        if not cfg:
            return Response({"detail": "Template not found."}, status=status.HTTP_404_NOT_FOUND)
        if request.data.get("restore_defaults"):
            cfg.delete()
            FacultyReportTemplateConfig.ensure_defaults()
            return Response({"detail": "Restored default template settings."})
        for f in ("institution_heading", "report_heading", "is_active", "font_size", "row_height", "margin_mm", "default_period", "required_fields"):
            if f in request.data:
                setattr(cfg, f, request.data[f])
        cfg.version += 1
        cfg.updated_by = request.user
        cfg.save()
        log_audit(request, "REPORT_TEMPLATE_UPDATED", "FacultyReportTemplateConfig", key, "success", {"version": cfg.version})
        return Response({"detail": "Report template updated.", "version": cfg.version})
