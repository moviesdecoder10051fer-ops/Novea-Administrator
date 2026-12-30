import base64
import html
import io
from datetime import date
from typing import Any

from pypdf import PdfReader, PdfWriter
from weasyprint import HTML

from core.validators import calculate_calendar_duration
from declarations.encryption import mask_sensitive


def _esc(val: Any) -> str:
    if val is None or val == "":
        return "—"
    return html.escape(str(val))


def _fmt_date(val: Any) -> str:
    if not val:
        return "—"
    s = str(val).strip()
    if len(s) == 10 and s[4] == "-" and s[7] == "-":
        return f"{s[8:10]}/{s[5:7]}/{s[0:4]}"
    return html.escape(s)


def _age_from_dob(dob_str: str | None) -> str:
    if not dob_str or len(dob_str) < 10:
        return "—"
    try:
        dob = date.fromisoformat(dob_str[:10])
        today = date.today()
        if dob > today:
            return "—"
        years = today.year - dob.year
        if (today.month, today.day) < (dob.month, dob.day):
            years -= 1
        return f"{max(0, years)} Years"
    except ValueError:
        return "—"


def _data_uri_for_image(raw_bytes: bytes | None, content_type: str = "image/jpeg") -> str:
    if not raw_bytes:
        return ""
    b64 = base64.b64encode(raw_bytes).decode("ascii")
    mime = content_type if content_type in ("image/jpeg", "image/png", "image/jpg") else "image/jpeg"
    return f"data:{mime};base64,{b64}"


def build_employee_registration_pdf(
    *,
    payload: dict[str, Any],
    mode: str = "draft",
    draft_ref: str = "",
    employee_id: str = "",
    photo_bytes: bytes | None = None,
    photo_mime: str = "image/jpeg",
    documents: list[dict[str, Any]] | None = None,
    promotions: list[dict[str, Any]] | None = None,
    include_sensitive: bool = False,
    institution_name: str = "Vinayaka Missions Medical College and Hospital - Karaikal",
) -> bytes:
    """Render clean A4 portrait Employee Registration Form PDF (draft, final, or checklist)."""
    documents = documents or []
    promotions = promotions or []
    personal = payload.get("personal") or {}
    contact = payload.get("contact") or {}
    address = payload.get("address") or {}
    profession = payload.get("profession") or {}
    qualifications = payload.get("qualifications") or []
    experiences = payload.get("experiences") or []
    employment = payload.get("employment") or {}
    identifiers = payload.get("identifiers") or {}
    declaration = payload.get("declaration") or {}

    full_name_display = personal.get("full_name") or " ".join(
        p for p in (personal.get("salutation"), personal.get("first_name"), personal.get("last_name")) if p and p != "None"
    )
    is_draft = mode == "draft"
    watermark_html = "<div class='watermark'>DRAFT</div>" if is_draft else ""
    display_emp_id = employee_id or ("Pending ID" if is_draft else "—")
    photo_uri = _data_uri_for_image(photo_bytes, photo_mime)
    photo_box = (
        f"<img src='{photo_uri}' style='width:35mm;height:45mm;object-fit:cover;border:1px solid #222;' />"
        if photo_uri
        else "<div style='width:35mm;height:45mm;border:1px solid #555;display:flex;align-items:center;justify-content:center;font-size:8pt;color:#555;'>Passport Photo</div>"
    )

    def _mask(val: str) -> str:
        if not val:
            return "—"
        return html.escape(val) if include_sensitive else html.escape(mask_sensitive(val, 4))

    # Calculate experience summary
    doj_str = employment.get("date_of_joining") or ""
    vmch_dur = {"display": "0 Years 0 Months 0 Days"}
    if doj_str:
        try:
            vmch_dur = calculate_calendar_duration(date.fromisoformat(doj_str[:10]), date.today())
        except ValueError:
            pass

    qual_rows = "".join(
        f"<tr><td>{i}</td><td>{_esc(q.get('degree_type') or q.get('degree'))}</td>"
        f"<td>{_esc(q.get('subject') or q.get('specialisation'))}</td>"
        f"<td>{_esc(q.get('passing_year') or q.get('year'))}</td>"
        f"<td>{_esc(q.get('college_name'))}</td>"
        f"<td>{_esc(q.get('university_name') or q.get('university'))}</td></tr>"
        for i, q in enumerate(qualifications, start=1)
    ) or "<tr><td colspan='6' style='text-align:center;color:#666;'>No qualifications recorded</td></tr>"

    exp_rows = "".join(
        f"<tr><td>{i}</td><td>{_esc(e.get('institution'))}</td>"
        f"<td>{_esc(e.get('department'))}</td>"
        f"<td>{_esc(e.get('designation') or e.get('role_key'))}</td>"
        f"<td>{_fmt_date(e.get('from_date'))}</td>"
        f"<td>{'Ongoing' if e.get('is_ongoing') else _fmt_date(e.get('to_date'))}</td>"
        f"<td>{_esc(e.get('duration_display'))}</td></tr>"
        for i, e in enumerate(experiences, start=1)
    ) or "<tr><td colspan='7' style='text-align:center;color:#666;'>No previous experience recorded</td></tr>"

    promo_rows = "".join(
        f"<tr><td>{i}</td><td>{_esc(pr.get('previous_designation_title'))}</td>"
        f"<td>{_esc(pr.get('new_designation_title'))}</td>"
        f"<td>{_esc(pr.get('new_department_name'))}</td>"
        f"<td>{_fmt_date(pr.get('effective_date'))}</td>"
        f"<td>{_esc(pr.get('order_number'))}</td></tr>"
        for i, pr in enumerate(promotions, start=1)
    ) or "<tr><td colspan='6' style='text-align:center;color:#666;'>No promotions recorded</td></tr>"

    doc_rows = "".join(
        f"<tr><td>{i}</td><td>{_esc(d.get('document_name'))}</td>"
        f"<td>{_esc(d.get('requirement'))}</td>"
        f"<td>{_esc(d.get('original_filename'))}</td>"
        f"<td>{_fmt_date(str(d.get('uploaded_at') or '')[:10])}</td>"
        f"<td>{_esc(d.get('verification_status'))}</td></tr>"
        for i, d in enumerate(documents, start=1)
    ) or "<tr><td colspan='6' style='text-align:center;color:#666;'>No documents uploaded</td></tr>"

    checklist_only = mode == "checklist"
    body_sections = (
        f"""
        <h3>12. Document Checklist</h3>
        <table>
          <thead><tr><th>Sl. No.</th><th>Document Name</th><th>Requirement</th><th>File Name</th><th>Uploaded Date</th><th>Status</th></tr></thead>
          <tbody>{doc_rows}</tbody>
        </table>
        """
        if checklist_only
        else f"""
        <h3>1. Personal Information</h3>
        <table>
          <tr><th>Full Name</th><td>{_esc(full_name_display)}</td><th>Father's Name</th><td>{_esc(personal.get('father_name'))}</td></tr>
          <tr><th>Mother's Name</th><td>{_esc(personal.get('mother_name'))}</td><th>Spouse Name</th><td>{_esc(personal.get('spouse_name'))}</td></tr>
          <tr><th>Date of Birth</th><td>{_fmt_date(personal.get('date_of_birth'))}</td><th>Age</th><td>{_age_from_dob(personal.get('date_of_birth'))}</td></tr>
          <tr><th>Gender</th><td>{_esc(personal.get('gender'))}</td><th>Blood Group</th><td>{_esc(personal.get('blood_group'))}</td></tr>
          <tr><th>Marital Status</th><td>{_esc(personal.get('marital_status'))}</td><th>Nationality</th><td>{_esc(personal.get('nationality'))}</td></tr>
        </table>

        <h3>2. Contact Information</h3>
        <table>
          <tr><th>Primary Mobile</th><td>{_esc(contact.get('contact_number'))}</td><th>Alternate Mobile</th><td>{_esc(contact.get('alternate_mobile'))}</td></tr>
          <tr><th>Email Address</th><td colspan='3'>{_esc(contact.get('email'))}</td></tr>
          <tr><th>Emergency Contact</th><td>{_esc(contact.get('emergency_contact_name'))} ({_esc(contact.get('emergency_relationship'))})</td><th>Emergency Mobile</th><td>{_esc(contact.get('emergency_mobile'))}</td></tr>
        </table>

        <h3>3. Present and Permanent Address</h3>
        <table>
          <tr><th>Present Address</th><td>{_esc(address.get('present_address'))}<br/>{_esc(address.get('present_city'))}, {_esc(address.get('present_district'))}, {_esc(address.get('present_state'))} - {_esc(address.get('present_pin'))}</td>
              <th>Permanent Address</th><td>{_esc(address.get('permanent_address'))}<br/>{_esc(address.get('permanent_city'))}, {_esc(address.get('permanent_district'))}, {_esc(address.get('permanent_state'))} - {_esc(address.get('permanent_pin'))}</td></tr>
        </table>

        <h3>4. Educational Qualifications</h3>
        <table>
          <thead><tr><th>#</th><th>Degree</th><th>Specialisation</th><th>Year</th><th>College</th><th>University</th></tr></thead>
          <tbody>{qual_rows}</tbody>
        </table>

        <h3>5. Professional Registration</h3>
        <table>
          <tr><th>Medical Council</th><td>{_esc(profession.get('medical_council_name'))}</td><th>Registration No.</th><td>{_esc(profession.get('medical_council_reg_no'))}</td></tr>
          <tr><th>Registration Date</th><td>{_fmt_date(profession.get('registration_date'))}</td><th>Valid Until</th><td>{_fmt_date(profession.get('registration_validity'))}</td></tr>
        </table>

        <h3>6. Previous Experience</h3>
        <table>
          <thead><tr><th>#</th><th>Institution</th><th>Department</th><th>Designation</th><th>From</th><th>To</th><th>Duration</th></tr></thead>
          <tbody>{exp_rows}</tbody>
        </table>

        <h3>7. Current Employment &amp; 9. Experience Summary</h3>
        <table>
          <tr><th>Department</th><td>{_esc(employment.get('department_name'))}</td><th>Designation</th><td>{_esc(employment.get('designation_title'))}</td></tr>
          <tr><th>Unit</th><td>{_esc(employment.get('unit_name'))}</td><th>Category / Nature</th><td>{_esc(employment.get('employee_category'))} / {_esc(employment.get('employment_type'))}</td></tr>
          <tr><th>Date of Joining</th><td>{_fmt_date(employment.get('date_of_joining'))}</td><th>VMCH Service</th><td>{_esc(vmch_dur['display'])}</td></tr>
        </table>

        <h3>8. Promotion History</h3>
        <table>
          <thead><tr><th>#</th><th>Previous</th><th>New Designation</th><th>Department</th><th>Effective Date</th><th>Order No.</th></tr></thead>
          <tbody>{promo_rows}</tbody>
        </table>

        <h3>10. Government and Professional Identifiers</h3>
        <table>
          <tr><th>AEBAS ID</th><td>{_mask(identifiers.get('aebas_id', ''))}</td><th>HPR ID</th><td>{_mask(identifiers.get('hpr_id', ''))}</td></tr>
          <tr><th>ABHA ID</th><td>{_mask(identifiers.get('abha_id', ''))}</td><th>PAN</th><td>{_mask(identifiers.get('pan', ''))}</td></tr>
          <tr><th>Aadhaar</th><td>{_mask(identifiers.get('aadhaar', ''))}</td><th>Photo ID Type</th><td>{_esc(identifiers.get('other_id_type'))}</td></tr>
        </table>

        <h3>11. Additional Declaration Information</h3>
        <table>
          <tr><th>Academic Year</th><td>{_esc(declaration.get('academic_year'))}</td><th>Financial Year</th><td>{_esc(declaration.get('financial_year'))}</td></tr>
          <tr><th>MET Training</th><td>{_esc(declaration.get('met_training'))}</td><th>Publications</th><td>{_esc(declaration.get('publications_count'))}</td></tr>
        </table>

        <h3>12. Document Checklist</h3>
        <table>
          <thead><tr><th>#</th><th>Document Name</th><th>Requirement</th><th>File Name</th><th>Uploaded</th><th>Status</th></tr></thead>
          <tbody>{doc_rows}</tbody>
        </table>
        """
    )

    html_str = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  @page {{
    size: A4 portrait;
    margin: 12mm 12mm 14mm 12mm;
    @bottom-right {{
      content: "Page " counter(page) " of " counter(pages);
      font-size: 8.5pt;
      color: #333;
    }}
  }}
  body {{
    font-family: "Liberation Sans", Arial, sans-serif;
    font-size: 9pt;
    color: #000;
    background: #fff;
    margin: 0;
  }}
  .watermark {{
    position: fixed;
    top: 42%;
    left: 22%;
    font-size: 72pt;
    font-weight: bold;
    color: rgba(180, 30, 30, 0.12);
    transform: rotate(-32deg);
    z-index: -1;
  }}
  .header {{
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 2px solid #000;
    padding-bottom: 8px;
    margin-bottom: 10px;
  }}
  h1 {{ font-size: 13pt; margin: 0 0 2px 0; }}
  h2 {{ font-size: 11pt; margin: 4px 0; text-transform: uppercase; }}
  h3 {{ font-size: 9.5pt; margin: 10px 0 4px 0; background: #f1f5f9; padding: 3px 6px; border-left: 3px solid #000; page-break-after: avoid; }}
  table {{ width: 100%; border-collapse: collapse; margin-bottom: 6px; }}
  thead {{ display: table-header-group; }}
  tr {{ page-break-inside: avoid; }}
  th, td {{ border: 1px solid #333; padding: 4px 6px; text-align: left; vertical-align: top; word-wrap: break-word; }}
  th {{ background: #f8fafc; font-weight: bold; width: 20%; }}
  .sig-grid {{ display: flex; justify-content: space-between; margin-top: 22px; page-break-inside: avoid; }}
  .sig-box {{ width: 30%; text-align: center; border-top: 1px solid #000; padding-top: 4px; font-size: 8.5pt; }}
</style>
</head>
<body>
  {watermark_html}
  <div class="header">
    <div>
      <h1>{html.escape(institution_name)}</h1>
      <div style="font-size:8.5pt;color:#333;">VMCH Internal Administration &amp; Automation System</div>
      <h2>{'DOCUMENT CHECKLIST' if checklist_only else 'EMPLOYEE REGISTRATION FORM'}</h2>
      <div style="font-size:8.5pt;">
        <strong>Employee ID:</strong> {_esc(display_emp_id)} &nbsp;|&nbsp;
        <strong>Draft Ref:</strong> {_esc(draft_ref or '—')} &nbsp;|&nbsp;
        <strong>Date:</strong> {date.today().strftime('%d/%m/%Y')}
      </div>
      <div style="font-size:8.5pt;margin-top:2px;">
        <strong>Name:</strong> {_esc(full_name_display)} &nbsp;|&nbsp;
        <strong>Dept:</strong> {_esc(employment.get('department_name'))} &nbsp;|&nbsp;
        <strong>Designation:</strong> {_esc(employment.get('designation_title'))}
      </div>
    </div>
    <div>{photo_box}</div>
  </div>
  {body_sections}
  <h3>13. Verification and Signature Section</h3>
  <div class="sig-grid">
    <div class="sig-box">Signature of Employee</div>
    <div class="sig-box">Verified By (HR / Admin)</div>
    <div class="sig-box">Dean / Head of Institution Seal</div>
  </div>
</body>
</html>"""
    return HTML(string=html_str).write_pdf()


def merge_registration_with_attachments(base_pdf: bytes, attachment_files: list[tuple[bytes, str]]) -> bytes:
    """Append PDF attachments to the base registration PDF cleanly."""
    writer = PdfWriter()
    for page in PdfReader(io.BytesIO(base_pdf)).pages:
        writer.add_page(page)
    for raw, mime in attachment_files:
        if mime == "application/pdf" or raw[:4] == b"%PDF":
            try:
                for page in PdfReader(io.BytesIO(raw)).pages:
                    writer.add_page(page)
            except Exception:
                continue
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
