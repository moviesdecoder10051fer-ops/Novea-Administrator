from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.audit import log_audit
from core.models import InstitutionSettings, ReportSettings
from employees.models import Employee
from employees.serializers import EmployeeSerializer
from students.models import PGStudent
from students.serializers import PGStudentSerializer
from .exporters import build_csv_bytes, build_pdf_bytes, build_xlsx_bytes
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
    ("experience_years", "Experience (Yrs)"),
    ("gender", "Gender"),
    ("date_of_birth", "Date of Birth"),
    ("address", "Address"),
    ("remarks", "Remarks"),
]

EMPLOYEE_TEXT_KEYS = {"employee_id", "contact_number"}

STUDENT_COLUMNS = [
    ("student_id", "Student ID"),
    ("registration_number", "Registration No."),
    ("admission_number", "Admission No."),
    ("full_name", "Full Name"),
    ("academic_year_label", "Academic Year"),
    ("course_name", "Course"),
    ("department_name", "Department"),
    ("specialization", "Specialization"),
    ("date_of_joining", "Date of Joining"),
    ("admission_status", "Admission Status"),
    ("student_status", "Student Status"),
    ("contact_number", "Contact Number"),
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
    qs = Employee.objects.select_related("department", "designation").filter(is_archived=False)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(employee_id__icontains=search)
            | Q(full_name__icontains=search)
            | Q(email__icontains=search)
            | Q(department__name__icontains=search)
            | Q(designation__title__icontains=search)
        )
    if params.get("employee_id"):
        qs = qs.filter(id=params["employee_id"])
    if params.get("department"):
        qs = qs.filter(department_id=params["department"])
    if params.get("designation"):
        qs = qs.filter(designation_id=params["designation"])
    if params.get("employment_status"):
        qs = qs.filter(employment_status=params["employment_status"])
    if params.get("joining_from"):
        qs = qs.filter(date_of_joining__gte=params["joining_from"])
    if params.get("joining_to"):
        qs = qs.filter(date_of_joining__lte=params["joining_to"])

    scope = params.get("scope", "filtered")
    if scope == "selected":
        ids = params.get("selected_ids") or []
        if isinstance(ids, str):
            ids = [x.strip() for x in ids.split(",") if x.strip()]
        qs = qs.filter(id__in=ids)
    elif scope == "page":
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", 20))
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
    if params.get("joining_from"):
        qs = qs.filter(date_of_joining__gte=params["joining_from"])
    if params.get("joining_to"):
        qs = qs.filter(date_of_joining__lte=params["joining_to"])

    scope = params.get("scope", "filtered")
    if scope == "selected":
        ids = params.get("selected_ids") or []
        if isinstance(ids, str):
            ids = [x.strip() for x in ids.split(",") if x.strip()]
        qs = qs.filter(id__in=ids)
    elif scope == "page":
        page = int(params.get("page", 1))
        page_size = int(params.get("page_size", 20))
        start = max(0, (page - 1) * page_size)
        qs = qs[start : start + page_size]

    return qs


def _extract_emp_value(emp: Employee, key: str):
    if key == "department_name":
        return emp.department.name if emp.department else ""
    if key == "designation_title":
        return emp.designation.title if emp.designation else ""
    return getattr(emp, key, "")


def _extract_stu_value(stu: PGStudent, key: str):
    if key == "academic_year_label":
        return stu.academic_year.label if stu.academic_year else ""
    if key == "course_name":
        return stu.course.name if stu.course else ""
    if key == "department_name":
        return stu.department.name if stu.department else ""
    return getattr(stu, key, "")


class EmployeeReportPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = _filter_employees(request.query_params)
        records = list(qs[:500])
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
                "total_count": qs.count(),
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
        qs = _filter_students(request.query_params)
        records = list(qs[:500])
        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()

        log_audit(
            request,
            action="REPORT_GENERATED",
            resource_type="PGStudentReport",
            details={"count": len(records), "report_type": request.query_params.get("report_type", "summary")},
        )

        return Response(
            {
                "records": PGStudentSerializer(records, many=True).data,
                "total_count": qs.count(),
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
        if fmt not in ("xlsx", "pdf", "csv"):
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
