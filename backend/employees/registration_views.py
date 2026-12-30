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
from core.models import Department, DepartmentUnit, Designation, InstitutionSettings
from core.validators import (
    compose_full_name,
    validate_aadhaar,
    validate_abha,
    validate_email_address,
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

        if draft.status == EmployeeRegistrationDraft.Status.SUBMITTED and draft.target_employee:
            return Response(EmployeeSerializer(draft.target_employee).data)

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

        emp_payload = {
            "employee_id": employment.get("employee_id") or "",
            "salutation": salutation,
            "first_name": first_name,
            "last_name": last_name,
            "full_name": full_name,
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
            "extra_fields": {
                "registration_details": {
                    "personal": personal,
                    "contact": contact,
                    "address": address,
                    "declaration": declaration,
                }
            },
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

        # Replace qualifications & experiences if provided in payload
        if isinstance(payload.get("qualifications"), list):
            emp.qualifications.all().delete()
            for q in payload["qualifications"]:
                if q.get("degree_type") or q.get("subject"):
                    EmployeeQualification.objects.create(
                        employee=emp,
                        degree_type=(q.get("degree_type") or "md_ms")[:20],
                        subject=(q.get("subject") or "")[:150],
                        year=int(q["passing_year"]) if str(q.get("passing_year") or "").isdigit() else None,
                        college=(q.get("college_name") or q.get("college") or "")[:255],
                        university=(q.get("university_name") or q.get("university") or "")[:255],
                    )

        if isinstance(payload.get("experiences"), list):
            emp.experience_periods.all().delete()
            for ex in payload["experiences"]:
                if ex.get("from_date") and ex.get("institution"):
                    EmployeeExperiencePeriod.objects.create(
                        employee=emp,
                        role_key=(ex.get("role_key") or "other")[:40],
                        department=(ex.get("department") or "")[:150],
                        institution=(ex.get("institution") or "")[:200],
                        from_date=date.fromisoformat(ex["from_date"][:10]),
                        to_date=date.fromisoformat(ex["to_date"][:10]) if ex.get("to_date") and not ex.get("is_ongoing") else None,
                        is_ongoing=bool(ex.get("is_ongoing")),
                    )

        # Link draft documents to official employee
        EmployeeDocument.objects.filter(draft=draft, employee__isnull=True).update(employee=emp)

        draft.target_employee = emp
        draft.status = EmployeeRegistrationDraft.Status.SUBMITTED
        draft.reviewed_confirmed = True
        draft.save(update_fields=["target_employee", "status", "reviewed_confirmed", "updated_at"])

        log_audit(request, "EMPLOYEE_REGISTRATION_FINALIZED", "Employee", str(emp.id), "success", {"draft_ref": draft.draft_ref})
        return Response(EmployeeSerializer(emp).data, status=status.HTTP_200_OK)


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


class EmployeeRegistrationPDFView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        data = request.data or {}
        mode = (data.get("mode") or "draft").lower()
        if mode not in ("draft", "final", "checklist", "combined"):
            return Response({"detail": "Invalid PDF mode."}, status=status.HTTP_400_BAD_REQUEST)

        payload = dict(data.get("payload") or {})
        draft_id = data.get("draft_id")
        employee_id = data.get("employee_id")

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
        docs_data = EmployeeDocumentSerializer(docs_qs, many=True).data

        # Photo lookup: uploaded profile_photo document first, then declaration profile photo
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

        promotions = []
        if emp_obj:
            promotions = [
                {
                    "previous_designation_title": p.previous_designation.title if p.previous_designation else "—",
                    "new_designation_title": p.new_designation.title if p.new_designation else "—",
                    "new_department_name": p.new_department.name if p.new_department else "—",
                    "effective_date": p.effective_date.isoformat(),
                    "order_number": p.order_number,
                }
                for p in emp_obj.promotion_history.select_related("previous_designation", "new_designation", "new_department")
            ]

        inst = InstitutionSettings.get_solo()
        include_sensitive = bool(
            request.user.role == "admin" or getattr(request.user, "can_view_sensitive_declarations", False)
        )
        base_mode = "final" if mode == "combined" and emp_obj else mode
        pdf_bytes = build_employee_registration_pdf(
            payload=payload,
            mode=base_mode,
            draft_ref=draft_obj.draft_ref if draft_obj else "",
            employee_id=emp_obj.employee_id if emp_obj else "",
            photo_bytes=photo_bytes,
            photo_mime=photo_mime,
            documents=docs_data,
            promotions=promotions,
            include_sensitive=include_sensitive,
            institution_name=inst.institution_name,
        )

        if mode == "combined":
            attach_tuples = []
            for d_obj in docs_qs:
                if d_obj.verification_status in ("Verified", "Uploaded") and d_obj.file:
                    try:
                        with d_obj.file.open("rb") as af:
                            attach_tuples.append((af.read(), d_obj.content_type or ""))
                    except Exception:
                        continue
            pdf_bytes = merge_registration_with_attachments(pdf_bytes, attach_tuples)

        fname_map = {
            "draft": "Employee_Registration_Draft.pdf",
            "final": "Employee_Registration_Final.pdf",
            "checklist": "Employee_Document_Checklist.pdf",
            "combined": "Employee_Registration_With_Attachments.pdf",
        }
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'inline; filename="{fname_map[mode]}"'
        resp["Cache-Control"] = "no-store, private"
        return resp
