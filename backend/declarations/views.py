import csv
import io
import re
from datetime import date, datetime

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from PIL import Image
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdministrator
from core.audit import log_audit
from employees.models import Employee
from reports.exporters import sanitize_csv_cell
from reports.importers import parse_uploaded_file
from .models import (
    DeclarationTemplateConfig,
    EmployeeDeclarationProfile,
    EmployeeEvidenceReference,
    EmployeeExperiencePeriod,
    EmployeeInspectionRecord,
    EmployeeQualification,
    EmployeeSalaryYear,
    EmployeeTeachingSession,
)
from .permissions import CanAccessDeclarations
from .serializers import (
    DeclarationTemplateConfigSerializer,
    EmployeeDeclarationProfileSerializer,
    EmployeeEvidenceReferenceSerializer,
    EmployeeExperiencePeriodSerializer,
    EmployeeInspectionRecordSerializer,
    EmployeeQualificationSerializer,
    EmployeeSalaryYearSerializer,
    EmployeeTeachingSessionSerializer,
)
from .services import (
    ALLOWED_FORMS,
    MAX_PHOTO_BYTES,
    combine_pdfs,
    render_declaration_pdf,
    serialize_employee_declaration,
    suggest_form_for_designation,
)


def _parse_iso_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return datetime.strptime(str(val).strip(), "%Y-%m-%d").date()
    except ValueError:
        return None


class DeclarationTemplateListView(APIView):
    permission_classes = [CanAccessDeclarations]

    def get(self, request):
        DeclarationTemplateConfig.ensure_defaults()
        qs = DeclarationTemplateConfig.objects.all().order_by("form_id")
        return Response(DeclarationTemplateConfigSerializer(qs, many=True).data)


class DeclarationTemplateApproveView(APIView):
    permission_classes = [IsAdministrator]

    def post(self, request, form_id):
        if form_id not in ALLOWED_FORMS:
            return Response({"detail": "Invalid form_id."}, status=status.HTTP_400_BAD_REQUEST)
        DeclarationTemplateConfig.ensure_defaults()
        cfg = DeclarationTemplateConfig.objects.get(form_id=form_id)
        approved = bool(request.data.get("is_approved", True))
        cfg.is_approved = approved
        cfg.version = (request.data.get("version") or cfg.version).strip()
        cfg.notes = request.data.get("notes", cfg.notes)
        cfg.approved_by = request.user if approved else None
        cfg.approved_at = timezone.now() if approved else None
        cfg.save()
        log_audit(
            request,
            action="DECLARATION_TEMPLATE_UPDATED",
            resource_type="DeclarationTemplate",
            resource_id=form_id,
            details={"is_approved": approved, "version": cfg.version},
        )
        return Response(DeclarationTemplateConfigSerializer(cfg).data)


class EmployeeDeclarationProfileView(APIView):
    permission_classes = [CanAccessDeclarations]

    def get(self, request, employee_id):
        emp = get_object_or_404(Employee.objects.select_related("department", "designation"), pk=employee_id)
        profile, _ = EmployeeDeclarationProfile.objects.get_or_create(employee=emp)

        data = {
            "employee_id": emp.id,
            "employee_code": emp.employee_id,
            "full_name": emp.full_name,
            "department_name": emp.department.name if emp.department else "",
            "designation_title": emp.designation.title if emp.designation else "",
            "profile": EmployeeDeclarationProfileSerializer(profile).data,
            "qualifications": EmployeeQualificationSerializer(emp.qualifications.all(), many=True).data,
            "experience_periods": EmployeeExperiencePeriodSerializer(emp.experience_periods.all(), many=True).data,
            "inspection_records": EmployeeInspectionRecordSerializer(emp.inspection_records.all(), many=True).data,
            "teaching_sessions": EmployeeTeachingSessionSerializer(emp.teaching_sessions.all(), many=True).data,
            "salary_years": [
                {
                    "id": s.id,
                    "financial_year": s.financial_year,
                    "assessment_year": s.assessment_year,
                    "form16_fy": s.form16_fy,
                    "form16_ay": s.form16_ay,
                    "monthly_data": s.monthly_data,
                }
                for s in emp.salary_years.all()
            ],
            "evidence_references": EmployeeEvidenceReferenceSerializer(emp.evidence_references.all(), many=True).data,
        }
        if request.query_params.get("reveal_sensitive") == "true":
            data["sensitive"] = {
                "aebas_id": profile.aebas_id,
                "pan": profile.pan,
                "aadhaar": profile.aadhaar,
                "hpr_id": profile.hpr_id,
                "abha_id": profile.abha_id,
            }
        return Response(data)

    @transaction.atomic
    def put(self, request, employee_id):
        emp = get_object_or_404(Employee, pk=employee_id)
        profile, _ = EmployeeDeclarationProfile.objects.get_or_create(employee=emp)
        payload = request.data or {}

        prof_data = payload.get("profile")
        if isinstance(prof_data, dict):
            ser = EmployeeDeclarationProfileSerializer(profile, data=prof_data, partial=True)
            ser.is_valid(raise_exception=True)
            validated = dict(ser.validated_data)
            for s_key in ("aebas_id", "pan", "aadhaar", "hpr_id", "abha_id"):
                if s_key in prof_data:
                    val = validated.pop(s_key, None)
                    setattr(profile, s_key, val)
            for k, v in validated.items():
                setattr(profile, k, v)
            profile.updated_by = request.user
            profile.save()

        if isinstance(payload.get("qualifications"), list):
            emp.qualifications.all().delete()
            for row in payload["qualifications"]:
                s = EmployeeQualificationSerializer(data=row)
                s.is_valid(raise_exception=True)
                s.save(employee=emp)

        if isinstance(payload.get("experience_periods"), list):
            emp.experience_periods.all().delete()
            for row in payload["experience_periods"]:
                s = EmployeeExperiencePeriodSerializer(data=row)
                s.is_valid(raise_exception=True)
                s.save(employee=emp)

        if isinstance(payload.get("inspection_records"), list):
            emp.inspection_records.all().delete()
            for row in payload["inspection_records"]:
                s = EmployeeInspectionRecordSerializer(data=row)
                s.is_valid(raise_exception=True)
                s.save(employee=emp)

        if isinstance(payload.get("teaching_sessions"), list):
            emp.teaching_sessions.all().delete()
            for row in payload["teaching_sessions"]:
                s = EmployeeTeachingSessionSerializer(data=row)
                s.is_valid(raise_exception=True)
                s.save(employee=emp)

        if isinstance(payload.get("salary_years"), list):
            for row in payload["salary_years"]:
                fy = (row.get("financial_year") or "").strip()
                if not fy:
                    continue
                obj, _ = EmployeeSalaryYear.objects.get_or_create(employee=emp, financial_year=fy)
                obj.assessment_year = (row.get("assessment_year") or "").strip()
                obj.form16_fy = (row.get("form16_fy") or "").strip()
                obj.form16_ay = (row.get("form16_ay") or "").strip()
                if isinstance(row.get("monthly_data"), dict):
                    obj.monthly_data = row["monthly_data"]
                obj.save()

        if isinstance(payload.get("evidence_references"), list):
            emp.evidence_references.all().delete()
            for row in payload["evidence_references"]:
                s = EmployeeEvidenceReferenceSerializer(data=row)
                s.is_valid(raise_exception=True)
                s.save(employee=emp)

        log_audit(
            request,
            action="DECLARATION_PROFILE_UPDATED",
            resource_type="Employee",
            resource_id=emp.employee_id,
            details={"sections": [k for k in payload.keys()]},
        )
        return self.get(request, employee_id)


class EmployeeDeclarationPhotoView(APIView):
    permission_classes = [CanAccessDeclarations]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, employee_id):
        emp = get_object_or_404(Employee, pk=employee_id)
        profile = getattr(emp, "declaration_profile", None)
        if not profile or not profile.photo:
            return Response({"detail": "No photo on record."}, status=status.HTTP_404_NOT_FOUND)
        with profile.photo.open("rb") as f:
            raw = f.read()
        img = Image.open(io.BytesIO(raw))
        fmt = (img.format or "JPEG").upper()
        ctype = "image/png" if fmt == "PNG" else "image/jpeg"
        resp = HttpResponse(raw, content_type=ctype)
        resp["Cache-Control"] = "no-store, private"
        return resp

    def post(self, request, employee_id):
        emp = get_object_or_404(Employee, pk=employee_id)
        uploaded = request.FILES.get("photo")
        if not uploaded:
            return Response({"detail": "No photo file provided."}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > MAX_PHOTO_BYTES:
            return Response({"detail": "Photo exceeds 2 MB limit."}, status=status.HTTP_400_BAD_REQUEST)
        raw = uploaded.read()
        try:
            img = Image.open(io.BytesIO(raw))
            img.verify()
            img = Image.open(io.BytesIO(raw))
            if (img.format or "").upper() not in ("PNG", "JPEG"):
                return Response({"detail": "Only PNG and JPEG photos are permitted."}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            return Response({"detail": "Invalid or unsupported image file."}, status=status.HTTP_400_BAD_REQUEST)

        uploaded.seek(0)
        profile, _ = EmployeeDeclarationProfile.objects.get_or_create(employee=emp)
        profile.photo = uploaded
        profile.updated_by = request.user
        profile.save()
        log_audit(
            request,
            action="DECLARATION_PHOTO_UPLOADED",
            resource_type="Employee",
            resource_id=emp.employee_id,
        )
        return Response({"has_photo": True})


class EmployeeDeclarationCompletenessView(APIView):
    permission_classes = [CanAccessDeclarations]

    def get(self, request, employee_id):
        emp = get_object_or_404(
            Employee.objects.select_related("department", "designation"), pk=employee_id
        )
        form_id = request.query_params.get("form_id") or suggest_form_for_designation(
            emp.designation.title if emp.designation else ""
        )
        if form_id not in ALLOWED_FORMS:
            return Response({"detail": "Invalid form_id."}, status=status.HTTP_400_BAD_REQUEST)

        academic_year = request.query_params.get("academic_year", "")
        financial_year = request.query_params.get("financial_year", "")
        as_of = _parse_iso_date(request.query_params.get("as_of_date")) or date.today()

        DeclarationTemplateConfig.ensure_defaults()
        tpl = DeclarationTemplateConfig.objects.get(form_id=form_id)
        serialized = serialize_employee_declaration(
            employee=emp,
            form_id=form_id,
            academic_year=academic_year,
            financial_year=financial_year,
            as_of_date=as_of,
            include_sensitive=False,
        )
        return Response(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "full_name": emp.full_name,
                "department_name": emp.department.name if emp.department else "",
                "designation_title": emp.designation.title if emp.designation else "",
                "suggested_form": suggest_form_for_designation(
                    emp.designation.title if emp.designation else ""
                ),
                "form_id": form_id,
                "template": DeclarationTemplateConfigSerializer(tpl).data,
                "completeness": serialized["completeness"],
                "has_photo": bool(getattr(getattr(emp, "declaration_profile", None), "photo", None)),
            }
        )


class DeclarationRenderPDFView(APIView):
    permission_classes = [CanAccessDeclarations]

    def post(self, request):
        emp_pk = request.data.get("employee_id")
        form_id = request.data.get("form_id")
        academic_year = (request.data.get("academic_year") or "").strip()
        financial_year = (request.data.get("financial_year") or "").strip()
        as_of = _parse_iso_date(request.data.get("as_of_date")) or date.today()
        draft_mode = bool(request.data.get("draft_mode", True))
        disposition = "inline" if request.data.get("inline", True) else "attachment"

        emp = get_object_or_404(
            Employee.objects.select_related("department", "designation"), pk=emp_pk
        )

        try:
            if form_id == "all_combined":
                pdfs = [
                    render_declaration_pdf(emp, fid, academic_year, financial_year, as_of, draft_mode)
                    for fid in ALLOWED_FORMS
                ]
                pdf_bytes = combine_pdfs(pdfs)
                safe_form = "all_declarations"
            elif form_id in ALLOWED_FORMS:
                pdf_bytes = render_declaration_pdf(emp, form_id, academic_year, financial_year, as_of, draft_mode)
                safe_form = form_id
            else:
                return Response({"detail": "Invalid form_id."}, status=status.HTTP_400_BAD_REQUEST)
        except PermissionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        safe_emp = re.sub(r"[^A-Za-z0-9_-]", "_", emp.employee_id)
        mode_tag = "DRAFT" if draft_mode else "FINAL"
        filename = f"{safe_emp}_{safe_form}_{mode_tag}.pdf"

        log_audit(
            request,
            action="DECLARATION_PDF_RENDERED",
            resource_type="EmployeeDeclaration",
            resource_id=emp.employee_id,
            details={
                "form_id": form_id,
                "academic_year": academic_year,
                "financial_year": financial_year,
                "draft_mode": draft_mode,
            },
        )

        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'{disposition}; filename="{filename}"'
        resp["Cache-Control"] = "no-store, private"
        return resp


class DeclarationImportTemplateView(APIView):
    """Non-sensitive declaration metadata bulk import templates (master, qualifications, experience, academic)."""

    permission_classes = [CanAccessDeclarations]

    TEMPLATES = {
        "master": {
            "filename": "Declaration_Import_Template",
            "sheet": "Declarations",
            "headers": [
                "employee_id", "appointment_type", "time_type", "work_from", "work_to",
                "private_practice_type", "met_attended", "mbbs_year", "mbbs_college",
                "mbbs_reg_no", "mbbs_council", "md_ms_subject", "md_ms_year",
                "md_ms_college", "pub_international", "pub_national",
            ],
            "sample": [
                "EMP-2025-0001", "Regular", "Full time", "08:30", "16:00",
                "Without Private practice", "Yes", "2013", "TEST Medical College",
                "TNMC-TEST-001", "Tamil Nadu Medical Council", "General Medicine",
                "2018", "TEST PG Institute", "2", "0",
            ],
            "dropdowns": {
                2: '"Regular,Contractual,Ad-hoc"',
                3: '"Full time,Part time"',
                6: '"Without Private practice,With Private practice"',
                7: '"Yes,No"',
            },
        },
        "qualifications": {
            "filename": "Employee_Qualifications_Import_Template",
            "sheet": "Qualifications",
            "headers": [
                "employee_id", "degree_type", "subject", "year", "college",
                "university", "reg_no", "reg_date", "council",
            ],
            "sample": [
                "EMP-2025-0001", "md_ms", "General Medicine", "2018",
                "TEST PG Institute", "TEST Health University", "TNMC-PG-001",
                "2018-06-15", "Tamil Nadu Medical Council",
            ],
            "dropdowns": {2: '"mbbs,md_ms,dm_mch,phd"'},
        },
        "experience": {
            "filename": "Employee_Experience_Import_Template",
            "sheet": "Experience",
            "headers": [
                "employee_id", "role_key", "department", "institution",
                "from_date", "to_date", "is_ongoing",
            ],
            "sample": [
                "EMP-2025-0001", "asst_prof", "General Medicine",
                "TEST Medical College", "2019-07-01", "2023-06-30", "No",
            ],
            "dropdowns": {
                2: '"jr,jr1,jr2,jr3,sr,tutor,asst_prof,assoc_prof,professor,other,graded,classified,advisor"',
                7: '"Yes,No"',
            },
        },
        "academic": {
            "filename": "Employee_Academic_Import_Template",
            "sheet": "Academic",
            "headers": [
                "employee_id", "met_attended", "met_regional_centre", "met_observership",
                "met_observer", "pub_international", "pub_national", "pub_state",
                "pub_books", "pub_chapters", "posters", "awards", "other_info",
            ],
            "sample": [
                "EMP-2025-0001", "Yes", "Yes", "No", "", "2", "1", "0", "0", "1",
                "2 National Posters", "Best Teacher Award (TEST)", "",
            ],
            "dropdowns": {2: '"Yes,No"', 3: '"Yes,No"', 4: '"Yes,No"'},
        },
    }

    def get(self, request):
        fmt = (request.query_params.get("file_format") or "xlsx").lower()
        t_type = (request.query_params.get("template_type") or "master").lower()
        spec = self.TEMPLATES.get(t_type, self.TEMPLATES["master"])
        headers = spec["headers"]
        sample = spec["sample"]

        if fmt == "csv":
            buf = io.StringIO()
            w = csv.writer(buf)
            w.writerow(headers)
            w.writerow([sanitize_csv_cell(v) for v in sample])
            resp = HttpResponse(buf.getvalue().encode("utf-8-sig"), content_type="text/csv; charset=utf-8")
            resp["Content-Disposition"] = f'attachment; filename="{spec["filename"]}.csv"'
            return resp

        from openpyxl.worksheet.datavalidation import DataValidation

        wb = Workbook()
        ws = wb.active
        ws.title = spec["sheet"]
        ws.append(headers)
        ws.append(sample)
        fill = PatternFill(start_color="153E75", end_color="153E75", fill_type="solid")
        font = Font(bold=True, color="FFFFFF")
        for idx in range(1, len(headers) + 1):
            c = ws.cell(row=1, column=idx)
            c.fill = fill
            c.font = font
            ws.column_dimensions[get_column_letter(idx)].width = 22
            ws.cell(row=2, column=idx).number_format = "@"

        for col_idx, formula in spec.get("dropdowns", {}).items():
            dv = DataValidation(type="list", formula1=formula, allow_blank=True)
            col_let = get_column_letter(col_idx)
            ws.add_data_validation(dv)
            dv.add(f"{col_let}2:{col_let}500")

        ws_info = wb.create_sheet("Instructions")
        ws_info.append([f"VMCH Non-Sensitive {spec['sheet']} Import Instructions"])
        ws_info.append(["1. Keyed by existing employee_id. Sensitive IDs (PAN, Aadhaar, AEBAS, HPR, ABHA), salary, and proofs are excluded."])
        ws_info.append(["2. Empty spreadsheet cells will NOT overwrite already-populated employee fields."])
        ws_info.append(["3. Sample row is clearly synthetic TEST data. Preserve leading zeros by keeping IDs as text."])
        out = io.BytesIO()
        wb.save(out)
        resp = HttpResponse(
            out.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        resp["Content-Disposition"] = f'attachment; filename="{spec["filename"]}.xlsx"'
        return resp


class DeclarationImportPreviewView(APIView):
    permission_classes = [CanAccessDeclarations]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            headers, raw_rows = parse_uploaded_file(uploaded)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        t_type = (request.data.get("template_type") or "").lower()
        if not t_type:
            hset = set(headers)
            if "degree_type" in hset:
                t_type = "qualifications"
            elif "role_key" in hset:
                t_type = "experience"
            elif "met_regional_centre" in hset or "posters" in hset:
                t_type = "academic"
            else:
                t_type = "master"

        emp_map = {e.employee_id: e for e in Employee.objects.all()}
        rows = []
        valid_count = invalid_count = 0
        for idx, raw in enumerate(raw_rows, start=2):
            emp_id = (raw.get("employee_id") or "").strip()
            errors = []
            if not emp_id:
                errors.append("Missing employee_id")
            elif emp_id not in emp_map:
                errors.append(f"Unknown employee_id: {emp_id}")

            if t_type == "master":
                appt = (raw.get("appointment_type") or "").strip()
                if appt and appt not in ("Regular", "Contractual", "Ad-hoc"):
                    errors.append("appointment_type must be Regular, Contractual, or Ad-hoc")
            elif t_type == "qualifications":
                deg = (raw.get("degree_type") or "").strip()
                if deg not in ("mbbs", "md_ms", "dm_mch", "phd"):
                    errors.append("degree_type must be mbbs, md_ms, dm_mch, or phd")
            elif t_type == "experience":
                fd = (raw.get("from_date") or "").strip()
                td = (raw.get("to_date") or "").strip()
                if fd:
                    try:
                        date.fromisoformat(fd)
                    except ValueError:
                        errors.append("from_date must be YYYY-MM-DD")
                if td:
                    try:
                        date.fromisoformat(td)
                    except ValueError:
                        errors.append("to_date must be YYYY-MM-DD")

            if errors:
                invalid_count += 1
                rows.append({"row_num": idx, "status": "invalid", "errors": errors, "data": raw})
            else:
                valid_count += 1
                rows.append({"row_num": idx, "status": "valid", "errors": [], "data": raw})

        return Response({
            "template_type": t_type,
            "total_rows": len(rows),
            "valid_count": valid_count,
            "invalid_count": invalid_count,
            "headers": headers,
            "rows": rows,
        })


class DeclarationImportCommitView(APIView):
    permission_classes = [CanAccessDeclarations]

    @staticmethod
    def _parse_bool(val: str):
        s = (val or "").strip().lower()
        if s in ("yes", "true", "1"):
            return True
        if s in ("no", "false", "0"):
            return False
        return None

    @transaction.atomic
    def post(self, request):
        rows = request.data.get("rows") or []
        t_type = (request.data.get("template_type") or "master").lower()
        dup_mode = (request.data.get("duplicate_mode") or "update").lower()
        if dup_mode == "cancel":
            return Response({"detail": "Import cancelled by user.", "updated_count": 0, "failed_count": 0})

        updated = failed = skipped = 0
        errors = []
        for item in rows:
            if item.get("status") != "valid":
                failed += 1
                errors.append({"row_num": item.get("row_num"), "reason": "; ".join(item.get("errors") or ["Invalid"])})
                continue
            d = item.get("data") or {}
            emp = Employee.objects.filter(employee_id=(d.get("employee_id") or "").strip()).first()
            if not emp:
                failed += 1
                continue
            prof, _ = EmployeeDeclarationProfile.objects.get_or_create(employee=emp)

            if t_type == "qualifications":
                deg = (d.get("degree_type") or "").strip()
                existing_q = EmployeeQualification.objects.filter(employee=emp, degree_type=deg).first()
                if existing_q and dup_mode == "skip":
                    skipped += 1
                    continue
                defaults = {}
                for k in ("subject", "college", "university", "reg_no", "council"):
                    if (d.get(k) or "").strip():
                        defaults[k] = d[k].strip()
                if str(d.get("year", "")).strip().isdigit():
                    defaults["year"] = int(str(d["year"]).strip())
                if (d.get("reg_date") or "").strip():
                    defaults["reg_date"] = date.fromisoformat(d["reg_date"].strip())
                EmployeeQualification.objects.update_or_create(employee=emp, degree_type=deg, defaults=defaults)
                updated += 1
                continue

            if t_type == "experience":
                fd = date.fromisoformat(d["from_date"].strip()) if (d.get("from_date") or "").strip() else None
                td = date.fromisoformat(d["to_date"].strip()) if (d.get("to_date") or "").strip() else None
                rk = (d.get("role_key") or "asst_prof").strip()
                inst = (d.get("institution") or "").strip()
                if dup_mode == "skip" and EmployeeExperiencePeriod.objects.filter(employee=emp, role_key=rk, from_date=fd, institution=inst).exists():
                    skipped += 1
                    continue
                EmployeeExperiencePeriod.objects.create(
                    employee=emp,
                    role_key=rk,
                    department=(d.get("department") or "").strip(),
                    institution=inst,
                    from_date=fd,
                    to_date=td,
                    is_ongoing=bool(self._parse_bool(d.get("is_ongoing", ""))),
                )
                updated += 1
                continue

            if t_type == "academic":
                for bk in ("met_attended", "met_regional_centre", "met_observership"):
                    parsed = self._parse_bool(d.get(bk, ""))
                    if parsed is not None:
                        setattr(prof, bk, parsed)
                for sk in ("met_observer", "posters", "awards", "other_info"):
                    if (d.get(sk) or "").strip():
                        setattr(prof, sk, d[sk].strip())
                for ik in ("pub_international", "pub_national", "pub_state", "pub_books", "pub_chapters"):
                    if str(d.get(ik, "")).strip().isdigit():
                        setattr(prof, ik, int(str(d[ik]).strip()))
                prof.updated_by = request.user
                prof.save()
                updated += 1
                continue

            # Default: master
            for k in ("appointment_type", "time_type", "work_from", "work_to", "private_practice_type"):
                if (d.get(k) or "").strip():
                    setattr(prof, k, d[k].strip())
            met_parsed = self._parse_bool(d.get("met_attended", ""))
            if met_parsed is not None:
                prof.met_attended = met_parsed
            for pk in ("pub_international", "pub_national"):
                if str(d.get(pk, "")).strip().isdigit():
                    setattr(prof, pk, int(str(d[pk]).strip()))
            prof.updated_by = request.user
            prof.save()

            if (d.get("mbbs_college") or "").strip() or (d.get("mbbs_year") or "").strip():
                mbbs_def = {}
                if str(d.get("mbbs_year", "")).strip().isdigit():
                    mbbs_def["year"] = int(str(d["mbbs_year"]).strip())
                if (d.get("mbbs_college") or "").strip():
                    mbbs_def["college"] = d["mbbs_college"].strip()
                if (d.get("mbbs_reg_no") or "").strip():
                    mbbs_def["reg_no"] = d["mbbs_reg_no"].strip()
                if (d.get("mbbs_council") or "").strip():
                    mbbs_def["council"] = d["mbbs_council"].strip()
                EmployeeQualification.objects.update_or_create(employee=emp, degree_type="mbbs", defaults=mbbs_def)

            if (d.get("md_ms_subject") or "").strip() or (d.get("md_ms_college") or "").strip():
                md_def = {}
                if (d.get("md_ms_subject") or "").strip():
                    md_def["subject"] = d["md_ms_subject"].strip()
                if str(d.get("md_ms_year", "")).strip().isdigit():
                    md_def["year"] = int(str(d["md_ms_year"]).strip())
                if (d.get("md_ms_college") or "").strip():
                    md_def["college"] = d["md_ms_college"].strip()
                EmployeeQualification.objects.update_or_create(employee=emp, degree_type="md_ms", defaults=md_def)
            updated += 1

        log_audit(
            request,
            action="DECLARATION_DATA_IMPORTED",
            resource_type="EmployeeDeclaration",
            resource_id=t_type,
            outcome="success",
            details={"template_type": t_type, "updated_count": updated, "skipped_count": skipped, "failed_count": failed},
        )
        return Response({"updated_count": updated, "skipped_count": skipped, "failed_count": failed, "errors": errors})
