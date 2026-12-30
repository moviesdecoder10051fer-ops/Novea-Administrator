import base64
import io
import pathlib
import re
import threading
from datetime import date, datetime

import jinja2
from PIL import Image
from pypdf import PdfReader, PdfWriter
from weasyprint import HTML

from core.calculations import (
    calculate_calendar_duration,
    calculate_employee_experience,
    duration_from_intervals,
    summarize_employee_experience,
)
from core.models import InstitutionSettings
from employees.models import Employee
from .models import (
    DeclarationTemplateConfig,
    EmployeeDeclarationProfile,
)

ALLOWED_FORMS = ("faculty", "faculty_sr_tutor", "resident_sr")
TEMPLATE_DIR = pathlib.Path(__file__).resolve().parent / "templates"
_RENDER_SEMAPHORE = threading.Semaphore(2)
MAX_PHOTO_BYTES = 2 * 1024 * 1024  # 2 MB


def _fmt_date(val) -> str:
    if val is None or val == "":
        return "__/__/____"
    if isinstance(val, (date, datetime)):
        return val.strftime("%d/%m/%Y")
    s = str(val).strip()
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m:
        return f"{m.group(3)}/{m.group(2)}/{m.group(1)}"
    return s


_JINJA_ENV = jinja2.Environment(
    loader=jinja2.FileSystemLoader(str(TEMPLATE_DIR)),
    autoescape=True,
)
_JINJA_ENV.filters["fmt_date"] = _fmt_date


def _safe_url_fetcher(url: str, timeout: int = 5, ssl_context=None):
    """Block all external HTTP/HTTPS/file URLs; allow only validated inline PNG/JPEG data URIs."""
    if isinstance(url, str) and (
        url.startswith("data:image/png;base64,") or url.startswith("data:image/jpeg;base64,")
    ):
        header, b64 = url.split(",", 1)
        mime = "image/png" if "image/png" in header else "image/jpeg"
        from weasyprint.urls import URLFetcherResponse

        return URLFetcherResponse(url, body=base64.b64decode(b64, validate=True), headers={"Content-Type": mime})
    raise ValueError("External or filesystem URL fetching is blocked for declaration rendering.")


def suggest_form_for_designation(designation_title: str | None) -> str:
    t = (designation_title or "").lower()
    if "senior resident" in t or "resident" in t:
        return "resident_sr"
    if "tutor" in t or "demonstrator" in t:
        return "faculty_sr_tutor"
    return "faculty"


def compute_age(dob: date | None, as_of: date) -> int | None:
    if not dob or dob > as_of:
        return None
    years = as_of.year - dob.year
    if (as_of.month, as_of.day) < (dob.month, dob.day):
        years -= 1
    return max(0, years)


def _merge_intervals(intervals: list[tuple[date, date]]) -> list[tuple[date, date]]:
    if not intervals:
        return []
    sorted_iv = sorted(intervals, key=lambda x: x[0])
    merged = [sorted_iv[0]]
    for s, e in sorted_iv[1:]:
        prev_s, prev_e = merged[-1]
        if s <= prev_e:
            merged[-1] = (prev_s, max(prev_e, e))
        else:
            merged.append((s, e))
    return merged


def _duration_from_intervals(intervals: list[tuple[date, date]]) -> tuple[int, int]:
    merged = _merge_intervals(intervals)
    total_months = 0
    for s, e in merged:
        exp = calculate_employee_experience(s, as_of=e)
        total_months += exp["total_months"]
    return total_months // 12, total_months % 12


def _load_validated_photo_data_uri(profile: EmployeeDeclarationProfile | None, employee: Employee | None = None) -> str:
    file_field = profile.photo if (profile and profile.photo) else None
    if not file_field and employee is not None:
        doc = employee.documents.filter(category="profile_photo").first()
        if doc and doc.file:
            file_field = doc.file
    if not file_field:
        return ""
    try:
        with file_field.open("rb") as f:
            raw = f.read(MAX_PHOTO_BYTES + 1)
        if len(raw) > MAX_PHOTO_BYTES:
            return ""
        img = Image.open(io.BytesIO(raw))
        fmt = (img.format or "").upper()
        if fmt not in ("PNG", "JPEG"):
            return ""
        mime = "image/png" if fmt == "PNG" else "image/jpeg"
        return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
    except Exception:
        return ""


def _build_salary_month_rows(financial_year: str, salary_dict: dict) -> list[dict]:
    fy_start = None
    m = re.match(r"^(\d{4})[-–]", (financial_year or "").strip())
    if m:
        fy_start = int(m.group(1))
    months = [
        ("apr", "April"), ("may", "May"), ("jun", "June"),
        ("jul", "July"), ("aug", "August"), ("sep", "September"),
        ("oct", "October"), ("nov", "November"), ("dec", "December"),
        ("jan", "January"), ("feb", "February"), ("mar", "March"),
    ]
    rows = []
    for idx, (key, name) in enumerate(months, start=1):
        entry = (salary_dict or {}).get(key) or {}
        if fy_start is not None:
            yr = fy_start if idx < 10 else fy_start + 1
            label = f"{name} {yr}"
        else:
            label = name
        rows.append({
            "key": key,
            "label": label,
            "amount": entry.get("amount", ""),
            "tds": entry.get("tds", ""),
        })
    return rows


def _extract_city(address: str) -> str:
    s = (address or "").strip()
    if "karaikal" in s.lower():
        return "Karaikal"
    parts = [p.strip() for p in s.split(",") if p.strip()]
    return parts[-1] if parts else ""


def serialize_employee_declaration(
    employee: Employee,
    form_id: str,
    academic_year: str = "",
    financial_year: str = "",
    as_of_date: date | None = None,
    include_sensitive: bool = True,
) -> dict:
    if form_id not in ALLOWED_FORMS:
        raise ValueError(f"Unsupported form_id: {form_id}")

    ref_date = as_of_date or date.today()
    inst = InstitutionSettings.get_solo()
    profile = getattr(employee, "declaration_profile", None)

    age = compute_age(employee.date_of_birth, ref_date)
    vmch_service = calculate_employee_experience(
        employee.date_of_joining,
        employment_end_date=employee.employment_end_date,
        employment_status=employee.employment_status,
        as_of=ref_date,
    )

    # Qualifications grouped by degree_type
    qual_rows: dict[str, list[dict]] = {"mbbs": [], "md_ms": [], "dm_mch": [], "phd": []}
    qual_single: dict[str, dict] = {}
    for q in employee.qualifications.all():
        item = {
            "subject": q.subject,
            "year": q.year,
            "college": q.college,
            "reg_no": q.reg_no,
            "reg_date": q.reg_date.isoformat() if q.reg_date else "",
            "council": q.council,
        }
        qual_rows.setdefault(q.degree_type, []).append(item)
        if q.degree_type not in qual_single:
            qual_single[q.degree_type] = item

    # Experience periods grouped by role_key + non-overlapping total teaching experience
    exp_summary = summarize_employee_experience(employee, as_of=ref_date)
    exp_rows: dict[str, list[dict]] = {}
    defence_rows: dict[str, dict] = {}
    for p in employee.experience_periods.all():
        if p.role_key in ("graded", "classified", "advisor"):
            end_d = ref_date if p.is_ongoing else p.to_date
            calc = calculate_calendar_duration(p.from_date, end_d, inclusive_end=True) if (p.from_date and end_d) else {"years": "", "months": "", "days": ""}
            defence_rows[p.role_key] = {
                "department": p.department,
                "institution": p.institution,
                "from": p.from_date.isoformat() if p.from_date else "",
                "to": (end_d.isoformat() if end_d else ""),
                "is_ongoing": p.is_ongoing,
                "years": calc["years"],
                "months": calc["months"],
                "days": calc["days"],
            }
            continue

        norm_role = "jr" if p.role_key in ("jr1", "jr2", "jr3") else p.role_key
        end_d = ref_date if p.is_ongoing else p.to_date
        if end_d and p.is_ongoing and end_d > ref_date:
            end_d = ref_date
        has_dates = bool(p.from_date and end_d and end_d >= p.from_date)
        calc = calculate_calendar_duration(p.from_date, end_d, inclusive_end=True) if has_dates else {"years": "", "months": "", "days": ""}
        exp_rows.setdefault(norm_role, []).append({
            "department": p.department,
            "institution": p.institution,
            "from": p.from_date.isoformat() if p.from_date else "",
            "to": (ref_date.isoformat() if p.is_ongoing else (p.to_date.isoformat() if p.to_date else "")),
            "is_ongoing": p.is_ongoing,
            "years": calc["years"] if has_dates else "",
            "months": calc["months"] if has_dates else "",
            "days": calc["days"] if has_dates else "",
        })

    tot_teach = exp_summary["total_recorded_teaching_experience"]
    tot_prev = exp_summary["previous_institution_experience"]
    tot_prof = exp_summary["total_professional_experience"]
    designation_wise_teaching = {
        rk: d["display"] for rk, d in exp_summary["designation_wise"].items()
    }

    inspections = [
        {"designation": r.designation, "subject": r.subject, "college": r.college, "dates": r.dates}
        for r in employee.inspection_records.all()
    ]
    sessions = [
        {"date": r.session_date.isoformat() if r.session_date else "", "type": r.session_type, "topic": r.topic}
        for r in employee.teaching_sessions.all()
    ]

    salary_obj = (
        employee.salary_years.filter(financial_year=financial_year).first()
        if financial_year
        else employee.salary_years.first()
    )
    eff_fy = financial_year or (salary_obj.financial_year if salary_obj else "")
    eff_ay = (salary_obj.assessment_year if salary_obj else "") or ""
    if not eff_ay and re.match(r"^(\d{4})-(\d{2})$", eff_fy):
        y1 = int(eff_fy[:4])
        eff_ay = f"{y1 + 1}-{str(y1 + 2)[-2:]}"

    salary_dict = (salary_obj.monthly_data if (salary_obj and include_sensitive) else {}) or {}
    salary_month_rows = _build_salary_month_rows(eff_fy, salary_dict)

    pan_val = (profile.pan if (profile and include_sensitive) else "")
    aadhaar_val = (profile.aadhaar if (profile and include_sensitive) else "")

    payload = {
        "full_name": employee.full_name,
        "salutation_name": re.sub(r"^\s*dr\.?\s+", "", employee.full_name or "", flags=re.IGNORECASE).strip() or employee.full_name,
        "dob": employee.date_of_birth.isoformat() if employee.date_of_birth else "",
        "age": age,
        "department": employee.department.name if employee.department else "",
        "designation": employee.designation.title if employee.designation else "",
        "college_name": inst.institution_name,
        "city": _extract_city(inst.address),
        "photo_data_uri": _load_validated_photo_data_uri(profile, employee) if include_sensitive else "",
        "present_address": (profile.present_address if profile else "") or employee.address,
        "permanent_address": (profile.permanent_address if profile else "") or employee.address,
        "alternative_address": profile.alternative_address if profile else "",
        "hostel_room": profile.hostel_room if profile else "",
        "mobile": employee.contact_number,
        "email": employee.email,
        "office_phone": profile.office_phone if profile else "",
        "home_phone": profile.home_phone if profile else "",
        "pan": pan_val,
        "aadhaar": aadhaar_val,
        "residence_proof_verified": profile.residence_proof_verified if profile else None,
        "appointment_type": profile.appointment_type if profile else "",
        "time_type": profile.time_type if profile else "",
        "joining_date": employee.date_of_joining.isoformat() if employee.date_of_joining else "",
        "work_from": profile.work_from if profile else "",
        "work_to": profile.work_to if profile else "",
        "appointment_order_attached": profile.appointment_order_attached if profile else None,
        "joining_report_verified": profile.joining_report_verified if profile else None,
        "private_practice_type": profile.private_practice_type if profile else "",
        "private_practice": {
            "place": profile.private_practice_place if profile else "",
            "city": profile.private_practice_city if profile else "",
            "state": profile.private_practice_state if profile else "",
            "from": profile.private_practice_from if profile else "",
            "to": profile.private_practice_to if profile else "",
        },
        "retired_govt": profile.retired_govt if profile else None,
        "retired_designation": profile.retired_designation if profile else "",
        "last_assessment": {
            "date": profile.last_assessment_date.isoformat() if (profile and profile.last_assessment_date) else "",
            "level": profile.last_assessment_level if profile else "",
            "college": profile.last_assessment_college if profile else "",
            "same_college": profile.last_assessment_same_college if profile else None,
            "same_designation": profile.last_assessment_same_designation if profile else None,
        },
        "met": {
            "attended": profile.met_attended if profile else None,
            "regional_centre": profile.met_regional_centre if profile else None,
            "observership": profile.met_observership if profile else None,
            "observer": profile.met_observer if profile else "",
        },
        "qualifications": qual_single,
        "qualification_rows": qual_rows,
        "experience_rows": exp_rows,
        "has_teaching_history": bool(exp_rows),
        "defence": defence_rows,
        "total_teaching_experience": f"{tot_teach['years']} years, {tot_teach['months']} months",
        "total_teaching_experience_full": tot_teach["display"],
        "previous_experience": f"{tot_prev['years']} years, {tot_prev['months']} months",
        "total_professional_experience": f"{tot_prof['years']} years, {tot_prof['months']} months",
        "designation_wise_teaching": designation_wise_teaching,
        "vmch_service": vmch_service["display"],
        "other_inspections": inspections,
        "teaching_sessions": sessions,
        "previous_employment": {
            "institution": profile.prev_institution if profile else "",
            "designation": profile.prev_designation if profile else "",
            "relieved_date": profile.prev_relieved_date.isoformat() if (profile and profile.prev_relieved_date) else "",
            "reason": profile.prev_reason if profile else "",
            "relieving_order_verified": profile.prev_relieving_order_verified if profile else None,
        },
        "publications": {
            "international": profile.pub_international if profile else None,
            "national": profile.pub_national if profile else None,
            "state": profile.pub_state if profile else None,
            "books": profile.pub_books if profile else None,
            "chapters": profile.pub_chapters if profile else None,
            "asst_prof": profile.pub_asst_prof if profile else None,
            "assoc_prof": profile.pub_assoc_prof if profile else None,
            "professor": profile.pub_professor if profile else None,
        },
        "oral": {
            "zonal": profile.oral_zonal if profile else None,
            "state": profile.oral_state if profile else None,
            "national": profile.oral_national if profile else None,
            "international": profile.oral_international if profile else None,
        },
        "posters": profile.posters if profile else "",
        "awards": profile.awards if profile else "",
        "other_info": profile.other_info if profile else "",
        "financial_year": eff_fy,
        "assessment_year": eff_ay,
        "form16_fy": salary_obj.form16_fy if salary_obj else eff_fy,
        "form16_ay": salary_obj.form16_ay if salary_obj else eff_ay,
        "salary_month_rows": salary_month_rows,
        "academic_year": academic_year,
        "submission_date": ref_date.isoformat(),
        "documents": (profile.documents_checklist if profile else {}) or {},
    }

    # Completeness calculation
    required_checks = [
        ("full_name", "Full Name", bool(payload["full_name"])),
        ("department", "Department", bool(payload["department"])),
        ("designation", "Designation", bool(payload["designation"])),
        ("dob", "Date of Birth", bool(payload["dob"])),
        ("mobile", "Mobile Number", bool(payload["mobile"])),
        ("email", "Email Address", bool(payload["email"])),
        ("present_address", "Present Address", bool(payload["present_address"])),
        ("joining_date", "Date of Joining", bool(payload["joining_date"])),
        ("pan", "PAN Card Number", bool(pan_val)),
        ("aadhaar", "Aadhaar Card Number", bool(aadhaar_val)),
        ("mbbs", "MBBS Qualification", bool(qual_rows.get("mbbs"))),
    ]
    if form_id in ("faculty", "faculty_sr_tutor"):
        required_checks.append(("appointment_type", "Appointment Type", bool(payload["appointment_type"])))
        required_checks.append(("academic_year", "Academic Year", bool(academic_year)))
    if form_id == "faculty_sr_tutor":
        required_checks.append(("time_type", "Full time / Part time", bool(payload["time_type"])))
        required_checks.append(("financial_year", "Financial Year", bool(eff_fy)))
    if form_id == "resident_sr":
        required_checks.append(("academic_year", "Academic Year", bool(academic_year)))

    optional_checks = [
        ("photo", "Passport Photo", bool(profile and profile.photo)),
        ("joining_report_verified", "Joining Report Verified", payload["joining_report_verified"] is not None),
        ("residence_proof_verified", "Residence Proof Verified", payload["residence_proof_verified"] is not None),
        ("met", "MET Workshop Details", payload["met"]["attended"] is not None),
        ("experience", "Teaching / Residency Experience Rows", bool(employee.experience_periods.exists())),
    ]

    missing_required = [{"key": k, "label": lbl} for k, lbl, ok in required_checks if not ok]
    missing_optional = [{"key": k, "label": lbl} for k, lbl, ok in optional_checks if not ok]
    total_req = len(required_checks)
    filled_req = total_req - len(missing_required)
    pct = round((filled_req / total_req) * 100) if total_req else 100

    return {
        "context": payload,
        "completeness": {
            "is_complete": len(missing_required) == 0,
            "percentage": pct,
            "filled_required": filled_req,
            "total_required": total_req,
            "missing_required": missing_required,
            "missing_optional": missing_optional,
            "vmch_service": vmch_service["display"],
            "total_teaching_experience": payload["total_teaching_experience"],
        },
    }


def render_declaration_pdf(
    employee: Employee,
    form_id: str,
    academic_year: str = "",
    financial_year: str = "",
    as_of_date: date | None = None,
    draft_mode: bool = True,
) -> bytes:
    if form_id not in ALLOWED_FORMS:
        raise ValueError(f"Unsupported form_id: {form_id}")

    DeclarationTemplateConfig.ensure_defaults()
    tpl_cfg = DeclarationTemplateConfig.objects.get(form_id=form_id)

    serialized = serialize_employee_declaration(
        employee=employee,
        form_id=form_id,
        academic_year=academic_year,
        financial_year=financial_year,
        as_of_date=as_of_date,
        include_sensitive=True,
    )
    if not draft_mode:
        if not tpl_cfg.is_approved:
            raise PermissionError(
                f"Template '{tpl_cfg.title}' is not institutionally approved for final printing. Use Draft mode or approve the template in Settings."
            )
        if not serialized["completeness"]["is_complete"]:
            missing = ", ".join(m["label"] for m in serialized["completeness"]["missing_required"])
            raise ValueError(f"Cannot render official final PDF; missing required fields: {missing}")

    html = _JINJA_ENV.get_template(f"{form_id}.html").render(
        e=serialized["context"],
        draft_mode=draft_mode or (not tpl_cfg.is_approved),
    )

    with _RENDER_SEMAPHORE:
        return HTML(string=html, url_fetcher=_safe_url_fetcher).write_pdf()


def render_declaration_from_draft_payload(
    payload: dict,
    form_id: str = "faculty_sr_tutor",
    academic_year: str = "",
    financial_year: str = "",
    as_of_date: date | None = None,
    photo_bytes: bytes | None = None,
    photo_mime: str = "image/jpeg",
    include_sensitive: bool = True,
    draft_mode: bool = True,
) -> bytes:
    """Render original declaration form (default: faculty_sr_tutor) directly from an unsaved registration draft payload."""
    if form_id not in ALLOWED_FORMS:
        raise ValueError(f"Unsupported form_id: {form_id}")

    DeclarationTemplateConfig.ensure_defaults()
    tpl_cfg = DeclarationTemplateConfig.objects.get(form_id=form_id)
    ref_date = as_of_date or date.today()
    inst = InstitutionSettings.get_solo()

    personal = payload.get("personal") or {}
    contact = payload.get("contact") or {}
    address = payload.get("address") or {}
    profession = payload.get("profession") or {}
    employment = payload.get("employment") or {}
    identifiers = payload.get("identifiers") or {}
    declaration = payload.get("declaration") or {}

    sal = (personal.get("salutation") or "").strip()
    if sal.lower() == "none":
        sal = ""
    fn = (personal.get("first_name") or "").strip()
    ln = (personal.get("last_name") or "").strip()
    full_name = f"{sal} {fn} {ln}".strip() if fn else (personal.get("full_name") or "").strip()
    full_name = re.sub(r"\s+", " ", full_name)

    dob_val = None
    if personal.get("date_of_birth"):
        try:
            dob_val = date.fromisoformat(str(personal["date_of_birth"])[:10])
        except ValueError:
            dob_val = None

    photo_data_uri = ""
    if include_sensitive and photo_bytes and len(photo_bytes) <= MAX_PHOTO_BYTES:
        mime = photo_mime if photo_mime in ("image/png", "image/jpeg") else "image/jpeg"
        photo_data_uri = f"data:{mime};base64,{base64.b64encode(photo_bytes).decode('ascii')}"

    qual_rows: dict[str, list[dict]] = {"mbbs": [], "md_ms": [], "dm_mch": [], "phd": []}
    qual_single: dict[str, dict] = {}
    for q in payload.get("qualifications") or []:
        dt_key = (q.get("degree_type") or "md_ms").lower()
        if dt_key not in qual_rows:
            dt_key = "md_ms"
        item = {
            "subject": q.get("subject") or q.get("specialisation") or "",
            "year": q.get("passing_year") or q.get("year") or "",
            "college": q.get("college_name") or q.get("college") or "",
            "reg_no": q.get("reg_no") or profession.get("medical_council_reg_no") or "",
            "reg_date": q.get("reg_date") or profession.get("registration_date") or "",
            "council": q.get("council") or profession.get("medical_council_name") or "",
        }
        qual_rows[dt_key].append(item)
        if dt_key not in qual_single:
            qual_single[dt_key] = item

    exp_rows: dict[str, list[dict]] = {}
    teaching_intervals: list[tuple[date, date]] = []
    for ex in sorted(payload.get("experiences") or [], key=lambda r: (r.get("from_date") or "", r.get("institution") or "")):
        rk = (ex.get("role_key") or "other").lower()
        norm_role = "jr" if rk in ("jr1", "jr2", "jr3") else rk
        f_str = str(ex.get("from_date") or "")[:10]
        t_str = str(ex.get("to_date") or "")[:10]
        is_ongoing = bool(ex.get("is_ongoing"))
        f_d = date.fromisoformat(f_str) if len(f_str) == 10 else None
        t_d = ref_date if is_ongoing else (date.fromisoformat(t_str) if len(t_str) == 10 else None)
        calc = calculate_calendar_duration(f_d, t_d, inclusive_end=True) if (f_d and t_d and t_d >= f_d) else None
        if f_d and t_d and t_d >= f_d and ex.get("is_teaching", True):
            teaching_intervals.append((f_d, t_d))
        exp_rows.setdefault(norm_role, []).append({
            "department": ex.get("department") or employment.get("department_name") or "",
            "institution": ex.get("institution") or "",
            "from": f_str,
            "to": ref_date.isoformat() if is_ongoing else t_str,
            "is_ongoing": is_ongoing,
            "years": calc["years"] if calc else "",
            "months": calc["months"] if calc else "",
            "days": calc["days"] if calc else "",
        })

    tot_teach = duration_from_intervals(teaching_intervals, inclusive_end=True)
    ctx = {
        "full_name": full_name,
        "salutation_name": re.sub(r"^\s*dr\.?\s+", "", full_name, flags=re.IGNORECASE).strip() or full_name,
        "dob": dob_val.isoformat() if dob_val else "",
        "age": compute_age(dob_val, ref_date),
        "department": employment.get("department_name") or "",
        "designation": employment.get("designation_title") or "",
        "college_name": inst.institution_name,
        "city": _extract_city(inst.address),
        "photo_data_uri": photo_data_uri,
        "present_address": address.get("present_address") or "",
        "permanent_address": address.get("permanent_address") or address.get("present_address") or "",
        "alternative_address": address.get("alternative_address") or "",
        "hostel_room": address.get("hostel_room") or "",
        "mobile": contact.get("contact_number") or "",
        "email": contact.get("email") or "",
        "office_phone": contact.get("office_phone") or "",
        "home_phone": contact.get("home_phone") or "",
        "pan": (identifiers.get("pan") or "") if include_sensitive else "",
        "aadhaar": (identifiers.get("aadhaar") or "") if include_sensitive else "",
        "residence_proof_verified": declaration.get("residence_proof_verified"),
        "appointment_type": employment.get("nature_of_employment") or employment.get("employment_type") or "",
        "time_type": employment.get("full_part_time") or "",
        "joining_date": employment.get("date_of_joining") or "",
        "appointment_order_attached": declaration.get("appointment_order_attached"),
        "joining_report_verified": declaration.get("joining_report_verified"),
        "private_practice_type": declaration.get("private_practice_type") or "",
        "private_practice": declaration.get("private_practice") or {},
        "retired_govt": declaration.get("retired_govt"),
        "retired_designation": declaration.get("retired_designation") or "",
        "last_assessment": declaration.get("last_assessment") or {},
        "met": declaration.get("met") or {},
        "qualifications": qual_single,
        "qualification_rows": qual_rows,
        "experience_rows": exp_rows,
        "has_teaching_history": bool(exp_rows),
        "defence": {},
        "total_teaching_experience": f"{tot_teach['years']} years, {tot_teach['months']} months",
        "other_inspections": [],
        "teaching_sessions": [],
        "previous_employment": declaration.get("previous_employment") or {},
        "publications": declaration.get("publications") or {},
        "oral": declaration.get("oral") or {},
        "posters": declaration.get("posters") or "",
        "awards": declaration.get("awards") or "",
        "other_info": declaration.get("remarks") or "",
        "financial_year": financial_year,
        "assessment_year": "",
        "form16_fy": financial_year,
        "form16_ay": "",
        "salary_month_rows": _build_salary_month_rows(financial_year, {}),
        "academic_year": academic_year,
        "submission_date": ref_date.isoformat(),
        "documents": declaration.get("documents") or {},
    }

    html = _JINJA_ENV.get_template(f"{form_id}.html").render(
        e=ctx,
        draft_mode=draft_mode or (not tpl_cfg.is_approved),
    )
    with _RENDER_SEMAPHORE:
        return HTML(string=html, url_fetcher=_safe_url_fetcher).write_pdf()


def combine_pdfs(pdf_bytes_list: list[bytes]) -> bytes:
    writer = PdfWriter()
    for raw in pdf_bytes_list:
        reader = PdfReader(io.BytesIO(raw))
        for page in reader.pages:
            writer.add_page(page)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
