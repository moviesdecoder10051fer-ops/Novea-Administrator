import hashlib
import json
import secrets
from datetime import date

from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanWriteRecords
from core.audit import log_audit
from core.calculations import (
    calculate_calendar_duration,
    detect_overlapping_periods,
    duration_from_intervals,
)
from core.models import Department, DepartmentUnit, Designation, InstitutionSettings
from declarations.services import render_declaration_from_draft_payload, render_declaration_pdf
from core.validators import (
    compose_full_name,
    validate_aadhaar,
    validate_abha,
    validate_email_address,
    validate_experience_periods,
    validate_identifier_string,
    validate_mobile_number,
    validate_pan,
    validate_person_name,
    validate_pin_code,
)
from declarations.models import (
    EmployeeDeclarationProfile,
    EmployeeExperiencePeriod,
    EmployeeQualification,
)
from .models import Employee, EmployeeDocument, EmployeeRegistrationDraft
from .registration_pdf import (
    build_employee_registration_pdf,
    merge_registration_with_attachments,
)
from .serializers import EmployeeSerializer

MAX_DOC_SIZE = 5 * 1024 * 1024
ALLOWED_DOC_EXTS = {".jpg", ".jpeg", ".png", ".pdf"}


def _gen_draft_ref() -> str:
    return f"DRF-{date.today().year}-{secrets.token_hex(3).upper()}"


def _payload_hash(payload: dict) -> str:
    raw = json.dumps(payload or {}, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


class EmployeeDraftSerializer(serializers.ModelSerializer):
    owner_username = serializers.CharField(source="owner.username", read_only=True)

    class Meta:
        model = EmployeeRegistrationDraft
        fields = [
            "id",
            "draft_ref",
            "owner",
            "owner_username",
            "target_employee",
            "source_application",
            "current_step",
            "payload",
            "reviewed_confirmed",
            "status",
            "version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "draft_ref", "owner", "status", "version", "created_at", "updated_at"]


class EmployeeDocumentSerializer(serializers.ModelSerializer):
    verified_by_username = serializers.CharField(source="verified_by.username", read_only=True, default="")

    class Meta:
        model = EmployeeDocument
        fields = [
            "id",
            "employee",
            "draft",
            "category",
            "document_name",
            "requirement",
            "original_filename",
            "content_type",
            "file_size",
            "verification_status",
            "verified_by_username",
            "verified_at",
            "verification_remarks",
            "uploaded_at",
        ]
        read_only_fields = [
            "id",
            "original_filename",
            "content_type",
            "file_size",
            "verification_status",
            "verified_by_username",
            "verified_at",
            "uploaded_at",
        ]


class EmployeeDraftListCreateView(APIView):
    permission_classes = [IsAuthenticated, CanWriteRecords]

    def get(self, request):
        qs = EmployeeRegistrationDraft.objects.filter(
            owner=request.user, status=EmployeeRegistrationDraft.Status.DRAFT
        )
        target_emp = request.query_params.get("target_employee")
        if target_emp:
            qs = qs.filter(target_employee_id=int(target_emp))
        return Response(EmployeeDraftSerializer(qs[:20], many=True).data)

    def post(self, request):
        data = request.data or {}
        payload = data.get("payload") or {}
        target_emp_id = data.get("target_employee")
        source_app_id = data.get("source_application")
        step = int(data.get("current_step") or 1)

        draft = EmployeeRegistrationDraft.objects.create(
            draft_ref=_gen_draft_ref(),
            owner=request.user,
            target_employee_id=int(target_emp_id) if target_emp_id else None,
            source_application_id=int(source_app_id) if source_app_id else None,
            current_step=max(1, min(5, step)),
            payload=payload,
            verification_snapshot_hash=_payload_hash(payload),
        )
        log_audit(request, "EMPLOYEE_DRAFT_CREATED", "EmployeeDraft", str(draft.id), "success")
        return Response(EmployeeDraftSerializer(draft).data, status=status.HTTP_201_CREATED)


class EmployeeDraftDetailView(APIView):
    permission_classes = [IsAuthenticated, CanWriteRecords]

    def _get_draft(self, request, pk: int):
        if request.user.role == "admin":
            return get_object_or_404(EmployeeRegistrationDraft, pk=pk)
        return get_object_or_404(EmployeeRegistrationDraft, pk=pk, owner=request.user)

    def get(self, request, pk: int):
        draft = self._get_draft(request, pk)
        return Response(EmployeeDraftSerializer(draft).data)

    def patch(self, request, pk: int):
        draft = self._get_draft(request, pk)
        data = request.data or {}
        client_version = data.get("version")
        if client_version is not None and int(client_version) != draft.version:
            return Response(
                {"detail": "This draft was modified elsewhere. Please reload the latest draft before saving."},
                status=status.HTTP_409_CONFLICT,
            )

        if "payload" in data and isinstance(data["payload"], dict):
            new_hash = _payload_hash(data["payload"])
            if new_hash != draft.verification_snapshot_hash:
                draft.reviewed_confirmed = False
            draft.payload = data["payload"]
            draft.verification_snapshot_hash = new_hash

        if "current_step" in data:
            draft.current_step = max(1, min(5, int(data["current_step"])))
        if "reviewed_confirmed" in data:
            draft.reviewed_confirmed = bool(data["reviewed_confirmed"])

        draft.version += 1
        draft.save()
        return Response(EmployeeDraftSerializer(draft).data)

    def delete(self, request, pk: int):
        draft = self._get_draft(request, pk)
        draft.status = EmployeeRegistrationDraft.Status.DISCARDED
        draft.save(update_fields=["status", "updated_at"])
        log_audit(request, "EMPLOYEE_DRAFT_DISCARDED", "EmployeeDraft", str(draft.id), "success")
        return Response(status=status.HTTP_204_NO_CONTENT)


class EmployeeDraftFinalizeView(APIView):
    permission_classes = [IsAuthenticated, CanWriteRecords]

    @transaction.atomic
    def post(self, request, pk: int):
        if request.user.role == "admin":
            draft = get_object_or_404(EmployeeRegistrationDraft, pk=pk)
        else:
            draft = get_object_or_404(EmployeeRegistrationDraft, pk=pk, owner=request.user)

        allow_update = bool(
            request.data.get("allow_update")
            or (request.data.get("payload") or {}).get("allow_update")
        )
        if draft.status == EmployeeRegistrationDraft.Status.SUBMITTED and draft.target_employee and not allow_update:
            return Response(EmployeeSerializer(draft.target_employee, context={"request": request}).data)

        payload = request.data.get("payload") or draft.payload or {}
        personal = payload.get("personal") or {}
        contact = payload.get("contact") or {}
        address = payload.get("address") or {}
        profession = payload.get("profession") or {}
        employment = payload.get("employment") or {}
        identifiers = payload.get("identifiers") or {}
        declaration = payload.get("declaration") or {}

        # Server-side validation on key fields
        try:
            salutation = (personal.get("salutation") or "").strip()
            if salutation.lower() == "none":
                salutation = ""
            first_name = validate_person_name(personal.get("first_name", ""), "First name")
            last_name = validate_person_name(personal.get("last_name", ""), "Last name")
            if first_name:
                full_name = compose_full_name(salutation, first_name, last_name)
            else:
                full_name = validate_person_name(personal.get("full_name", ""), "Full name")
            validate_person_name(personal.get("father_name", ""), "Father's name")
            validate_person_name(personal.get("mother_name", ""), "Mother's name")
            validate_person_name(personal.get("spouse_name", ""), "Spouse name")
            guardian_name = validate_person_name(personal.get("guardian_name", ""), "Guardian name")
            guardian_relationship = (personal.get("guardian_relationship") or "").strip()[:80]
            if guardian_relationship == "Other" and personal.get("guardian_relationship_other"):
                guardian_relationship = f"Other: {str(personal.get('guardian_relationship_other')).strip()[:60]}"
            mother_tongue = (personal.get("mother_tongue") or "").strip()[:100]
            languages_known = personal.get("languages_known") if isinstance(personal.get("languages_known"), list) else []
            profession_label = (profession.get("profession") or "").strip()[:120]
            contact_number = validate_mobile_number(contact.get("contact_number", ""), "Primary mobile")
            email = validate_email_address(contact.get("email"))
            if address.get("present_pin"):
                validate_pin_code(address["present_pin"], address.get("present_country", "India"))
            if address.get("permanent_pin"):
                validate_pin_code(address["permanent_pin"], address.get("permanent_country", "India"))
            pan = validate_pan(identifiers.get("pan", "")) if identifiers.get("pan") else ""
            aadhaar = validate_aadhaar(identifiers.get("aadhaar", "")) if identifiers.get("aadhaar") else ""
            abha = validate_abha(identifiers.get("abha_id", "")) if identifiers.get("abha_id") else ""
            aebas = validate_identifier_string(identifiers.get("aebas_id", ""), "AEBAS ID") if identifiers.get("aebas_id") else ""
            hpr = validate_identifier_string(identifiers.get("hpr_id", ""), "HPR ID") if identifiers.get("hpr_id") else ""
        except Exception as exc:
            msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
            return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)

        existing_extra = dict(draft.target_employee.extra_fields or {}) if draft.target_employee else {}
        existing_extra["registration_details"] = {
            "personal": personal,
            "contact": contact,
            "address": address,
            "declaration": declaration,
        }

        emp_payload = {
            "employee_id": employment.get("employee_id") or (draft.target_employee.employee_id if draft.target_employee else ""),
            "salutation": salutation,
            "first_name": first_name,
            "last_name": last_name,
            "full_name": full_name,
            "guardian_name": guardian_name,
            "guardian_relationship": guardian_relationship,
            "mother_tongue": mother_tongue,
            "languages_known": languages_known,
            "profession": profession_label,
            "date_of_birth": personal.get("date_of_birth"),
            "gender": personal.get("gender") or "",
            "contact_number": contact_number,
            "email": email,
            "address": address.get("present_address") or "",
            "department": employment.get("department"),
            "unit": employment.get("unit") or None,
            "designation": employment.get("designation"),
            "employee_category": employment.get("employee_category") or "Teaching",
            "faculty_category": employment.get("faculty_category") or "",
            "nature_of_employment": employment.get("nature_of_employment") or "",
            "full_part_time": employment.get("full_part_time") or "Full-Time",
            "is_teaching": bool(employment.get("is_teaching", True)),
            "date_of_joining": employment.get("date_of_joining"),
            "current_position_joining_date": employment.get("current_position_joining_date") or None,
            "relieving_date": employment.get("relieving_date") or None,
            "retirement_date": employment.get("retirement_date") or None,
            "employment_type": employment.get("employment_type") or "Permanent",
            "employment_status": (
                "Active"
                if employment.get("employment_status") in (None, "", "Draft")
                else employment.get("employment_status")
            ),
            "qualification": profession.get("highest_qualification") or "",
            "specialization": profession.get("specialisation") or "",
            "medical_council_name": profession.get("medical_council_name") or "",
            "medical_council_reg_no": profession.get("medical_council_reg_no") or "",
            "registration_date": profession.get("registration_date") or None,
            "registration_validity": profession.get("registration_validity") or None,
            "remarks": declaration.get("remarks") or "",
            "extra_fields": existing_extra,
        }

        if draft.target_employee:
            ser = EmployeeSerializer(draft.target_employee, data=emp_payload, partial=True)
            ser.is_valid(raise_exception=True)
            emp = ser.save(updated_by=request.user)
        else:
            ser = EmployeeSerializer(data=emp_payload)
            ser.is_valid(raise_exception=True)
            emp = ser.save(created_by=request.user, updated_by=request.user)

        # Sync declaration profile
        prof, _ = EmployeeDeclarationProfile.objects.get_or_create(employee=emp)
        if hasattr(prof, "present_address"):
            prof.present_address = address.get("present_address") or prof.present_address
        if hasattr(prof, "permanent_address"):
            prof.permanent_address = address.get("permanent_address") or prof.permanent_address
        if aebas:
            prof.aebas_id = aebas
        if hpr:
            prof.hpr_id = hpr
        if abha:
            prof.abha_id = abha
        if pan:
            prof.pan = pan
        if aadhaar:
            prof.aadhaar = aadhaar
        prof.save()

        # Replace qualifications only when explicitly provided and non-empty (or explicitly cleared)
        quals_in = payload.get("qualifications")
        if isinstance(quals_in, list) and (len(quals_in) > 0 or bool(payload.get("confirm_clear_qualifications"))):
            emp.qualifications.all().delete()
            for q in quals_in:
                if q.get("degree_type") or q.get("subject"):
                    reg_d = None
                    if q.get("reg_date"):
                        try:
                            reg_d = date.fromisoformat(str(q["reg_date"])[:10])
                        except ValueError:
                            reg_d = None
                    EmployeeQualification.objects.create(
                        employee=emp,
                        degree_type=(q.get("degree_type") or "md_ms")[:20],
                        subject=(q.get("subject") or "")[:150],
                        year=int(q["passing_year"]) if str(q.get("passing_year") or "").isdigit() else None,
                        college=(q.get("college_name") or q.get("college") or "")[:255],
                        university=(q.get("university_name") or q.get("university") or "")[:255],
                        reg_no=(q.get("reg_no") or "")[:100],
                        reg_date=reg_d,
                        council=(q.get("council") or "")[:200],
                    )

        exps_in = payload.get("experiences")
        if isinstance(exps_in, list) and (len(exps_in) > 0 or bool(payload.get("confirm_clear_experiences"))):
            if exps_in:
                try:
                    validate_experience_periods(exps_in)
                except Exception as exc:
                    msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
                    return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)
            emp.experience_periods.all().delete()
            can_verify = bool(request.user.role == "admin" or getattr(request.user, "can_verify_nmc_teq", False))
            for ex in exps_in:
                if ex.get("from_date") and ex.get("institution"):
                    is_ongoing = bool(ex.get("is_ongoing"))
                    to_d = None
                    if ex.get("to_date") and not is_ongoing:
                        to_d = date.fromisoformat(str(ex["to_date"])[:10])
                    ver_status = (ex.get("verification_status") or "Pending")[:30]
                    is_ver_elig = ex.get("is_verified_eligible")
                    if not can_verify:
                        ver_status = "Pending"
                        is_ver_elig = None
                    EmployeeExperiencePeriod.objects.create(
                        employee=emp,
                        role_key=(ex.get("role_key") or "other")[:30],
                        designation_title=(ex.get("designation_title") or "")[:150],
                        department=(ex.get("department") or "")[:150],
                        institution=(ex.get("institution") or "")[:255],
                        institution_code=(ex.get("institution_code") or "")[:64],
                        institution_location=(ex.get("institution_location") or "")[:255],
                        from_date=date.fromisoformat(str(ex["from_date"])[:10]),
                        to_date=to_d,
                        is_ongoing=is_ongoing,
                        appointment_type=(ex.get("appointment_type") or "")[:40],
                        is_teaching=bool(ex.get("is_teaching", True)),
                        pg_residency_type=(ex.get("pg_residency_type") or "")[:60],
                        verification_status=ver_status,
                        is_verified_eligible=is_ver_elig,
                        certificate_document_id=ex.get("certificate_document_id") or None,
                        remarks=str(ex.get("remarks") or ""),
                    )

        # Link draft documents to official employee
        EmployeeDocument.objects.filter(draft=draft, employee__isnull=True).update(employee=emp)

        draft.target_employee = emp
        draft.status = EmployeeRegistrationDraft.Status.SUBMITTED
        draft.reviewed_confirmed = True
        draft.save(update_fields=["target_employee", "status", "reviewed_confirmed", "updated_at"])

        log_audit(request, "EMPLOYEE_REGISTRATION_FINALIZED", "Employee", str(emp.id), "success", {"draft_ref": draft.draft_ref})
        return Response(EmployeeSerializer(emp, context={"request": request}).data, status=status.HTTP_200_OK)


class EmployeeDocumentListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = EmployeeDocument.objects.all()
        emp_id = request.query_params.get("employee")
        draft_id = request.query_params.get("draft")
        if emp_id:
            qs = qs.filter(employee_id=int(emp_id))
        elif draft_id:
            qs = qs.filter(draft_id=int(draft_id))
        else:
            qs = qs.none()
        return Response(EmployeeDocumentSerializer(qs, many=True).data)

    def post(self, request):
        if request.user.role == "viewer":
            return Response({"detail": "Write permission required."}, status=status.HTTP_403_FORBIDDEN)

        uploaded = request.FILES.get("file")
        if not uploaded:
            return Response({"detail": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded.size > MAX_DOC_SIZE:
            return Response({"detail": "File exceeds 5 MB limit."}, status=status.HTTP_400_BAD_REQUEST)

        fname = uploaded.name or "document"
        ext = "." + fname.rsplit(".", 1)[-1].lower() if "." in fname else ""
        if ext not in ALLOWED_DOC_EXTS:
            return Response({"detail": "Only JPEG, PNG, and PDF files are permitted."}, status=status.HTTP_400_BAD_REQUEST)

        header = uploaded.read(8)
        uploaded.seek(0)
        is_valid_magic = (
            header.startswith(b"%PDF")
            or header.startswith(b"\x89PNG\r\n\x1a\n")
            or header.startswith(b"\xff\xd8\xff")
        )
        if not is_valid_magic:
            return Response({"detail": "Invalid file signature for JPEG/PNG/PDF."}, status=status.HTTP_400_BAD_REQUEST)

        emp_id = request.data.get("employee")
        draft_id = request.data.get("draft")
        if not emp_id and not draft_id:
            return Response({"detail": "employee or draft ID is required."}, status=status.HTTP_400_BAD_REQUEST)

        doc = EmployeeDocument.objects.create(
            employee_id=int(emp_id) if emp_id else None,
            draft_id=int(draft_id) if draft_id else None,
            category=(request.data.get("category") or "other_docs")[:64],
            document_name=(request.data.get("document_name") or fname)[:150],
            requirement=(request.data.get("requirement") or "Optional")[:20],
            file=uploaded,
            original_filename=fname[:255],
            content_type=(uploaded.content_type or "")[:100],
            file_size=uploaded.size,
            verification_status=EmployeeDocument.VerificationStatus.UPLOADED,
            uploaded_by=request.user,
        )
        log_audit(request, "EMPLOYEE_DOCUMENT_UPLOADED", "EmployeeDocument", str(doc.id), "success")
        return Response(EmployeeDocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


class EmployeeDocumentDetailView(APIView):
    permission_classes = [IsAuthenticated, CanWriteRecords]

    def delete(self, request, pk: int):
        doc = get_object_or_404(EmployeeDocument, pk=pk)
        doc.file.delete(save=False)
        doc.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class EmployeeDocumentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk: int):
        doc = get_object_or_404(EmployeeDocument, pk=pk)
        with doc.file.open("rb") as f:
            raw = f.read()
        resp = HttpResponse(raw, content_type=doc.content_type or "application/octet-stream")
        resp["Content-Disposition"] = f'inline; filename="{doc.original_filename}"'
        resp["Cache-Control"] = "no-store, private"
        return resp


class EmployeeDocumentVerifyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk: int):
        if not (
            request.user.role == "admin"
            or request.user.can_verify_onboarding
            or request.user.can_verify_nmc_teq
        ):
            return Response({"detail": "Document verification permission required."}, status=status.HTTP_403_FORBIDDEN)

        doc = get_object_or_404(EmployeeDocument, pk=pk)
        new_status = (request.data.get("verification_status") or "").strip()
        if new_status not in ("Verified", "Rejected", "Uploaded"):
            return Response({"detail": "Invalid verification_status."}, status=status.HTTP_400_BAD_REQUEST)

        doc.verification_status = new_status
        doc.verification_remarks = str(request.data.get("verification_remarks") or "")
        doc.verified_by = request.user
        doc.verified_at = timezone.now()
        doc.save(update_fields=["verification_status", "verification_remarks", "verified_by", "verified_at"])
        log_audit(request, "EMPLOYEE_DOCUMENT_VERIFIED", "EmployeeDocument", str(doc.id), "success", {"status": new_status})
        return Response(EmployeeDocumentSerializer(doc).data)


class EmployeeValidateExperienceView(APIView):
    """Validate candidate or employee experience periods against Phase 1.8.3 date/overlap rules."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        periods = (request.data or {}).get("experiences") or []
        try:
            validate_experience_periods(periods)
        except Exception as exc:
            msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
            return Response({"valid": False, "detail": msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"valid": True})


class EmployeeExperienceSummaryView(APIView):
    """Authoritative backend calculation for unsaved or saved experience rows."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        as_of_str = str(data.get("as_of") or "")[:10]
        try:
            ref_date = date.fromisoformat(as_of_str) if len(as_of_str) == 10 else date.today()
        except ValueError:
            ref_date = date.today()

        experiences = data.get("experiences") or []
        rows = []
        all_iv = []
        teach_iv = []
        verified_iv = []
        role_iv: dict[str, list[tuple[date, date]]] = {}
        raw_overlap = []

        for idx, ex in enumerate(experiences):
            f_str = str(ex.get("from_date") or "")[:10]
            t_str = str(ex.get("to_date") or "")[:10]
            is_ongoing = bool(ex.get("is_ongoing"))
            f_d = date.fromisoformat(f_str) if len(f_str) == 10 else None
            t_d = ref_date if is_ongoing else (date.fromisoformat(t_str) if len(t_str) == 10 else None)
            if t_d and is_ongoing and t_d > ref_date:
                t_d = ref_date
            dur = calculate_calendar_duration(f_d, t_d, inclusive_end=True) if (f_d and t_d and t_d >= f_d) else {"years": 0, "months": 0, "days": 0, "display": ""}
            rk = (ex.get("role_key") or "other").lower()
            norm_rk = "jr" if rk in ("jr1", "jr2", "jr3") else rk
            if f_d and t_d and t_d >= f_d:
                all_iv.append((f_d, t_d))
                if ex.get("is_teaching", True) and norm_rk in ("jr", "sr", "tutor", "demonstrator", "asst_prof", "assoc_prof", "professor"):
                    teach_iv.append((f_d, t_d))
                    role_iv.setdefault(norm_rk, []).append((f_d, t_d))
                    if ex.get("is_verified_eligible") is True:
                        verified_iv.append((f_d, t_d))
                raw_overlap.append({
                    "role_key": rk,
                    "designation_title": ex.get("designation_title") or rk,
                    "institution": ex.get("institution") or "",
                    "appointment_type": ex.get("appointment_type") or "",
                    "from_date": f_d,
                    "eff_to_date": t_d,
                })
            rows.append({
                "index": idx,
                "years": dur["years"],
                "months": dur["months"],
                "days": dur["days"],
                "display": dur["display"],
            })

        desig_wise = {
            rk: duration_from_intervals(role_iv.get(rk, []), inclusive_end=True)
            for rk in ("jr", "sr", "tutor", "demonstrator", "asst_prof", "assoc_prof", "professor")
        }
        return Response({
            "as_of": ref_date.isoformat(),
            "rows": rows,
            "designation_wise": desig_wise,
            "total_professional_experience": duration_from_intervals(all_iv, inclusive_end=True),
            "total_recorded_teaching_experience": duration_from_intervals(teach_iv, inclusive_end=True),
            "total_verified_eligible_teaching_experience": duration_from_intervals(verified_iv, inclusive_end=True),
            "overlap_warnings": detect_overlapping_periods(raw_overlap),
        })


class EmployeeRegistrationPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        mode = (data.get("mode") or "declaration").lower()
        if mode not in ("declaration", "draft", "final", "checklist", "combined"):
            return Response({"detail": "Invalid PDF mode."}, status=status.HTTP_400_BAD_REQUEST)

        payload = dict(data.get("payload") or {})
        draft_id = data.get("draft_id")
        employee_id = data.get("employee_id")
        form_id = (data.get("form_id") or "faculty_sr_tutor").strip()
        as_of_str = str(data.get("as_of_date") or "")[:10]
        try:
            as_of_date = date.fromisoformat(as_of_str) if len(as_of_str) == 10 else date.today()
        except ValueError:
            as_of_date = date.today()
        academic_year = str(data.get("academic_year") or "2025-2026")
        financial_year = str(data.get("financial_year") or "2025-26")

        emp_obj = Employee.objects.filter(pk=employee_id).first() if employee_id else None
        draft_obj = EmployeeRegistrationDraft.objects.filter(pk=draft_id).first() if draft_id else None
        if draft_obj and not payload:
            payload = dict(draft_obj.payload or {})

        # Resolve department / designation / unit names cleanly
        employment = dict(payload.get("employment") or {})
        if employment.get("department") and not employment.get("department_name"):
            d_obj = Department.objects.filter(pk=employment["department"]).first()
            if d_obj:
                employment["department_name"] = d_obj.name
        if employment.get("designation") and not employment.get("designation_title"):
            dg_obj = Designation.objects.filter(pk=employment["designation"]).first()
            if dg_obj:
                employment["designation_title"] = dg_obj.title
        if employment.get("unit") and not employment.get("unit_name"):
            u_obj = DepartmentUnit.objects.filter(pk=employment["unit"]).first()
            if u_obj:
                employment["unit_name"] = u_obj.unit_name
        payload["employment"] = employment

        docs_qs = EmployeeDocument.objects.none()
        if emp_obj:
            docs_qs = EmployeeDocument.objects.filter(employee=emp_obj)
        elif draft_obj:
            docs_qs = EmployeeDocument.objects.filter(draft=draft_obj)

        photo_bytes = None
        photo_mime = "image/jpeg"
        photo_doc = docs_qs.filter(category="profile_photo").first()
        if photo_doc and photo_doc.file:
            try:
                with photo_doc.file.open("rb") as pf:
                    photo_bytes = pf.read()
                photo_mime = photo_doc.content_type or "image/jpeg"
            except Exception:
                photo_bytes = None

        include_sensitive = bool(
            request.user.role == "admin" or getattr(request.user, "can_view_sensitive_declarations", False)
        )

        # Page 5 default: Original Faculty/SR/Tutor Declaration PDF (never generic registration summary or appended sheets)
        if mode in ("declaration", "draft", "final"):
            if emp_obj and not data.get("use_draft_payload"):
                pdf_bytes = render_declaration_pdf(
                    employee=emp_obj,
                    form_id=form_id,
                    academic_year=academic_year,
                    financial_year=financial_year,
                    as_of_date=as_of_date,
                    draft_mode=True,
                )
            else:
                pdf_bytes = render_declaration_from_draft_payload(
                    payload=payload,
                    form_id=form_id,
                    academic_year=academic_year,
                    financial_year=financial_year,
                    as_of_date=as_of_date,
                    photo_bytes=photo_bytes,
                    photo_mime=photo_mime,
                    include_sensitive=include_sensitive,
                    draft_mode=True,
                )
            emp_code = emp_obj.employee_id if emp_obj else (employment.get("employee_id") or "DRAFT")
            fname = f"{emp_code}_Faculty_SR_Tutor_Declaration.pdf"
            resp = HttpResponse(pdf_bytes, content_type="application/pdf")
            resp["Content-Disposition"] = f'inline; filename="{fname}"'
            resp["Cache-Control"] = "no-store, private"
            return resp

        # Legacy explicit checklist / combined mode if requested outside Page 5
        docs_data = EmployeeDocumentSerializer(docs_qs, many=True).data
        inst = InstitutionSettings.get_solo()
        pdf_bytes = build_employee_registration_pdf(
            payload=payload,
            mode="final" if mode == "combined" and emp_obj else mode,
            draft_ref=draft_obj.draft_ref if draft_obj else "",
            employee_id=emp_obj.employee_id if emp_obj else "",
            photo_bytes=photo_bytes,
            photo_mime=photo_mime,
            documents=docs_data,
            promotions=[],
            include_sensitive=include_sensitive,
            institution_name=inst.institution_name,
        )
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = 'inline; filename="Employee_Document_Checklist.pdf"'
        resp["Cache-Control"] = "no-store, private"
        return resp
