import csv
import io
from datetime import date, timedelta

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.audit import log_audit
from core.models import Department, DepartmentUnit, Designation
from core.validators import validate_experience_periods
from declarations.models import EmployeeExperiencePeriod
from reports.exporters import sanitize_csv_cell
from reports.importers import parse_uploaded_file
from .models import Employee, EmployeeAttendance, EmployeePromotionHistory
from .serializers import EmployeeAttendanceSerializer, EmployeePromotionHistorySerializer


class EmployeePromotionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, employee_id):
        emp = get_object_or_404(Employee, pk=employee_id)
        return Response(
            EmployeePromotionHistorySerializer(
                emp.promotion_history.select_related(
                    "previous_designation", "new_designation",
                    "previous_department", "new_department",
                    "previous_unit", "new_unit", "created_by",
                ).all(),
                many=True,
            ).data
        )

    @transaction.atomic
    def post(self, request, employee_id):
        if not request.user.can_write_records:
            return Response({"detail": "Write permission required."}, status=status.HTTP_403_FORBIDDEN)
        emp = get_object_or_404(Employee.objects.select_for_update(), pk=employee_id)
        new_desig = get_object_or_404(Designation, pk=request.data.get("new_designation"))
        new_dept = get_object_or_404(Department, pk=request.data.get("new_department") or emp.department_id)
        new_unit = None
        if request.data.get("new_unit"):
            new_unit = get_object_or_404(DepartmentUnit, pk=request.data.get("new_unit"))
        eff_raw = (request.data.get("effective_date") or "").strip()
        if not eff_raw:
            return Response({"effective_date": "Effective date is required."}, status=status.HTTP_400_BAD_REQUEST)
        eff_date = date.fromisoformat(eff_raw)

        # Close previous open promotion period if any
        prev_open = emp.promotion_history.filter(end_date__isnull=True).first()
        if prev_open:
            prev_open.end_date = eff_date
            prev_open.save(update_fields=["end_date"])

        rec = EmployeePromotionHistory.objects.create(
            employee=emp,
            previous_designation=emp.designation,
            new_designation=new_desig,
            previous_department=emp.department,
            new_department=new_dept,
            previous_unit=emp.unit,
            new_unit=new_unit,
            effective_date=eff_date,
            order_number=(request.data.get("order_number") or "").strip(),
            remarks=(request.data.get("remarks") or "").strip(),
            created_by=request.user,
        )

        # Preserve original date_of_joining; update current designation & position joining date
        emp.designation = new_desig
        emp.department = new_dept
        emp.unit = new_unit
        emp.current_position_joining_date = eff_date
        emp.updated_by = request.user
        emp.save(update_fields=["designation", "department", "unit", "current_position_joining_date", "updated_by", "updated_at"])

        # Sync Page 2 experience periods without duplicating
        def _desig_to_role_key(title: str) -> str:
            t = title.lower()
            if "junior resident" in t:
                return "jr"
            if "senior resident" in t:
                return "sr"
            if "tutor" in t:
                return "tutor"
            if "demonstrator" in t:
                return "demonstrator"
            if "assistant professor" in t or "asst" in t:
                return "asst_prof"
            if "associate professor" in t or "assoc" in t:
                return "assoc_prof"
            if "professor" in t:
                return "professor"
            return "other"

        prev_day = eff_date - timedelta(days=1)
        for open_exp in emp.experience_periods.filter(is_ongoing=True):
            open_exp.is_ongoing = False
            if open_exp.from_date and prev_day >= open_exp.from_date:
                open_exp.to_date = prev_day
            else:
                open_exp.to_date = eff_date
            open_exp.save(update_fields=["is_ongoing", "to_date"])

        rk = _desig_to_role_key(new_desig.title)
        if not emp.experience_periods.filter(from_date=eff_date, designation_title__iexact=new_desig.title).exists():
            EmployeeExperiencePeriod.objects.create(
                employee=emp,
                role_key=rk,
                designation_title=new_desig.title,
                department=new_dept.name,
                institution="VMMCH",
                institution_code="INST_VMMCH",
                from_date=eff_date,
                is_ongoing=True,
                appointment_type=emp.nature_of_employment or emp.employment_type or "Regular",
                is_teaching=bool(emp.is_teaching),
                verification_status="Pending",
            )

        log_audit(
            request,
            "EMPLOYEE_PROMOTED",
            "Employee",
            emp.employee_id,
            "success",
            {"new_designation": new_desig.title, "effective_date": eff_date.isoformat()},
        )
        return Response(EmployeePromotionHistorySerializer(rec).data, status=status.HTTP_201_CREATED)


class EmployeeNMCVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, employee_id):
        if not request.user.has_nmc_teq_verify:
            return Response({"detail": "NMC TEQ verification permission required."}, status=status.HTTP_403_FORBIDDEN)
        emp = get_object_or_404(Employee, pk=employee_id)
        st = (request.data.get("nmc_teq_status") or "").strip()
        if st not in ("Yes", "No", "Pending Verification", "Not Applicable"):
            return Response(
                {"nmc_teq_status": "Must be Yes, No, Pending Verification, or Not Applicable."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        emp.nmc_teq_status = st
        emp.nmc_teq_remarks = (request.data.get("nmc_teq_remarks") or "").strip()
        emp.nmc_teq_evidence = (request.data.get("nmc_teq_evidence") or "").strip()
        emp.nmc_teq_verified_by = request.user
        emp.nmc_teq_verified_date = date.today()
        emp.save(update_fields=["nmc_teq_status", "nmc_teq_remarks", "nmc_teq_evidence", "nmc_teq_verified_by", "nmc_teq_verified_date", "updated_at"])
        log_audit(request, "NMC_TEQ_VERIFIED", "Employee", emp.employee_id, "success", {"status": st})
        return Response({"employee_id": emp.id, "nmc_teq_status": emp.nmc_teq_status, "nmc_teq_verified_date": emp.nmc_teq_verified_date})


class EmployeeAttendanceListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = EmployeeAttendance.objects.select_related("employee", "department", "unit", "verified_by").all()
        if request.query_params.get("year"):
            qs = qs.filter(year=int(request.query_params["year"]))
        if request.query_params.get("month"):
            qs = qs.filter(month=int(request.query_params["month"]))
        if request.query_params.get("department"):
            qs = qs.filter(department_id=int(request.query_params["department"]))
        if request.query_params.get("unit"):
            qs = qs.filter(unit_id=int(request.query_params["unit"]))
        if request.query_params.get("employee"):
            qs = qs.filter(employee_id=int(request.query_params["employee"]))
        return Response(EmployeeAttendanceSerializer(qs[:500], many=True).data)

    def post(self, request):
        if not request.user.has_attendance_manage:
            return Response({"detail": "Attendance management permission required."}, status=status.HTTP_403_FORBIDDEN)
        ser = EmployeeAttendanceSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        emp = ser.validated_data["employee"]
        obj = ser.save(
            department=ser.validated_data.get("department") or emp.department,
            unit=ser.validated_data.get("unit") or emp.unit,
            created_by=request.user,
            verification_status=EmployeeAttendance.VerificationStatus.PENDING,
        )
        log_audit(request, "ATTENDANCE_CREATED", "EmployeeAttendance", str(obj.id), "success", {"employee": emp.employee_id, "year": obj.year, "month": obj.month})
        return Response(EmployeeAttendanceSerializer(obj).data, status=status.HTTP_201_CREATED)


class EmployeeAttendanceDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if not request.user.has_attendance_manage:
            return Response({"detail": "Attendance management permission required."}, status=status.HTTP_403_FORBIDDEN)
        obj = get_object_or_404(EmployeeAttendance, pk=pk)
        ser = EmployeeAttendanceSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save(verification_status=EmployeeAttendance.VerificationStatus.PENDING)
        return Response(ser.data)

    def delete(self, request, pk):
        if not request.user.is_admin_role:
            return Response({"detail": "Administrator permission required."}, status=status.HTTP_403_FORBIDDEN)
        obj = get_object_or_404(EmployeeAttendance, pk=pk)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class EmployeeAttendanceVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not request.user.has_attendance_verify:
            return Response({"detail": "Attendance verification permission required."}, status=status.HTTP_403_FORBIDDEN)
        obj = get_object_or_404(EmployeeAttendance, pk=pk)
        st = (request.data.get("verification_status") or "Verified").strip()
        if st not in ("Pending", "Verified", "Rejected"):
            return Response({"detail": "Invalid verification status."}, status=status.HTTP_400_BAD_REQUEST)
        obj.verification_status = st
        obj.verified_by = request.user
        obj.verified_at = timezone.now()
        obj.save(update_fields=["verification_status", "verified_by", "verified_at", "updated_at"])
        log_audit(request, "ATTENDANCE_VERIFIED", "EmployeeAttendance", str(obj.id), "success", {"status": st})
        return Response(EmployeeAttendanceSerializer(obj).data)


class EmployeeAttendanceTemplateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fmt = (request.query_params.get("file_format") or "xlsx").lower()
        headers = ["employee_id", "year", "month", "eligible_working_days", "present_days", "approved_leave_days", "absent_days", "remarks"]
        sample = ["EMP-2025-0001", "2026", "", "240", "228", "8", "4", "Annual attendance (TEST)"]
        if fmt == "csv":
            buf = io.StringIO()
            w = csv.writer(buf)
            w.writerow(headers)
            w.writerow([sanitize_csv_cell(v) for v in sample])
            resp = HttpResponse(buf.getvalue().encode("utf-8-sig"), content_type="text/csv; charset=utf-8")
            resp["Content-Disposition"] = 'attachment; filename="Employee_Attendance_Import_Template.csv"'
            return resp
        wb = Workbook()
        ws = wb.active
        ws.title = "Attendance"
        ws.append(headers)
        ws.append(sample)
        fill = PatternFill(start_color="153E75", end_color="153E75", fill_type="solid")
        font = Font(bold=True, color="FFFFFF")
        for i in range(1, len(headers) + 1):
            c = ws.cell(1, i)
            c.fill = fill
            c.font = font
            ws.column_dimensions[get_column_letter(i)].width = 22
        ws.cell(2, 1).number_format = "@"
        out = io.BytesIO()
        wb.save(out)
        resp = HttpResponse(out.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = 'attachment; filename="Employee_Attendance_Import_Template.xlsx"'
        return resp


class EmployeeAttendanceImportView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @transaction.atomic
    def post(self, request):
        if not request.user.has_attendance_manage:
            return Response({"detail": "Attendance management permission required."}, status=status.HTTP_403_FORBIDDEN)
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            _, raw_rows = parse_uploaded_file(uploaded)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        emp_map = {e.employee_id: e for e in Employee.objects.select_related("department", "unit").all()}
        imported = 0
        errors = []
        for idx, raw in enumerate(raw_rows, start=2):
            emp_id = (raw.get("employee_id") or "").strip()
            emp = emp_map.get(emp_id)
            if not emp:
                errors.append({"row": idx, "error": f"Unknown employee_id: {emp_id}"})
                continue
            try:
                yr = int(str(raw.get("year") or "").strip())
                mo_raw = str(raw.get("month") or "").strip()
                mo = int(mo_raw) if mo_raw else None
                elig = int(str(raw.get("eligible_working_days") or 0).strip())
                pres = int(str(raw.get("present_days") or 0).strip())
                leave = int(str(raw.get("approved_leave_days") or 0).strip())
                absent = int(str(raw.get("absent_days") or 0).strip())
                if elig < 0 or pres < 0 or leave < 0 or absent < 0 or (elig > 0 and pres > elig):
                    raise ValueError("Invalid day totals")
            except Exception as exc:
                errors.append({"row": idx, "error": str(exc)})
                continue
            EmployeeAttendance.objects.update_or_create(
                employee=emp,
                year=yr,
                month=mo,
                defaults={
                    "department": emp.department,
                    "unit": emp.unit,
                    "eligible_working_days": elig,
                    "present_days": pres,
                    "approved_leave_days": leave,
                    "absent_days": absent,
                    "remarks": (raw.get("remarks") or "").strip(),
                    "created_by": request.user,
                    "verification_status": EmployeeAttendance.VerificationStatus.PENDING,
                },
            )
            imported += 1

        log_audit(request, "ATTENDANCE_IMPORTED", "EmployeeAttendance", "", "success", {"imported": imported, "errors": len(errors)})
        return Response({"imported": imported, "error_count": len(errors), "errors": errors})


class EmployeeAttendanceExportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = EmployeeAttendance.objects.select_related("employee", "department", "unit").all()
        wb = Workbook()
        ws = wb.active
        ws.title = "Attendance"
        headers = ["Employee ID", "Employee Name", "Department", "Unit", "Year", "Month", "Eligible Days", "Present Days", "Attendance %", "Verification Status"]
        ws.append(headers)
        for r in qs:
            ws.append([
                r.employee.employee_id,
                r.employee.full_name,
                r.department.name if r.department else "",
                r.unit.unit_name if r.unit else "",
                r.year,
                r.month or "Annual",
                r.eligible_working_days,
                r.present_days,
                f"{r.attendance_percentage}%" if r.attendance_percentage is not None else "",
                r.verification_status,
            ])
        out = io.BytesIO()
        wb.save(out)
        resp = HttpResponse(out.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = 'attachment; filename="VMCH_Employee_Attendance.xlsx"'
        return resp


class EmployeeExperienceImportTemplateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        wb = Workbook()
        ws = wb.active
        ws.title = "Experience History"
        headers = [
            "Employee ID",
            "Designation",
            "Department",
            "Institution",
            "Country",
            "State",
            "District",
            "City",
            "From Date",
            "To Date",
            "Currently Working",
            "Teaching Classification",
            "PG Residency",
            "Certificate Reference",
        ]
        ws.append(headers)
        ws.append([
            "EMP0001",
            "Senior Resident",
            "Obstetrics and Gynaecology",
            "VMMCH",
            "India",
            "Puducherry",
            "Karaikal",
            "Karaikal",
            "2021-06-08",
            "2023-08-05",
            "No",
            "Teaching",
            "",
            "CERT-SR-01",
        ])
        fill = PatternFill("solid", fgColor="153E75")
        font = Font(color="FFFFFF", bold=True)
        for i in range(1, len(headers) + 1):
            c = ws.cell(1, i)
            c.fill = fill
            c.font = font
            ws.column_dimensions[get_column_letter(i)].width = 22
        ws.cell(2, 1).number_format = "@"
        out = io.BytesIO()
        wb.save(out)
        resp = HttpResponse(out.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = 'attachment; filename="Employee_Experience_History_Template.xlsx"'
        return resp


class EmployeeExperienceImportView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @transaction.atomic
    def post(self, request):
        if not request.user.can_write_records:
            return Response({"detail": "Write permission required."}, status=status.HTTP_403_FORBIDDEN)
        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            _, raw_rows = parse_uploaded_file(uploaded)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        emp_map = {e.employee_id: e for e in Employee.objects.all()}
        valid_depts = {d.name.lower(): d.name for d in Department.objects.all()}
        imported = 0
        skipped_duplicates = 0
        errors = []

        def _role_key_for(desig: str) -> str:
            t = desig.lower()
            if "junior resident" in t:
                return "jr"
            if "senior resident" in t:
                return "sr"
            if "tutor" in t:
                return "tutor"
            if "demonstrator" in t:
                return "demonstrator"
            if "assistant professor" in t or "asst" in t:
                return "asst_prof"
            if "associate professor" in t or "assoc" in t:
                return "assoc_prof"
            if "professor" in t:
                return "professor"
            return "other"

        for idx, raw in enumerate(raw_rows, start=2):
            norm = {str(k).strip().lower().replace(" ", "_"): str(v).strip() if v is not None else "" for k, v in raw.items()}
            emp_id = norm.get("employee_id", "")
            emp = emp_map.get(emp_id)
            if not emp:
                errors.append({"row": idx, "error": f"Unknown Employee ID: {emp_id}"})
                continue
            desig = norm.get("designation", "")
            inst = norm.get("institution", "")
            f_str = norm.get("from_date", "")[:10]
            if not desig or not inst or not f_str:
                errors.append({"row": idx, "error": "Designation, Institution, and From Date are required."})
                continue
            try:
                from_d = date.fromisoformat(f_str)
            except ValueError:
                errors.append({"row": idx, "error": f"Invalid From Date: {f_str}"})
                continue

            is_ongoing = norm.get("currently_working", "").lower() in ("yes", "true", "1")
            t_str = norm.get("to_date", "")[:10]
            to_d = None
            if not is_ongoing and t_str:
                try:
                    to_d = date.fromisoformat(t_str)
                except ValueError:
                    errors.append({"row": idx, "error": f"Invalid To Date: {t_str}"})
                    continue

            dept_raw = norm.get("department", "")
            dept_name = valid_depts.get(dept_raw.lower(), dept_raw)
            loc_str = ", ".join([p for p in [norm.get("city"), norm.get("district"), norm.get("state"), norm.get("country")] if p])
            rk = _role_key_for(desig)
            is_teach = norm.get("teaching_classification", "teaching").lower() != "non-teaching"
            pg_res = norm.get("pg_residency", "")
            cert_ref = norm.get("certificate_reference", "")

            existing = EmployeeExperiencePeriod.objects.filter(
                employee=emp,
                role_key=rk,
                institution__iexact=inst,
                from_date=from_d,
                to_date=to_d,
                is_ongoing=is_ongoing,
            ).exists()
            if existing:
                skipped_duplicates += 1
                continue

            # Validate against existing periods for this employee
            combined_periods = [
                {
                    "designation_title": p.designation_title or p.get_role_key_display(),
                    "institution": p.institution,
                    "from_date": p.from_date.isoformat() if p.from_date else "",
                    "to_date": p.to_date.isoformat() if p.to_date else "",
                    "is_ongoing": p.is_ongoing,
                }
                for p in emp.experience_periods.all()
            ] + [
                {
                    "designation_title": desig,
                    "institution": inst,
                    "from_date": from_d.isoformat(),
                    "to_date": to_d.isoformat() if to_d else "",
                    "is_ongoing": is_ongoing,
                }
            ]
            try:
                validate_experience_periods(combined_periods)
            except Exception as exc:
                msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
                errors.append({"row": idx, "error": msg})
                continue

            EmployeeExperiencePeriod.objects.create(
                employee=emp,
                role_key=rk,
                designation_title=desig,
                department=dept_name,
                institution=inst,
                institution_location=loc_str,
                from_date=from_d,
                to_date=to_d,
                is_ongoing=is_ongoing,
                is_teaching=is_teach,
                pg_residency_type=pg_res,
                verification_status="Pending",
                is_verified_eligible=None,  # Never auto-approve imported experience
                remarks=f"Cert Ref: {cert_ref}" if cert_ref else "",
            )
            imported += 1

        log_audit(
            request,
            "EXPERIENCE_IMPORTED",
            "EmployeeExperiencePeriod",
            "",
            "success",
            {"imported": imported, "skipped_duplicates": skipped_duplicates, "errors": len(errors)},
        )
        return Response({
            "imported": imported,
            "skipped_duplicates": skipped_duplicates,
            "error_count": len(errors),
            "errors": errors,
        })
