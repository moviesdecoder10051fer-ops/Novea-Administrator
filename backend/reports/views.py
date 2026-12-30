import json
from datetime import date as dt_date
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanWriteRecords
from core.audit import log_audit
from core.calculations import calculate_employee_experience, calculate_student_progression, derive_student_batch
from core.models import AcademicYear, Course, Department, Designation, InstitutionSettings, ReportSettings
from employees.models import Employee
from employees.serializers import EmployeeSerializer
from students.models import PGStudent
from students.serializers import PGStudentSerializer
from .exporters import build_csv_bytes, build_docx_bytes, build_pdf_bytes, build_xlsx_bytes
from .importers import (
    EMPLOYEE_IMPORT_FIELDS,
    STUDENT_IMPORT_FIELDS,
    build_import_template,
    parse_uploaded_file,
    suggest_mapping,
    validate_employee_rows,
    validate_student_rows,
)
from .models import DocumentTemplate, ExportHistory

EMPLOYEE_COLUMNS = [
    ("employee_id", "Employee ID"),
    ("full_name", "Full Name"),
    ("department_name", "Department"),
    ("designation_title", "Designation"),
    ("employee_category", "Category"),
    ("employment_type", "Employment Type"),
    ("employment_status", "Status"),
    ("date_of_joining", "Date of Joining"),
    ("contact_number", "Contact Number"),
    ("email", "Email"),
    ("qualification", "Qualification"),
    ("calculated_experience", "Experience"),
    ("gender", "Gender"),
    ("date_of_birth", "Date of Birth"),
    ("address", "Address"),
    ("remarks", "Remarks"),
    ("unit_name", "Unit"),
    ("salutation", "Salutation"),
    ("current_position_joining_date", "Current Position Joining Date"),
    ("nature_of_employment", "Nature of Employment"),
    ("nmc_teq_status", "NMC TEQ Status"),
]

EMPLOYEE_TEXT_KEYS = {"employee_id", "contact_number"}

STUDENT_COLUMNS = [
    ("student_id", "Student ID"),
    ("registration_number", "Registration No."),
    ("admission_number", "Admission No."),
    ("full_name", "Full Name"),
    ("batch", "Batch"),
    ("current_study_year", "Current Study Year"),
    ("academic_year_label", "Admission Academic Year"),
    ("current_academic_year", "Current Academic Year"),
    ("calculated_academic_year", "Academic Progression"),
    ("course_name", "Course"),
    ("course_duration", "Course Duration"),
    ("expected_completion_date", "Expected Completion Date"),
    ("department_name", "Department"),
    ("specialization", "Specialization"),
    ("date_of_joining", "Joining Date"),
    ("admission_status", "Admission Status"),
    ("student_status", "Status"),
    ("contact_number", "Mobile Number"),
    ("email", "Email"),
    ("previous_qualification", "Previous Qualification"),
    ("previous_institution", "Previous Institution"),
    ("gender", "Gender"),
    ("date_of_birth", "Date of Birth"),
    ("address", "Address"),
    ("remarks", "Remarks"),
]

STUDENT_TEXT_KEYS = {"student_id", "registration_number", "admission_number", "contact_number"}


def _filter_employees(params):
    qs = Employee.objects.select_related("department", "unit", "designation").filter(is_archived=False)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(employee_id__icontains=search)
            | Q(full_name__icontains=search)
            | Q(email__icontains=search)
            | Q(contact_number__icontains=search)
            | Q(department__name__icontains=search)
            | Q(unit__unit_name__icontains=search)
            | Q(designation__title__icontains=search)
        )
    if params.get("employee_id"):
        qs = qs.filter(id=params["employee_id"])
    if params.get("department"):
        qs = qs.filter(department_id=params["department"])
    if params.get("unit"):
        qs = qs.filter(unit_id=params["unit"])
    if params.get("designation"):
        qs = qs.filter(designation_id=params["designation"])
    if params.get("employee_category"):
        qs = qs.filter(employee_category__iexact=str(params["employee_category"]).strip())
    if params.get("employment_type"):
        qs = qs.filter(employment_type=params["employment_type"])
    if params.get("is_teaching") in ("true", "false", True, False):
        val = params["is_teaching"] in ("true", True)
        qs = qs.filter(is_teaching=val)
    if params.get("employment_status"):
        qs = qs.filter(employment_status=params["employment_status"])
    d_from = params.get("date_from") or params.get("joining_from")
    d_to = params.get("date_to") or params.get("joining_to")
    d_type = params.get("date_type") or "date_of_joining"
    d_field = d_type if d_type in ("date_of_joining", "current_position_joining_date", "relieving_date") else "date_of_joining"
    if d_from:
        qs = qs.filter(**{f"{d_field}__gte": d_from})
    if d_to:
        qs = qs.filter(**{f"{d_field}__lte": d_to})

    scope = params.get("scope", "filtered")
    if scope == "selected":
        ids = params.get("selected_ids") or []
        if isinstance(ids, str):
            ids = [x.strip() for x in ids.split(",") if x.strip()]
        qs = qs.filter(id__in=ids)
    elif scope in ("page", "current_page"):
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", 30))
        start = max(0, (page - 1) * page_size)
        qs = qs[start : start + page_size]

    return qs


def _filter_students(params):
    qs = PGStudent.objects.select_related("academic_year", "course", "department").filter(is_archived=False)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(student_id__icontains=search)
            | Q(registration_number__icontains=search)
            | Q(full_name__icontains=search)
            | Q(email__icontains=search)
            | Q(batch_label__icontains=search)
            | Q(academic_year__label__icontains=search)
            | Q(course__name__icontains=search)
            | Q(department__name__icontains=search)
        )
    if params.get("student_id"):
        qs = qs.filter(id=params["student_id"])
    if params.get("academic_year"):
        qs = qs.filter(academic_year_id=params["academic_year"])
    if params.get("department"):
        qs = qs.filter(department_id=params["department"])
    if params.get("course"):
        qs = qs.filter(course_id=params["course"])
    if params.get("specialization"):
        qs = qs.filter(specialization__icontains=params["specialization"].strip())
    if params.get("student_status"):
        qs = qs.filter(student_status=params["student_status"])
    s_from = params.get("date_from") or params.get("joining_from")
    s_to = params.get("date_to") or params.get("joining_to")
    if s_from:
        qs = qs.filter(date_of_joining__gte=s_from)
    if s_to:
        qs = qs.filter(date_of_joining__lte=s_to)

    # Batch & study-year filtering (supports explicit or derived batch and multiple comma-separated batches)
    raw_batches = params.get("batches") or params.get("batch")
    target_batches: list[str] = []
    if raw_batches:
        if isinstance(raw_batches, list):
            target_batches = [str(b).strip().replace("-", "–") for b in raw_batches if str(b).strip()]
        else:
            target_batches = [b.strip().replace("-", "–") for b in str(raw_batches).split(",") if b.strip()]
    target_study_year = (params.get("study_year") or "").strip()
    if target_batches or target_study_year:
        inst = InstitutionSettings.get_solo()
        matched_ids = []
        for s in qs:
            sd = s.academic_start_date or (s.academic_year.start_date if s.academic_year else s.date_of_joining)
            dur = s.programme_duration_years or (s.course.duration_years if s.course else 3)
            b_val = derive_student_batch(
                explicit_batch_label=s.batch_label,
                academic_start_date=sd,
                admission_academic_year_label=s.academic_year.label if s.academic_year else "",
                programme_duration_years=dur,
                calendar_start_month=inst.academic_year_start_month,
                calendar_start_day=inst.academic_year_start_day,
            )["batch"]
            if target_batches and b_val not in target_batches:
                continue
            if target_study_year:
                sy_val = calculate_student_progression(
                    academic_start_date=sd,
                    programme_duration_years=dur,
                    progression_exception=s.progression_exception,
                    progression_offset_years=s.progression_offset_years,
                    completion_confirmed=s.completion_confirmed,
                    student_status=s.student_status,
                    calendar_start_month=inst.academic_year_start_month,
                    calendar_start_day=inst.academic_year_start_day,
                )["study_year_label"]
                if sy_val != target_study_year:
                    continue
            matched_ids.append(s.id)
        qs = qs.filter(id__in=matched_ids)

    scope = params.get("scope", "filtered")
    if scope == "selected":
        ids = params.get("selected_ids") or []
        if isinstance(ids, str):
            ids = [x.strip() for x in ids.split(",") if x.strip()]
        qs = qs.filter(id__in=ids)
    elif scope in ("page", "current_page"):
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", 30))
        start = max(0, (page - 1) * page_size)
        qs = qs[start : start + page_size]

    return qs


def _extract_emp_value(emp: Employee, key: str):
    if key == "department_name":
        return emp.department.name if emp.department else ""
    if key == "unit_name":
        return emp.unit.unit_name if emp.unit else ""
    if key == "designation_title":
        return emp.designation.title if emp.designation else ""
    if key == "calculated_experience":
        return calculate_employee_experience(
            emp.date_of_joining,
            employment_end_date=emp.employment_end_date,
            employment_status=emp.employment_status,
        )["display"]
    return getattr(emp, key, "")


def _extract_stu_value(stu: PGStudent, key: str):
    if key == "academic_year_label":
        return stu.academic_year.label if stu.academic_year else ""
    if key == "course_name":
        return stu.course.name if stu.course else ""
    if key == "department_name":
        return stu.department.name if stu.department else ""
    if key in ("batch", "course_duration", "expected_completion_date"):
        inst = InstitutionSettings.get_solo()
        start_date = stu.academic_start_date or (stu.academic_year.start_date if stu.academic_year else stu.date_of_joining)
        duration = stu.programme_duration_years or (stu.course.duration_years if stu.course else 3)
        b_info = derive_student_batch(
            explicit_batch_label=stu.batch_label,
            academic_start_date=start_date,
            admission_academic_year_label=stu.academic_year.label if stu.academic_year else "",
            programme_duration_years=duration,
            calendar_start_month=inst.academic_year_start_month,
            calendar_start_day=inst.academic_year_start_day,
        )
        if key == "batch":
            return b_info["batch"]
        if key == "course_duration":
            return b_info["duration_display"]
        return b_info["expected_completion_date"]
    if key in ("calculated_academic_year", "current_study_year", "current_academic_year"):
        inst = InstitutionSettings.get_solo()
        start_date = stu.academic_start_date or (stu.academic_year.start_date if stu.academic_year else stu.date_of_joining)
        duration = stu.programme_duration_years or (stu.course.duration_years if stu.course else 3)
        prog = calculate_student_progression(
            academic_start_date=start_date,
            programme_duration_years=duration,
            progression_exception=stu.progression_exception,
            progression_offset_years=stu.progression_offset_years,
            completion_confirmed=stu.completion_confirmed,
            student_status=stu.student_status,
            calendar_start_month=inst.academic_year_start_month,
            calendar_start_day=inst.academic_year_start_day,
        )
        if key == "current_study_year":
            return prog["study_year_label"]
        if key == "current_academic_year":
            return prog["current_academic_period"]
        return prog["display"]
    return getattr(stu, key, "")


class EmployeeReportPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        total_records = Employee.objects.filter(is_archived=False).count()
        qs = _filter_employees(request.query_params)
        filtered_count = qs.count()
        try:
            page = max(int(request.query_params.get("page") or 1), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = int(request.query_params.get("page_size") or 30)
        except (TypeError, ValueError):
            page_size = 30
        page_size = min(max(page_size, 1), 500)
        total_pages = max((filtered_count + page_size - 1) // page_size, 1)
        if page > total_pages:
            page = total_pages
        start = (page - 1) * page_size
        records = list(qs[start : start + page_size])
        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()

        log_audit(
            request,
            action="REPORT_GENERATED",
            resource_type="EmployeeReport",
            details={"count": len(records), "report_type": request.query_params.get("report_type", "summary")},
        )

        return Response(
            {
                "records": EmployeeSerializer(records, many=True).data,
                "total_count": filtered_count,
                "total_records": total_records,
                "filtered_count": filtered_count,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "summary": {
                    "active": qs.filter(employment_status="Active").count(),
                    "inactive": qs.exclude(employment_status="Active").count(),
                    "by_department": list(
                        qs.values("department__name").annotate(count=Count("id")).order_by("-count")
                    ),
                },
                "institution": {
                    "institution_name": inst.institution_name,
                    "short_name": inst.short_name,
                    "address": inst.address,
                    "logo_url": request.build_absolute_uri(inst.logo.url) if inst.logo else None,
                },
                "report_settings": {
                    "report_header": rep.report_header,
                    "report_footer": rep.report_footer,
                    "signature_left_label": rep.signature_left_label,
                    "signature_center_label": rep.signature_center_label,
                    "signature_right_label": rep.signature_right_label,
                    "default_paper_size": rep.default_paper_size,
                    "default_orientation": rep.default_orientation,
                },
                "generated_at": timezone.now().isoformat(),
            }
        )


class PGStudentReportPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        total_records = PGStudent.objects.filter(is_archived=False).count()
        qs = _filter_students(request.query_params)
        filtered_count = qs.count()
        try:
            page = max(int(request.query_params.get("page") or 1), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = int(request.query_params.get("page_size") or 30)
        except (TypeError, ValueError):
            page_size = 30
        page_size = min(max(page_size, 1), 500)
        total_pages = max((filtered_count + page_size - 1) // page_size, 1)
        if page > total_pages:
            page = total_pages
        start = (page - 1) * page_size
        records = list(qs[start : start + page_size])
        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()

        log_audit(
            request,
            action="REPORT_GENERATED",
            resource_type="PGStudentReport",
            details={"count": len(records), "report_type": request.query_params.get("report_type", "summary")},
        )

        available_batches = sorted(
            {
                derive_student_batch(
                    explicit_batch_label=s.batch_label,
                    academic_start_date=s.academic_start_date or (s.academic_year.start_date if s.academic_year else s.date_of_joining),
                    admission_academic_year_label=s.academic_year.label if s.academic_year else "",
                    programme_duration_years=s.programme_duration_years or (s.course.duration_years if s.course else 3),
                    calendar_start_month=inst.academic_year_start_month,
                    calendar_start_day=inst.academic_year_start_day,
                )["batch"]
                for s in PGStudent.objects.select_related("academic_year", "course").filter(is_archived=False)
            }
            - {""}
        )

        return Response(
            {
                "records": PGStudentSerializer(records, many=True).data,
                "available_batches": available_batches,
                "total_count": filtered_count,
                "total_records": total_records,
                "filtered_count": filtered_count,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "summary": {
                    "active": qs.filter(student_status="Active").count(),
                    "by_course": list(
                        qs.values("course__name").annotate(count=Count("id")).order_by("-count")
                    ),
                    "by_academic_year": list(
                        qs.values("academic_year__label").annotate(count=Count("id")).order_by("-academic_year__label")
                    ),
                },
                "institution": {
                    "institution_name": inst.institution_name,
                    "short_name": inst.short_name,
                    "address": inst.address,
                    "logo_url": request.build_absolute_uri(inst.logo.url) if inst.logo else None,
                },
                "report_settings": {
                    "report_header": rep.report_header,
                    "report_footer": rep.report_footer,
                    "signature_left_label": rep.signature_left_label,
                    "signature_center_label": rep.signature_center_label,
                    "signature_right_label": rep.signature_right_label,
                    "default_paper_size": rep.default_paper_size,
                    "default_orientation": rep.default_orientation,
                },
                "generated_at": timezone.now().isoformat(),
            }
        )


class BaseExportView(APIView):
    permission_classes = [IsAuthenticated]
    module_name = ""
    all_columns = []
    text_keys = set()

    def get_records(self, params):
        raise NotImplementedError

    def extract_value(self, obj, key):
        raise NotImplementedError

    def post(self, request):
        params = request.data or {}
        return self._export(request, params)

    def get(self, request):
        return self._export(request, request.query_params)

    def _export(self, request, params):
        fmt = (params.get("format") or "xlsx").lower()
        if fmt not in ("xlsx", "pdf", "csv", "docx"):
            return Response({"detail": "Unsupported export format."}, status=status.HTTP_400_BAD_REQUEST)

        requested_cols = params.get("columns")
        if isinstance(requested_cols, str):
            requested_cols = [c.strip() for c in requested_cols.split(",") if c.strip()]

        col_map = dict(self.all_columns)
        if requested_cols:
            selected_cols = [(k, col_map[k]) for k in requested_cols if k in col_map]
        else:
            selected_cols = self.all_columns

        if not selected_cols:
            selected_cols = self.all_columns[:8]

        headers = [label for _, label in selected_cols]
        keys = [k for k, _ in selected_cols]
        text_col_indices = {idx for idx, k in enumerate(keys) if k in self.text_keys}

        records = list(self.get_records(params))
        rows = [[self.extract_value(rec, k) for k in keys] for rec in records]

        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()
        report_title = params.get("report_title") or f"{self.module_name.title()} Export"
        orientation = params.get("orientation") or rep.default_orientation
        include_sig = str(params.get("include_signatures", "true")).lower() in ("true", "1", "yes")
        scope = params.get("scope", "filtered")

        timestamp = timezone.now().strftime("%Y%m%d_%H%M%S")
        filename = f"{self.module_name}_{timestamp}.{fmt}"

        if fmt == "csv":
            payload = build_csv_bytes(headers, rows)
            content_type = "text/csv; charset=utf-8"
        elif fmt == "docx":
            payload = build_docx_bytes(
                institution_name=inst.institution_name,
                report_title=report_title,
                headers=headers,
                rows=rows,
                orientation=orientation,
            )
            content_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        elif fmt == "xlsx":
            payload = build_xlsx_bytes(
                sheet_title=self.module_name.title(),
                institution_name=inst.institution_name,
                report_title=report_title,
                headers=headers,
                rows=rows,
                text_columns=text_col_indices,
            )
            content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        else:
            logo_path = inst.logo.path if (rep.include_logo and inst.logo) else None
            payload = build_pdf_bytes(
                institution_name=inst.institution_name,
                institution_address=inst.address,
                report_title=report_title,
                report_header=rep.report_header,
                report_footer=rep.report_footer,
                headers=headers,
                rows=rows,
                orientation=orientation,
                include_signatures=include_sig,
                signature_labels=(
                    rep.signature_left_label,
                    rep.signature_center_label,
                    rep.signature_right_label,
                ),
                logo_path=logo_path,
            )
            content_type = "application/pdf"

        ExportHistory.objects.create(
            user=request.user,
            module=self.module_name,
            export_format=fmt,
            scope=scope,
            record_count=len(rows),
            file_name=filename,
        )
        log_audit(
            request,
            action="DATA_EXPORTED",
            resource_type=self.module_name,
            details={"format": fmt, "scope": scope, "record_count": len(rows), "file_name": filename},
        )

        response = HttpResponse(payload, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["X-Record-Count"] = str(len(rows))
        return response


class EmployeeExportView(BaseExportView):
    module_name = "employees"
    all_columns = EMPLOYEE_COLUMNS
    text_keys = EMPLOYEE_TEXT_KEYS

    def get_records(self, params):
        return _filter_employees(params)

    def extract_value(self, obj, key):
        return _extract_emp_value(obj, key)


class PGStudentExportView(BaseExportView):
    module_name = "students"
    all_columns = STUDENT_COLUMNS
    text_keys = STUDENT_TEXT_KEYS

    def get_records(self, params):
        return _filter_students(params)

    def extract_value(self, obj, key):
        return _extract_stu_value(obj, key)


class ExportHistorySerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = ExportHistory
        fields = ["id", "username", "module", "export_format", "scope", "record_count", "file_name", "created_at"]


class ExportHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ExportHistory.objects.select_related("user").all()[:50]
    serializer_class = ExportHistorySerializer
    permission_classes = [IsAuthenticated]


class DocumentTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentTemplate
        fields = "__all__"


class DocumentTemplateViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = DocumentTemplate.objects.filter(is_active=True)
    serializer_class = DocumentTemplateSerializer
    permission_classes = [IsAuthenticated]


class ImportTemplateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, module):
        if module not in ("employees", "students"):
            return Response({"detail": "Invalid module."}, status=status.HTTP_400_BAD_REQUEST)
        fmt = (request.query_params.get("file_format") or request.query_params.get("fmt") or "xlsx").lower()
        mode = (request.query_params.get("mode") or "sample").lower()
        if fmt not in ("xlsx", "csv"):
            return Response({"detail": "Format must be xlsx or csv."}, status=status.HTTP_400_BAD_REQUEST)
        payload = build_import_template(module, fmt, mode=mode)
        ctype = (
            "text/csv; charset=utf-8"
            if fmt == "csv"
            else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        prefix = "Employee_Import_Template" if module == "employees" else "Student_Import_Template"
        resp = HttpResponse(payload, content_type=ctype)
        resp["Content-Disposition"] = f'attachment; filename="{prefix}.{fmt}"'
        return resp


class ImportPreviewView(APIView):
    permission_classes = [CanWriteRecords]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, module):
        if module not in ("employees", "students"):
            return Response({"detail": "Invalid module."}, status=status.HTTP_400_BAD_REQUEST)

        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            headers, raw_rows = parse_uploaded_file(uploaded)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        custom_mapping = request.data.get("mapping")
        if isinstance(custom_mapping, str) and custom_mapping.strip():
            try:
                custom_mapping = json.loads(custom_mapping)
            except json.JSONDecodeError:
                custom_mapping = None

        mapping = custom_mapping if isinstance(custom_mapping, dict) else suggest_mapping(headers, module)
        validation = (
            validate_employee_rows(raw_rows, mapping)
            if module == "employees"
            else validate_student_rows(raw_rows, mapping)
        )
        fields_meta = [
            {"key": k, "label": lbl, "required": req}
            for k, lbl, req in (EMPLOYEE_IMPORT_FIELDS if module == "employees" else STUDENT_IMPORT_FIELDS)
        ]

        return Response(
            {
                "module": module,
                "filename": uploaded.name,
                "headers": headers,
                "mapping": mapping,
                "fields": fields_meta,
                "raw_rows": raw_rows[:2000],
                **validation,
            }
        )


class ImportCommitView(APIView):
    permission_classes = [CanWriteRecords]

    def post(self, request, module):
        if module not in ("employees", "students"):
            return Response({"detail": "Invalid module."}, status=status.HTTP_400_BAD_REQUEST)

        duplicate_mode = request.data.get("duplicate_mode", "skip")
        if duplicate_mode not in ("skip", "update", "cancel"):
            return Response({"detail": "Invalid duplicate_mode."}, status=status.HTTP_400_BAD_REQUEST)

        rows = request.data.get("rows") or []
        if not isinstance(rows, list) or not rows:
            return Response({"detail": "No rows supplied for import."}, status=status.HTTP_400_BAD_REQUEST)

        has_duplicates = any(r.get("status") == "duplicate" for r in rows)
        if duplicate_mode == "cancel" and has_duplicates:
            log_audit(
                request,
                action="DATA_IMPORT_CANCELLED",
                resource_type=module,
                details={"reason": "Duplicates detected and duplicate_mode=cancel"},
            )
            return Response(
                {
                    "cancelled": True,
                    "created_count": 0,
                    "updated_count": 0,
                    "skipped_count": 0,
                    "failed_count": 0,
                    "errors": [],
                    "detail": "Import cancelled because duplicate records were detected.",
                }
            )

        created_count = updated_count = skipped_count = failed_count = 0
        errors = []

        with transaction.atomic():
            for item in rows:
                row_num = item.get("row_num")
                row_status = item.get("status")
                data = item.get("data") or {}
                ident = data.get("employee_id") or data.get("registration_number") or data.get("email") or f"Row {row_num}"

                if row_status == "invalid":
                    failed_count += 1
                    errors.append({
                        "row_num": row_num,
                        "identifier": ident,
                        "reason": "; ".join(item.get("errors") or ["Invalid row"]),
                    })
                    continue

                if row_status == "duplicate":
                    if duplicate_mode == "skip":
                        skipped_count += 1
                        continue
                    # duplicate_mode == "update"
                    if module == "employees":
                        existing = (
                            Employee.objects.filter(employee_id=data.get("employee_id")).first()
                            if data.get("employee_id")
                            else None
                        ) or Employee.objects.filter(email__iexact=data.get("email", "")).first()
                        if not existing:
                            skipped_count += 1
                            continue
                        ser = EmployeeSerializer(existing, data=data, partial=True)
                    else:
                        existing = (
                            PGStudent.objects.filter(student_id=data.get("student_id")).first()
                            if data.get("student_id")
                            else None
                        ) or (
                            PGStudent.objects.filter(registration_number=data.get("registration_number")).first()
                            if data.get("registration_number")
                            else None
                        ) or PGStudent.objects.filter(email__iexact=data.get("email", "")).first()
                        if not existing:
                            skipped_count += 1
                            continue
                        ser = PGStudentSerializer(existing, data=data, partial=True)

                    if ser.is_valid():
                        ser.save(updated_by=request.user)
                        updated_count += 1
                    else:
                        failed_count += 1
                        errors.append({"row_num": row_num, "identifier": ident, "reason": str(ser.errors)})
                    continue

                # Valid new row
                ser = (
                    EmployeeSerializer(data=data)
                    if module == "employees"
                    else PGStudentSerializer(data=data)
                )
                if ser.is_valid():
                    ser.save(created_by=request.user, updated_by=request.user)
                    created_count += 1
                else:
                    failed_count += 1
                    errors.append({"row_num": row_num, "identifier": ident, "reason": str(ser.errors)})

        log_audit(
            request,
            action="DATA_IMPORTED",
            resource_type=module,
            details={
                "duplicate_mode": duplicate_mode,
                "created_count": created_count,
                "updated_count": updated_count,
                "skipped_count": skipped_count,
                "failed_count": failed_count,
            },
        )
        return Response(
            {
                "cancelled": False,
                "created_count": created_count,
                "updated_count": updated_count,
                "skipped_count": skipped_count,
                "failed_count": failed_count,
                "errors": errors,
            }
        )


class ImportErrorReportView(APIView):
    permission_classes = [CanWriteRecords]

    def post(self, request):
        errors = request.data.get("errors") or []
        headers = ["Row Number", "Identifier", "Error Details"]
        rows = [[e.get("row_num", ""), e.get("identifier", ""), e.get("reason", "")] for e in errors]
        payload = build_csv_bytes(headers, rows)
        resp = HttpResponse(payload, content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="import_error_report.csv"'
        return resp
