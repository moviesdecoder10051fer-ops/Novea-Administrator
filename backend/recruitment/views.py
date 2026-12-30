import json
import secrets
from datetime import date, timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from core.audit import log_audit
from core.models import AuditLog, Department, Designation, DeveloperConfig, MasterItem
from core.validators import (
    compose_full_name,
    validate_email_address,
    validate_experience_periods,
    validate_mobile_number,
    validate_person_name,
)


def get_client_ip(request) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR")
    return xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR", "")
from declarations.models import (
    EmployeeDeclarationProfile,
    EmployeeEvidenceReference,
    EmployeeExperiencePeriod,
    EmployeeQualification,
)
from declarations.services import compute_age
from employees.models import Employee
from .models import (
    Applicant,
    ApplicantDocument,
    ApplicantExperience,
    ApplicantQualification,
    Application,
    ApplicationStatusHistory,
    EmploymentOffer,
    Interview,
    InterviewEvaluation,
    JobOpening,
    OnboardingRecord,
    PublicApplicationDraft,
    RecruitmentSettings,
)
from .permissions import (
    CanAdminRecruitment,
    CanConvertApplicants,
    CanEvaluateInterviews,
    CanScreenApplications,
    CanVerifyOnboarding,
    CanViewAnyHR,
)
from .serializers import (
    ApplicantDocumentSerializer,
    ApplicantExperienceSerializer,
    ApplicantQualificationSerializer,
    ApplicantSerializer,
    ApplicationListSerializer,
    ApplicationStatusHistorySerializer,
    EmploymentOfferSerializer,
    InterviewEvaluationSerializer,
    InterviewSerializer,
    JobOpeningSerializer,
    OnboardingRecordSerializer,
    RecruitmentSettingsSerializer,
)

ALLOWED_UPLOAD_MIMES = {"application/pdf", "image/png", "image/jpeg"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


class PublicApplyThrottle(AnonRateThrottle):
    scope = "public_apply"
    rate = "30/minute"


class PublicHelperThrottle(AnonRateThrottle):
    scope = "public_helper"
    rate = "180/minute"


def _parse_json_field(raw, default):
    if raw is None or raw == "":
        return default
    if isinstance(raw, (list, dict)):
        return raw
    try:
        return json.loads(raw)
    except Exception:
        return default


def _generate_reference_number() -> str:
    yr = date.today().year
    for _ in range(10):
        code = secrets.token_hex(3).upper()
        ref = f"APP-{yr}-{code}"
        if not Application.objects.filter(reference_number=ref).exists():
            return ref
    return f"APP-{yr}-{secrets.token_hex(4).upper()}"


def _next_employee_id(settings_obj: RecruitmentSettings, joining_date: date) -> str:
    dev_cfg = DeveloperConfig.get_config("employee_id_config")
    raw_prefix = str(dev_cfg.get("prefix") or settings_obj.employee_id_prefix or "EMP").strip()
    sep = str(dev_cfg.get("separator") or "-")
    prefix = f"{raw_prefix}{sep}{joining_date.year}{sep}" if sep else f"{raw_prefix}-{joining_date.year}-"
    pad = max(3, min(8, int(dev_cfg.get("padding") or settings_obj.employee_id_padding or 4)))
    last = Employee.objects.select_for_update().filter(employee_id__startswith=prefix).order_by("-employee_id").first()
    seq = 1
    if last:
        try:
            seq = int(last.employee_id.replace(prefix, "")) + 1
        except (ValueError, IndexError):
            seq = Employee.objects.count() + 1
    candidate = f"{prefix}{seq:0{pad}d}"
    while Employee.objects.filter(employee_id=candidate).exists():
        seq += 1
        candidate = f"{prefix}{seq:0{pad}d}"
    return candidate


# ==============================================================================
# PUBLIC /apply ENDPOINTS
# ==============================================================================

class PublicMetaView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        cfg = RecruitmentSettings.get_solo()
        today = date.today()
        jobs = (
            JobOpening.objects.filter(is_published=True)
            .filter(Q(closes_on__isnull=True) | Q(closes_on__gte=today))
            .select_related("department", "designation")
        )
        requested_job = (request.query_params.get("job") or "").strip()
        job_status = {"requested": requested_job, "found": False, "closed": False, "job": None}
        if requested_job:
            j_obj = (
                JobOpening.objects.filter(Q(code__iexact=requested_job) | Q(pk=int(requested_job) if requested_job.isdigit() else -1))
                .select_related("department", "designation")
                .first()
            )
            if j_obj:
                is_closed = (not j_obj.is_published) or (j_obj.closes_on is not None and j_obj.closes_on < today)
                job_status = {
                    "requested": requested_job,
                    "found": True,
                    "closed": is_closed,
                    "job": JobOpeningSerializer(j_obj).data if not is_closed else {"title": j_obj.title, "code": j_obj.code},
                }

        depts = Department.objects.filter(is_active=True).order_by("display_order", "name")
        desigs = Designation.objects.filter(is_active=True).order_by("display_order", "title")
        quals = MasterItem.objects.filter(category="qualification", is_active=True).order_by("display_order", "name")
        return Response({
            "public_apply_enabled": cfg.public_apply_enabled,
            "application_base_url": cfg.application_base_url,
            "privacy_notice_text": cfg.privacy_notice_text,
            "job_openings": JobOpeningSerializer(jobs, many=True).data,
            "requested_job_status": job_status,
            "departments": [{"id": d.id, "name": d.name, "code": d.code} for d in depts],
            "designations": [{"id": g.id, "title": g.title, "code": g.code} for g in desigs],
            "qualifications": [{"id": q.id, "code": q.code, "name": q.name} for q in quals],
        })


class PublicValidateExperienceView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicHelperThrottle]

    def post(self, request):
        periods = (request.data or {}).get("experiences") or []
        try:
            validate_experience_periods(periods)
        except Exception as exc:
            msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
            return Response({"valid": False, "detail": msg}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"valid": True})


class PublicDraftView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicHelperThrottle]

    def get(self, request, token: str = ""):
        if not token:
            return Response({"detail": "Draft token required."}, status=status.HTTP_400_BAD_REQUEST)
        draft = PublicApplicationDraft.objects.filter(draft_token=token, expires_at__gte=timezone.now()).first()
        if not draft:
            return Response({"detail": "Draft not found or expired."}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            "draft_token": draft.draft_token,
            "current_step": draft.current_step,
            "payload": draft.payload,
            "expires_at": draft.expires_at,
        })

    def post(self, request, token: str = ""):
        data = request.data or {}
        tok = (token or data.get("draft_token") or "").strip()
        payload = data.get("payload") or {}
        step = max(1, min(5, int(data.get("current_step") or 1)))
        expires_at = timezone.now() + timedelta(days=7)
        if tok:
            draft = PublicApplicationDraft.objects.filter(draft_token=tok, expires_at__gte=timezone.now()).first()
            if draft:
                draft.current_step = step
                draft.payload = payload
                draft.expires_at = expires_at
                draft.save(update_fields=["current_step", "payload", "expires_at", "updated_at"])
                return Response({"draft_token": draft.draft_token, "current_step": draft.current_step, "expires_at": draft.expires_at})

        new_tok = secrets.token_urlsafe(32)
        draft = PublicApplicationDraft.objects.create(
            draft_token=new_tok,
            current_step=step,
            payload=payload,
            expires_at=expires_at,
        )
        return Response({"draft_token": draft.draft_token, "current_step": draft.current_step, "expires_at": draft.expires_at}, status=status.HTTP_201_CREATED)


class PublicApplyView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicApplyThrottle]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @transaction.atomic
    def post(self, request):
        cfg = RecruitmentSettings.get_solo()
        if not cfg.public_apply_enabled:
            return Response(
                {"detail": "Online applications are currently closed."},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = request.data
        # Honeypot anti-spam check
        if (data.get("website_hp") or "").strip():
            return Response({"detail": "Invalid submission."}, status=status.HTTP_400_BAD_REQUEST)

        if str(data.get("consent_accepted")).lower() not in ("true", "1", "yes"):
            return Response(
                {"consent_accepted": "You must accept the privacy notice and consent to submit."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        salutation = (data.get("salutation") or "").strip()
        if salutation.lower() == "none":
            salutation = ""
        first_name = (data.get("first_name") or "").strip()
        last_name = (data.get("last_name") or "").strip()
        full_name = (data.get("full_name") or "").strip()
        try:
            if first_name:
                validate_person_name(first_name, "First name")
                validate_person_name(last_name, "Last name")
                full_name = compose_full_name(salutation, first_name, last_name)
            elif full_name:
                if "<" in full_name or ">" in full_name:
                    return Response({"full_name": "Full name must not contain HTML markup."}, status=status.HTTP_400_BAD_REQUEST)
            else:
                return Response({"first_name": "First name is required."}, status=status.HTTP_400_BAD_REQUEST)
            contact_number = validate_mobile_number(data.get("contact_number") or "", "Mobile number")
            email = validate_email_address(data.get("email") or "") if (data.get("email") or "").strip() else ""
        except Exception as exc:
            msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
            return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)

        present_location = _parse_json_field(data.get("present_location"), {})
        permanent_location = _parse_json_field(data.get("permanent_location"), {})
        birth_location = _parse_json_field(data.get("birth_location"), {})
        present_address = (data.get("present_address") or "").strip()
        if not present_address and isinstance(present_location, dict):
            present_address = ", ".join(
                p for p in [present_location.get("city_name"), present_location.get("district_name"), present_location.get("state_name"), present_location.get("country_name")] if p
            )
        permanent_address = (data.get("permanent_address") or "").strip() or present_address
        gender = (data.get("gender") or "").strip()
        dob_raw = (data.get("date_of_birth") or "").strip()

        if not contact_number:
            return Response({"contact_number": "Primary mobile number is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not present_address:
            return Response({"present_address": "Present address or location (state/city) is required."}, status=status.HTTP_400_BAD_REQUEST)

        dob = None
        if dob_raw:
            try:
                dob = date.fromisoformat(dob_raw)
            except ValueError:
                return Response({"date_of_birth": "Invalid date format (YYYY-MM-DD)."}, status=status.HTTP_400_BAD_REQUEST)
            if dob >= date.today():
                return Response({"date_of_birth": "Date of birth must be in the past."}, status=status.HTTP_400_BAD_REQUEST)

        job = None
        job_raw = str(data.get("job_opening") or "").strip()
        if job_raw:
            job = JobOpening.objects.filter(
                Q(pk=int(job_raw) if job_raw.isdigit() else -1) | Q(code__iexact=job_raw)
            ).select_related("department", "designation").first()
            if not job or not job.is_published or (job.closes_on and job.closes_on < date.today()):
                return Response({"detail": "This vacancy is closed or no longer accepting applications."}, status=status.HTTP_400_BAD_REQUEST)

        if job:
            # Lock department & designation to the selected vacancy
            dept = job.department
            desig = job.designation
            if job.require_dob and not dob:
                return Response({"date_of_birth": "Date of birth is required for this vacancy."}, status=status.HTTP_400_BAD_REQUEST)
            if job.require_email and not email:
                return Response({"email": "Email address is required for this vacancy."}, status=status.HTTP_400_BAD_REQUEST)
            if job.require_resume and not request.FILES.get("resume"):
                return Response({"resume": "Resume / CV is required for this vacancy."}, status=status.HTTP_400_BAD_REQUEST)
        else:
            dept_raw = str(data.get("preferred_department") or "").strip()
            desig_raw = str(data.get("preferred_designation") or "").strip()
            if not dept_raw.isdigit() or not desig_raw.isdigit():
                return Response(
                    {"detail": "Preferred department and designation are required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            dept = get_object_or_404(Department, pk=int(dept_raw), is_active=True)
            desig = get_object_or_404(Designation, pk=int(desig_raw), is_active=True)

        # Duplicate submission guard (same contact_number + department/job within 2 minutes)
        recent_dup = Application.objects.filter(
            applicant__contact_number=contact_number,
            preferred_department=dept,
            preferred_designation=desig,
            submitted_at__gte=timezone.now() - timedelta(minutes=2),
        ).first()
        if recent_dup:
            return Response(
                {"detail": f"Duplicate submission detected. Your application reference is {recent_dup.reference_number}."},
                status=status.HTTP_409_CONFLICT,
            )

        exps = _parse_json_field(data.get("experiences"), [])
        exp_type = (data.get("experience_type") or ("Experienced" if exps else "Fresher")).strip()
        if exp_type == "Experienced" and exps:
            try:
                validate_experience_periods(exps)
            except Exception as exc:
                msg = exc.messages[0] if hasattr(exc, "messages") else str(exc)
                return Response({"experiences": msg}, status=status.HTTP_400_BAD_REQUEST)

        # Validate uploaded files before creating DB records
        file_specs = []
        for field_name, doc_type, label in (
            ("resume", ApplicantDocument.DocType.RESUME, "Resume / CV"),
            ("photo", ApplicantDocument.DocType.PHOTO, "Passport Photograph"),
            ("certificate", ApplicantDocument.DocType.CERTIFICATE, "Qualification Certificate"),
        ):
            f = request.FILES.get(field_name)
            if f:
                if f.size > MAX_UPLOAD_BYTES:
                    return Response(
                        {field_name: f"{label} exceeds 5 MB limit."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                ctype = getattr(f, "content_type", "") or ""
                if ctype not in ALLOWED_UPLOAD_MIMES:
                    return Response(
                        {field_name: f"{label} must be PDF, PNG, or JPEG."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if doc_type == ApplicantDocument.DocType.PHOTO and ctype not in ("image/png", "image/jpeg"):
                    return Response(
                        {"photo": "Photograph must be PNG or JPEG."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                file_specs.append((doc_type, label, f, ctype))

        applicant = Applicant.objects.create(
            salutation=salutation,
            first_name=first_name,
            last_name=last_name,
            full_name=full_name,
            date_of_birth=dob,
            gender=gender,
            email=email,
            contact_number=contact_number,
            alternate_mobile=(data.get("alternate_mobile") or "").strip(),
            father_name=(data.get("father_name") or "").strip(),
            mother_name=(data.get("mother_name") or "").strip(),
            guardian_name=(data.get("guardian_name") or "").strip(),
            guardian_relationship=(data.get("guardian_relationship") or "").strip(),
            mother_tongue=(data.get("mother_tongue") or "").strip(),
            languages_known=_parse_json_field(data.get("languages_known"), []),
            present_address=present_address,
            permanent_address=permanent_address,
            present_location=present_location if isinstance(present_location, dict) else {},
            permanent_location=permanent_location if isinstance(permanent_location, dict) else {},
            birth_location=birth_location if isinstance(birth_location, dict) else {},
        )

        ref = _generate_reference_number()
        token = secrets.token_urlsafe(24)
        pubs = data.get("publications_count")
        pubs_int = int(pubs) if str(pubs).isdigit() else None

        app = Application.objects.create(
            reference_number=ref,
            tracking_token=token,
            tracking_token_expires_at=timezone.now() + timedelta(days=30),
            job_opening=job,
            applicant=applicant,
            preferred_department=dept,
            preferred_designation=desig,
            status=Application.Status.SUBMITTED,
            application_source=(data.get("application_source") or "Website")[:40],
            experience_type=exp_type[:20],
            highest_qualification=(data.get("highest_qualification") or "")[:120],
            specialisation=(data.get("specialisation") or "")[:150],
            medical_council_name=(data.get("medical_council_name") or "")[:200],
            medical_council_reg_no=(data.get("medical_council_reg_no") or "")[:100],
            registration_state=(data.get("registration_state") or "")[:120],
            extra_payload=_parse_json_field(data.get("extra_payload"), {}),
            academic_summary=(data.get("academic_summary") or "").strip(),
            publications_count=pubs_int,
            consent_accepted=True,
            consent_at=timezone.now(),
        )

        quals = _parse_json_field(data.get("qualifications"), [])
        for q in quals:
            if isinstance(q, dict) and (q.get("subject") or q.get("college") or q.get("degree_type")):
                qs = ApplicantQualificationSerializer(data=q)
                qs.is_valid(raise_exception=True)
                qs.save(application=app)

        for ex in exps:
            if isinstance(ex, dict) and (ex.get("institution") or ex.get("role_key")):
                es = ApplicantExperienceSerializer(data=ex)
                es.is_valid(raise_exception=True)
                es.save(application=app)

        for doc_type, label, f, ctype in file_specs:
            ApplicantDocument.objects.create(
                application=app,
                doc_type=doc_type,
                title=label,
                file=f,
                original_filename=f.name[:255],
                content_type=ctype,
                file_size=f.size,
                verified=None,  # Never auto-verified on upload
            )

        ApplicationStatusHistory.objects.create(
            application=app,
            from_status="",
            to_status=Application.Status.SUBMITTED,
            note="Submitted via public online application portal.",
        )

        return Response(
            {
                "reference_number": app.reference_number,
                "tracking_token": app.tracking_token,
                "tracking_expires_at": app.tracking_token_expires_at,
                "status": app.status,
                "submitted_at": app.submitted_at,
                "message": "Application submitted successfully. Keep your reference number and tracking token safe.",
            },
            status=status.HTTP_201_CREATED,
        )


class PublicTrackView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicApplyThrottle]

    def _get_app(self, request):
        ref = (request.query_params.get("reference") or request.data.get("reference") or "").strip()
        tok = (request.query_params.get("token") or request.data.get("token") or "").strip()
        if not ref or not tok:
            return None, Response(
                {"detail": "Reference number and tracking token are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        app = Application.objects.select_related(
            "applicant", "preferred_department", "preferred_designation", "job_opening"
        ).filter(reference_number=ref, tracking_token=tok).first()
        if not app or not app.is_tracking_valid():
            return None, Response(
                {"detail": "Invalid or expired tracking link."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return app, None

    def get(self, request):
        app, err = self._get_app(request)
        if err:
            return err
        return Response({
            "reference_number": app.reference_number,
            "status": app.status,
            "submitted_at": app.submitted_at,
            "can_edit": app.status in (Application.Status.SUBMITTED, Application.Status.UNDER_REVIEW),
            "applicant": ApplicantSerializer(app.applicant).data,
            "department_name": app.preferred_department.name,
            "designation_title": app.preferred_designation.title,
            "job_title": app.job_opening.title if app.job_opening else "",
            "academic_summary": app.academic_summary,
            "status_history": ApplicationStatusHistorySerializer(app.status_history.all(), many=True).data,
        })

    def patch(self, request):
        app, err = self._get_app(request)
        if err:
            return err
        if app.status not in (Application.Status.SUBMITTED, Application.Status.UNDER_REVIEW):
            return Response(
                {"detail": "Application can no longer be edited at this stage."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        applicant = app.applicant
        for field in ("contact_number", "present_address", "permanent_address"):
            if field in request.data and str(request.data[field]).strip():
                setattr(applicant, field, str(request.data[field]).strip())
        applicant.save()
        if "academic_summary" in request.data:
            app.academic_summary = str(request.data["academic_summary"]).strip()
            app.save(update_fields=["academic_summary", "updated_at"])
        return Response({"detail": "Application details updated.", "status": app.status})


# ==============================================================================
# AUTHENTICATED HR MANAGEMENT ENDPOINTS
# ==============================================================================

class RecruitmentDashboardView(APIView):
    permission_classes = [CanViewAnyHR]

    def get(self, request):
        by_status = dict(
            Application.objects.values_list("status").annotate(c=Count("id"))
        )
        total_apps = Application.objects.count()
        recent = Application.objects.select_related(
            "applicant", "preferred_department", "preferred_designation", "job_opening"
        )[:8]
        upcoming_interviews = Interview.objects.filter(
            status=Interview.Status.SCHEDULED, scheduled_at__gte=timezone.now()
        ).select_related("application", "application__applicant")[:6]

        return Response({
            "total_openings": JobOpening.objects.filter(is_published=True).count(),
            "total_applications": total_apps,
            "pending_review_count": (
                by_status.get(Application.Status.SUBMITTED, 0)
                + by_status.get(Application.Status.UNDER_REVIEW, 0)
            ),
            "shortlisted_count": by_status.get(Application.Status.SHORTLISTED, 0),
            "interview_scheduled_count": by_status.get(Application.Status.INTERVIEW_SCHEDULED, 0),
            "interview_completed_count": by_status.get(Application.Status.INTERVIEW_COMPLETED, 0),
            "interview_count": (
                by_status.get(Application.Status.INTERVIEW_SCHEDULED, 0)
                + by_status.get(Application.Status.INTERVIEW_COMPLETED, 0)
            ),
            "selected_count": by_status.get(Application.Status.SELECTED, 0),
            "rejected_count": by_status.get(Application.Status.REJECTED, 0),
            "waitlisted_count": by_status.get(Application.Status.WAITLISTED, 0),
            "offer_issued_count": by_status.get(Application.Status.OFFER_ISSUED, 0),
            "joining_pending_count": (
                by_status.get(Application.Status.OFFER_ACCEPTED, 0)
                + by_status.get(Application.Status.DOCUMENT_VERIFICATION, 0)
                + by_status.get(Application.Status.JOINING_CONFIRMED, 0)
            ),
            "onboarding_count": (
                by_status.get(Application.Status.OFFER_ISSUED, 0)
                + by_status.get(Application.Status.OFFER_ACCEPTED, 0)
                + by_status.get(Application.Status.DOCUMENT_VERIFICATION, 0)
                + by_status.get(Application.Status.JOINING_CONFIRMED, 0)
            ),
            "converted_count": by_status.get(Application.Status.CONVERTED_TO_EMPLOYEE, 0),
            "by_status": by_status,
            "recent_applications": ApplicationListSerializer(recent, many=True).data,
            "upcoming_interviews": InterviewSerializer(upcoming_interviews, many=True).data,
        })


class RecruitmentSettingsView(APIView):
    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT"):
            return [CanAdminRecruitment()]
        return [CanViewAnyHR()]

    def get(self, request):
        return Response(RecruitmentSettingsSerializer(RecruitmentSettings.get_solo()).data)

    def patch(self, request):
        cfg = RecruitmentSettings.get_solo()
        ser = RecruitmentSettingsSerializer(cfg, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        log_audit(request, "RECRUITMENT_SETTINGS_UPDATED", "RecruitmentSettings", "1")
        return Response(ser.data)


class JobOpeningListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [CanAdminRecruitment()]
        return [CanViewAnyHR()]

    def get(self, request):
        qs = JobOpening.objects.select_related("department", "designation").all()
        return Response(JobOpeningSerializer(qs, many=True).data)

    def post(self, request):
        ser = JobOpeningSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        obj = ser.save(created_by=request.user)
        log_audit(request, "JOB_OPENING_CREATED", "JobOpening", str(obj.id), details={"code": obj.code})
        return Response(JobOpeningSerializer(obj).data, status=status.HTTP_201_CREATED)


class JobOpeningDetailView(APIView):
    def get_permissions(self):
        if self.request.method in ("PATCH", "PUT", "DELETE"):
            return [CanAdminRecruitment()]
        return [CanViewAnyHR()]

    def patch(self, request, pk):
        obj = get_object_or_404(JobOpening, pk=pk)
        ser = JobOpeningSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request, pk):
        obj = get_object_or_404(JobOpening, pk=pk)
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ApplicationListView(APIView):
    permission_classes = [CanViewAnyHR]

    def get(self, request):
        qs = Application.objects.select_related(
            "applicant", "preferred_department", "preferred_designation", "job_opening", "converted_employee"
        ).all().order_by("-submitted_at", "-id")
        total_records = qs.count()
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(reference_number__icontains=search)
                | Q(applicant__full_name__icontains=search)
                | Q(applicant__email__icontains=search)
                | Q(applicant__contact_number__icontains=search)
                | Q(preferred_department__name__icontains=search)
                | Q(preferred_designation__title__icontains=search)
                | Q(job_opening__title__icontains=search)
            )
        st = (request.query_params.get("status") or "").strip()
        if st:
            statuses = [s.strip() for s in st.split(",") if s.strip()]
            if len(statuses) == 1:
                qs = qs.filter(status=statuses[0])
            else:
                qs = qs.filter(status__in=statuses)
        dept = request.query_params.get("department")
        if dept:
            qs = qs.filter(preferred_department_id=dept)
        desig = request.query_params.get("designation")
        if desig:
            qs = qs.filter(preferred_designation_id=desig)
        job_opening = request.query_params.get("job_opening")
        if job_opening:
            qs = qs.filter(job_opening_id=job_opening)
        app_source = (request.query_params.get("application_source") or "").strip()
        if app_source:
            qs = qs.filter(application_source__iexact=app_source)
        exp_type = (request.query_params.get("experience_type") or "").strip()
        if exp_type:
            qs = qs.filter(experience_type__iexact=exp_type)
        qual = (request.query_params.get("highest_qualification") or "").strip()
        if qual:
            qs = qs.filter(highest_qualification__icontains=qual)
        submitted_from = request.query_params.get("submitted_from") or request.query_params.get("date_from")
        if submitted_from:
            qs = qs.filter(submitted_at__date__gte=submitted_from)
        submitted_to = request.query_params.get("submitted_to") or request.query_params.get("date_to")
        if submitted_to:
            qs = qs.filter(submitted_at__date__lte=submitted_to)

        if "page" in request.query_params or "page_size" in request.query_params:
            import math
            allowed_sizes = {10, 20, 30, 50, 100, 200, 500}
            try:
                page_size = int(request.query_params.get("page_size") or 30)
            except ValueError:
                page_size = 30
            if page_size not in allowed_sizes:
                page_size = 30
            try:
                page = max(1, int(request.query_params.get("page") or 1))
            except ValueError:
                page = 1
            filtered_count = qs.count()
            total_pages = max(1, math.ceil(filtered_count / page_size)) if filtered_count else 1
            eff_page = min(page, total_pages)
            offset = (eff_page - 1) * page_size
            items = qs[offset : offset + page_size]
            return Response({
                "total_records": total_records,
                "filtered_count": filtered_count,
                "page": eff_page,
                "page_size": page_size,
                "total_pages": total_pages,
                "results": ApplicationListSerializer(items, many=True).data,
            })

        return Response(ApplicationListSerializer(qs, many=True).data)


class ApplicationDetailView(APIView):
    permission_classes = [CanViewAnyHR]

    def get(self, request, pk):
        app = get_object_or_404(
            Application.objects.select_related(
                "applicant", "preferred_department", "preferred_designation", "job_opening", "converted_employee"
            ),
            pk=pk,
        )
        can_notes = request.user.has_hr_screening or request.user.has_hr_evaluation
        onboarding = OnboardingRecord.objects.filter(application=app).first()
        offer = EmploymentOffer.objects.filter(application=app).first()
        return Response({
            "id": app.id,
            "reference_number": app.reference_number,
            "status": app.status,
            "allowed_next_statuses": sorted(app.ALLOWED_TRANSITIONS.get(app.status, set())),
            "submitted_at": app.submitted_at,
            "updated_at": app.updated_at,
            "applicant": ApplicantSerializer(app.applicant).data,
            "preferred_department": app.preferred_department_id,
            "department_name": app.preferred_department.name,
            "preferred_designation": app.preferred_designation_id,
            "designation_title": app.preferred_designation.title,
            "job_opening": app.job_opening_id,
            "job_title": app.job_opening.title if app.job_opening else "",
            "academic_summary": app.academic_summary,
            "publications_count": app.publications_count,
            "restricted_hr_notes": app.restricted_hr_notes if can_notes else "",
            "can_view_hr_notes": can_notes,
            "qualifications": ApplicantQualificationSerializer(app.qualifications.all(), many=True).data,
            "experiences": ApplicantExperienceSerializer(app.experiences.all(), many=True).data,
            "documents": ApplicantDocumentSerializer(app.documents.all(), many=True).data,
            "interviews": InterviewSerializer(app.interviews.prefetch_related("evaluations").all(), many=True).data if can_notes else [],
            "status_history": ApplicationStatusHistorySerializer(app.status_history.all(), many=True).data,
            "offer": EmploymentOfferSerializer(offer).data if offer else None,
            "onboarding": OnboardingRecordSerializer(onboarding).data if onboarding else None,
            "converted_employee_id": app.converted_employee_id,
            "converted_employee_code": app.converted_employee.employee_id if app.converted_employee else None,
        })

    def patch(self, request, pk):
        if not request.user.has_hr_screening:
            return Response({"detail": "Screening permission required."}, status=status.HTTP_403_FORBIDDEN)
        app = get_object_or_404(Application, pk=pk)
        if "restricted_hr_notes" in request.data:
            app.restricted_hr_notes = str(request.data["restricted_hr_notes"])
            app.save(update_fields=["restricted_hr_notes", "updated_at"])
        return Response({"detail": "HR notes updated."})


class ApplicationStatusUpdateView(APIView):
    permission_classes = [CanScreenApplications]

    @transaction.atomic
    def post(self, request, pk):
        app = get_object_or_404(Application.objects.select_for_update(), pk=pk)
        next_status = (request.data.get("status") or "").strip()
        note = (request.data.get("note") or "").strip()
        if next_status == Application.Status.CONVERTED_TO_EMPLOYEE:
            return Response(
                {"detail": "Use the dedicated Convert to Employee action."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not app.can_transition_to(next_status):
            return Response(
                {"detail": f"Transition from '{app.status}' to '{next_status}' is not allowed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        prev = app.status
        app.status = next_status
        app.save(update_fields=["status", "updated_at"])
        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=prev,
            to_status=next_status,
            changed_by=request.user,
            note=note,
        )
        log_audit(
            request,
            "APPLICATION_STATUS_CHANGED",
            "Application",
            app.reference_number,
            "success",
            {"from": prev, "to": next_status},
        )
        return Response({"reference_number": app.reference_number, "status": app.status})


class InterviewListView(APIView):
    permission_classes = [CanEvaluateInterviews]

    def get(self, request):
        qs = Interview.objects.select_related("application", "application__applicant").prefetch_related("evaluations").all()
        return Response(InterviewSerializer(qs, many=True).data)


class ApplicationInterviewView(APIView):
    permission_classes = [CanEvaluateInterviews]

    @transaction.atomic
    def post(self, request, pk):
        app = get_object_or_404(Application.objects.select_for_update(), pk=pk)
        if app.status not in (
            Application.Status.SHORTLISTED,
            Application.Status.INTERVIEW_SCHEDULED,
            Application.Status.UNDER_REVIEW,
        ):
            return Response(
                {"detail": f"Cannot schedule interview while status is '{app.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser = InterviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        iv = ser.save(application=app, created_by=request.user)
        if app.status != Application.Status.INTERVIEW_SCHEDULED:
            prev = app.status
            app.status = Application.Status.INTERVIEW_SCHEDULED
            app.save(update_fields=["status", "updated_at"])
            ApplicationStatusHistory.objects.create(
                application=app,
                from_status=prev,
                to_status=Application.Status.INTERVIEW_SCHEDULED,
                changed_by=request.user,
                note=f"Interview scheduled ({iv.mode}).",
            )
        return Response(InterviewSerializer(iv).data, status=status.HTTP_201_CREATED)


class InterviewEvaluateView(APIView):
    permission_classes = [CanEvaluateInterviews]

    @transaction.atomic
    def post(self, request, pk):
        iv = get_object_or_404(Interview, pk=pk)
        ser = InterviewEvaluationSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ev = ser.save(interview=iv, evaluator=request.user)
        iv.status = Interview.Status.COMPLETED
        iv.save(update_fields=["status", "updated_at"])
        app = iv.application
        if app.status == Application.Status.INTERVIEW_SCHEDULED:
            app.status = Application.Status.INTERVIEW_COMPLETED
            app.save(update_fields=["status", "updated_at"])
            ApplicationStatusHistory.objects.create(
                application=app,
                from_status=Application.Status.INTERVIEW_SCHEDULED,
                to_status=Application.Status.INTERVIEW_COMPLETED,
                changed_by=request.user,
                note=f"Evaluation recorded: {ev.overall_recommendation}.",
            )
        return Response(InterviewEvaluationSerializer(ev).data, status=status.HTTP_201_CREATED)


class ApplicationOfferView(APIView):
    permission_classes = [CanScreenApplications]

    @transaction.atomic
    def post(self, request, pk):
        app = get_object_or_404(Application.objects.select_for_update(), pk=pk)
        offer = EmploymentOffer.objects.filter(application=app).first()
        action = (request.data.get("action") or "issue").strip()
        if not offer:
            data = {
                "offered_department": request.data.get("offered_department") or app.preferred_department_id,
                "offered_designation": request.data.get("offered_designation") or app.preferred_designation_id,
                "appointment_type": request.data.get("appointment_type") or "Regular",
                "employment_type": request.data.get("employment_type") or "Permanent",
                "proposed_joining_date": request.data.get("proposed_joining_date"),
                "offer_letter_ref": request.data.get("offer_letter_ref") or f"OFR-{app.reference_number}",
                "remarks": request.data.get("remarks") or "",
            }
            ser = EmploymentOfferSerializer(data=data)
            ser.is_valid(raise_exception=True)
            offer = ser.save(application=app, issued_by=request.user)

        if action == "issue":
            if not app.can_transition_to(Application.Status.OFFER_ISSUED) and app.status != Application.Status.OFFER_ISSUED:
                return Response({"detail": f"Cannot issue offer from status '{app.status}'."}, status=status.HTTP_400_BAD_REQUEST)
            offer.status = EmploymentOffer.OfferStatus.ISSUED
            offer.issued_at = timezone.now()
            offer.save(update_fields=["status", "issued_at", "updated_at"])
            if app.status != Application.Status.OFFER_ISSUED:
                prev = app.status
                app.status = Application.Status.OFFER_ISSUED
                app.save(update_fields=["status", "updated_at"])
                ApplicationStatusHistory.objects.create(
                    application=app, from_status=prev, to_status=Application.Status.OFFER_ISSUED,
                    changed_by=request.user, note=f"Offer {offer.offer_letter_ref} issued.",
                )
        elif action == "accept":
            if not app.can_transition_to(Application.Status.OFFER_ACCEPTED):
                return Response({"detail": f"Cannot accept offer from status '{app.status}'."}, status=status.HTTP_400_BAD_REQUEST)
            offer.status = EmploymentOffer.OfferStatus.ACCEPTED
            offer.accepted_at = timezone.now()
            offer.save(update_fields=["status", "accepted_at", "updated_at"])
            prev = app.status
            app.status = Application.Status.OFFER_ACCEPTED
            app.save(update_fields=["status", "updated_at"])
            ApplicationStatusHistory.objects.create(
                application=app, from_status=prev, to_status=Application.Status.OFFER_ACCEPTED,
                changed_by=request.user, note=f"Offer {offer.offer_letter_ref} accepted.",
            )
        return Response(EmploymentOfferSerializer(offer).data)


class ApplicationOnboardingView(APIView):
    permission_classes = [CanVerifyOnboarding]

    def get(self, request, pk):
        app = get_object_or_404(Application, pk=pk)
        rec, _ = OnboardingRecord.objects.get_or_create(application=app)
        data = OnboardingRecordSerializer(rec).data
        if request.query_params.get("reveal_sensitive") == "true" and request.user.can_view_sensitive_declarations:
            data["sensitive"] = {
                "aebas_id": rec.aebas_id,
                "hpr_id": rec.hpr_id,
                "abha_id": rec.abha_id,
                "pan": rec.pan,
                "aadhaar": rec.aadhaar,
            }
        return Response(data)

    @transaction.atomic
    def put(self, request, pk):
        app = get_object_or_404(Application.objects.select_for_update(), pk=pk)
        rec, _ = OnboardingRecord.objects.get_or_create(application=app)
        payload = request.data or {}

        for s_key in ("aebas_id", "hpr_id", "abha_id", "pan", "aadhaar"):
            if s_key in payload:
                setattr(rec, s_key, payload[s_key])

        if "docs_verified" in payload:
            rec.docs_verified = bool(payload["docs_verified"])
            if rec.docs_verified:
                rec.verified_by = request.user
                rec.verified_at = timezone.now()
        if "joining_confirmed" in payload:
            rec.joining_confirmed = bool(payload["joining_confirmed"])
        if "joining_date" in payload and payload["joining_date"]:
            rec.joining_date = date.fromisoformat(str(payload["joining_date"]))
        if "remarks" in payload:
            rec.remarks = str(payload["remarks"])
        rec.save()

        if rec.joining_confirmed and rec.docs_verified and app.status != Application.Status.JOINING_CONFIRMED:
            if app.can_transition_to(Application.Status.JOINING_CONFIRMED) or app.status == Application.Status.OFFER_ACCEPTED:
                prev = app.status
                app.status = Application.Status.JOINING_CONFIRMED
                app.save(update_fields=["status", "updated_at"])
                ApplicationStatusHistory.objects.create(
                    application=app, from_status=prev, to_status=Application.Status.JOINING_CONFIRMED,
                    changed_by=request.user, note="Onboarding documents verified and joining confirmed.",
                )
        elif rec.docs_verified and app.status == Application.Status.OFFER_ACCEPTED:
            prev = app.status
            app.status = Application.Status.DOCUMENT_VERIFICATION
            app.save(update_fields=["status", "updated_at"])
            ApplicationStatusHistory.objects.create(
                application=app, from_status=prev, to_status=Application.Status.DOCUMENT_VERIFICATION,
                changed_by=request.user, note="Onboarding documents verified.",
            )

        log_audit(request, "ONBOARDING_UPDATED", "Application", app.reference_number, "success", {"docs_verified": rec.docs_verified, "joining_confirmed": rec.joining_confirmed})
        return Response(OnboardingRecordSerializer(rec).data)


class ApplicantDocumentDownloadView(APIView):
    permission_classes = [CanViewAnyHR]

    def get(self, request, pk):
        doc = get_object_or_404(ApplicantDocument, pk=pk)
        if not doc.file:
            raise Http404("Document not found.")
        resp = FileResponse(doc.file.open("rb"), content_type=doc.content_type or "application/octet-stream")
        resp["Content-Disposition"] = f'inline; filename="{doc.original_filename or "document"}"'
        resp["Cache-Control"] = "no-store"
        return resp


class ApplicantDocumentVerifyView(APIView):
    permission_classes = [CanVerifyOnboarding]

    def post(self, request, pk):
        doc = get_object_or_404(ApplicantDocument, pk=pk)
        val = request.data.get("verified")
        if val not in (True, False, None):
            return Response({"detail": "verified must be true, false, or null."}, status=status.HTTP_400_BAD_REQUEST)
        doc.verified = val
        doc.verified_by = request.user
        doc.verified_at = timezone.now()
        doc.save(update_fields=["verified", "verified_by", "verified_at"])
        return Response(ApplicantDocumentSerializer(doc).data)


class ApplicationConversionPreviewView(APIView):
    permission_classes = [CanConvertApplicants]

    def get(self, request, pk):
        app = get_object_or_404(
            Application.objects.select_related(
                "applicant", "preferred_department", "preferred_designation", "converted_employee"
            ),
            pk=pk,
        )
        cfg = RecruitmentSettings.get_solo()
        offer = EmploymentOffer.objects.filter(application=app).first()
        rec = OnboardingRecord.objects.filter(application=app).first()
        dept = offer.offered_department if offer else app.preferred_department
        desig = offer.offered_designation if offer else app.preferred_designation
        joining_date = (rec.joining_date if rec and rec.joining_date else None) or (
            offer.proposed_joining_date if offer and offer.proposed_joining_date else date.today()
        )

        missing = []
        if app.status != Application.Status.JOINING_CONFIRMED:
            missing.append(f"Application status must be 'Joining Confirmed' (currently '{app.status}').")
        if not rec or not rec.docs_verified:
            missing.append("Onboarding documents must be marked verified.")
        if not rec or not rec.joining_confirmed:
            missing.append("Joining must be confirmed in Onboarding.")
        if app.converted_employee_id:
            missing.append(f"Already converted to Employee {app.converted_employee.employee_id}.")

        duplicates = Employee.objects.filter(
            Q(email__iexact=app.applicant.email)
            | (Q(full_name__iexact=app.applicant.full_name) & Q(date_of_birth=app.applicant.date_of_birth))
        ).values("id", "employee_id", "full_name", "email")

        return Response({
            "reference_number": app.reference_number,
            "status": app.status,
            "can_convert": len(missing) == 0,
            "missing_requirements": missing,
            "candidate": ApplicantSerializer(app.applicant).data,
            "final_department": {"id": dept.id, "name": dept.name},
            "final_designation": {"id": desig.id, "title": desig.title},
            "appointment_type": offer.appointment_type if offer else "Regular",
            "employment_type": offer.employment_type if offer else "Permanent",
            "joining_date": joining_date.isoformat(),
            "proposed_employee_id": _next_employee_id(cfg, joining_date),
            "duplicate_matches": list(duplicates),
            "qualifications_count": app.qualifications.count(),
            "experiences_count": app.experiences.count(),
            "documents_count": app.documents.count(),
        })


class ApplicationConvertView(APIView):
    permission_classes = [CanConvertApplicants]

    @transaction.atomic
    def post(self, request, pk):
        app = get_object_or_404(
            Application.objects.select_for_update().select_related(
                "applicant", "preferred_department", "preferred_designation"
            ),
            pk=pk,
        )
        if app.converted_employee_id or app.status == Application.Status.CONVERTED_TO_EMPLOYEE:
            return Response(
                {"detail": "This application has already been converted to an employee."},
                status=status.HTTP_409_CONFLICT,
            )
        if app.status != Application.Status.JOINING_CONFIRMED:
            return Response(
                {"detail": "Application must be in 'Joining Confirmed' status before conversion."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        rec = OnboardingRecord.objects.filter(application=app).first()
        if not rec or not rec.docs_verified or not rec.joining_confirmed:
            return Response(
                {"detail": "Onboarding verification and joining confirmation are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cfg = RecruitmentSettings.get_solo()
        offer = EmploymentOffer.objects.filter(application=app).first()
        dept_id = request.data.get("department") or (offer.offered_department_id if offer else app.preferred_department_id)
        desig_id = request.data.get("designation") or (offer.offered_designation_id if offer else app.preferred_designation_id)
        dept = get_object_or_404(Department, pk=dept_id)
        desig = get_object_or_404(Designation, pk=desig_id)

        joining_raw = request.data.get("joining_date")
        joining_date = (
            date.fromisoformat(str(joining_raw))
            if joining_raw
            else (rec.joining_date or (offer.proposed_joining_date if offer else None) or date.today())
        )
        emp_id = (request.data.get("employee_id") or "").strip() or _next_employee_id(cfg, joining_date)
        if Employee.objects.filter(employee_id=emp_id).exists():
            return Response({"employee_id": "Employee ID already exists."}, status=status.HTTP_409_CONFLICT)

        applicant = app.applicant
        if Employee.objects.filter(email__iexact=applicant.email).exists():
            return Response({"detail": f"An employee with email {applicant.email} already exists."}, status=status.HTTP_409_CONFLICT)

        first_qual = app.qualifications.first()
        qual_summary = (
            f"{first_qual.degree_type.upper()} {first_qual.subject}".strip()
            if first_qual
            else (app.academic_summary[:180] or "Qualified")
        )
        emp_category = request.data.get("employee_category") or (
            Employee.Category.TEACHING
            if any(k in desig.title.lower() for k in ("prof", "tutor", "resident", "demonstrator"))
            else Employee.Category.ADMINISTRATIVE
        )

        emp = Employee.objects.create(
            employee_id=emp_id,
            salutation=applicant.salutation,
            first_name=applicant.first_name,
            last_name=applicant.last_name,
            full_name=applicant.full_name,
            guardian_name=applicant.guardian_name,
            guardian_relationship=applicant.guardian_relationship,
            mother_tongue=applicant.mother_tongue,
            languages_known=applicant.languages_known or [],
            date_of_birth=applicant.date_of_birth or date(1990, 1, 1),
            gender=applicant.gender,
            contact_number=applicant.contact_number,
            email=applicant.email or None,
            address=applicant.present_address,
            department=dept,
            designation=desig,
            employee_category=emp_category,
            date_of_joining=joining_date,
            employment_type=offer.employment_type if offer else Employee.EmploymentType.PERMANENT,
            employment_status=Employee.EmploymentStatus.ACTIVE,
            qualification=app.highest_qualification or qual_summary,
            specialization=app.specialisation,
            medical_council_name=app.medical_council_name,
            medical_council_reg_no=app.medical_council_reg_no,
            created_by=request.user,
            updated_by=request.user,
        )

        appointment_type = request.data.get("appointment_type") or (offer.appointment_type if offer else "Regular")
        profile = EmployeeDeclarationProfile.objects.create(
            employee=emp,
            present_address=applicant.present_address,
            permanent_address=applicant.permanent_address or applicant.present_address,
            appointment_type=appointment_type,
            aebas_id_encrypted=rec.aebas_id_encrypted,
            hpr_id_encrypted=rec.hpr_id_encrypted,
            abha_id_encrypted=rec.abha_id_encrypted,
            pan_encrypted=rec.pan_encrypted,
            aadhaar_encrypted=rec.aadhaar_encrypted,
            updated_by=request.user,
        )

        # Transfer applicant photo if uploaded
        photo_doc = app.documents.filter(doc_type=ApplicantDocument.DocType.PHOTO).first()
        if photo_doc and photo_doc.file:
            from django.core.files.base import ContentFile
            with photo_doc.file.open("rb") as pf:
                profile.photo.save(photo_doc.original_filename or f"{emp.employee_id}.png", ContentFile(pf.read()), save=True)

        for q in app.qualifications.all():
            EmployeeQualification.objects.create(
                employee=emp,
                degree_type=q.degree_type,
                subject=q.subject,
                year=q.year,
                college=q.college,
                university=q.university,
                reg_no=q.reg_no,
                reg_date=q.reg_date,
                council=q.council,
            )

        for ex in app.experiences.all():
            EmployeeExperiencePeriod.objects.create(
                employee=emp,
                role_key=ex.role_key,
                department=ex.department,
                institution=ex.institution,
                from_date=ex.from_date,
                to_date=ex.to_date,
                is_ongoing=ex.is_ongoing,
            )

        for doc in app.documents.all():
            EmployeeEvidenceReference.objects.create(
                employee=emp,
                doc_key=doc.doc_type,
                title=doc.title,
                reference_code=app.reference_number,
                verified=doc.verified,
                notes=f"Transferred from application {app.reference_number}",
            )

        app.converted_employee = emp
        app.converted_at = timezone.now()
        app.converted_by = request.user
        app.status = Application.Status.CONVERTED_TO_EMPLOYEE
        app.save(update_fields=["converted_employee", "converted_at", "converted_by", "status", "updated_at"])

        ApplicationStatusHistory.objects.create(
            application=app,
            from_status=Application.Status.JOINING_CONFIRMED,
            to_status=Application.Status.CONVERTED_TO_EMPLOYEE,
            changed_by=request.user,
            note=f"Converted to Employee {emp.employee_id}.",
        )
        log_audit(
            request,
            "APPLICANT_CONVERTED_TO_EMPLOYEE",
            "Employee",
            emp.employee_id,
            "success",
            {"application_reference": app.reference_number, "employee_pk": emp.id},
        )

        return Response(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "full_name": emp.full_name,
                "reference_number": app.reference_number,
                "status": app.status,
            },
            status=status.HTTP_201_CREATED,
        )


class RecruitmentReportView(APIView):
    permission_classes = [CanViewAnyHR]

    def get(self, request):
        by_dept = list(
            Application.objects.values("preferred_department__name")
            .annotate(total=Count("id"))
            .order_by("-total")
        )
        by_desig = list(
            Application.objects.values("preferred_designation__title")
            .annotate(total=Count("id"))
            .order_by("-total")
        )
        by_status = list(
            Application.objects.values("status").annotate(total=Count("id")).order_by("-total")
        )
        return Response({
            "total_applications": Application.objects.count(),
            "total_openings": JobOpening.objects.count(),
            "converted_count": Application.objects.filter(status=Application.Status.CONVERTED_TO_EMPLOYEE).count(),
            "by_department": by_dept,
            "by_designation": by_desig,
            "by_status": by_status,
        })


HR_REPORT_COLUMNS = [
    ("reference_number", "Reference No."),
    ("applicant_name", "Applicant Name"),
    ("job_opening_title", "Job Opening"),
    ("department_name", "Department"),
    ("designation_title", "Designation"),
    ("status", "Status"),
    ("contact_number", "Contact Number"),
    ("email", "Email"),
    ("publications_count", "Publications"),
    ("submitted_at", "Submitted At"),
    ("converted_employee_id", "Converted Employee ID"),
]
HR_REPORT_TEXT_KEYS = {"reference_number", "contact_number", "converted_employee_id"}


def _filter_hr_applications(params):
    qs = Application.objects.select_related(
        "applicant",
        "job_opening",
        "preferred_department",
        "preferred_designation",
        "converted_employee",
    ).all()
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(reference_number__icontains=search)
            | Q(applicant__full_name__icontains=search)
            | Q(applicant__email__icontains=search)
            | Q(applicant__contact_number__icontains=search)
            | Q(preferred_department__name__icontains=search)
            | Q(preferred_designation__title__icontains=search)
            | Q(job_opening__title__icontains=search)
        )
    if params.get("department"):
        qs = qs.filter(preferred_department_id=params["department"])
    if params.get("designation"):
        qs = qs.filter(preferred_designation_id=params["designation"])
    if params.get("status"):
        qs = qs.filter(status=params["status"])
    if params.get("job_opening"):
        qs = qs.filter(job_opening_id=params["job_opening"])
    if params.get("application_source"):
        qs = qs.filter(application_source__iexact=params["application_source"])
    if params.get("experience_type"):
        qs = qs.filter(experience_type__iexact=params["experience_type"])
    if params.get("highest_qualification"):
        qs = qs.filter(highest_qualification__icontains=params["highest_qualification"])
    d_from = params.get("date_from") or params.get("submitted_from")
    if d_from:
        qs = qs.filter(submitted_at__date__gte=d_from)
    d_to = params.get("date_to") or params.get("submitted_to")
    if d_to:
        qs = qs.filter(submitted_at__date__lte=d_to)

    qs = qs.order_by("-submitted_at", "-id")
    scope = params.get("scope", "filtered")
    if scope == "selected":
        ids = params.get("selected_ids") or []
        if isinstance(ids, str):
            ids = [x.strip() for x in ids.split(",") if x.strip()]
        if ids:
            qs = qs.filter(id__in=[int(x) for x in ids])
    elif scope == "current_page":
        try:
            page = max(1, int(params.get("page") or 1))
            ps = int(params.get("page_size") or 30)
        except (TypeError, ValueError):
            page, ps = 1, 30
        offset = (page - 1) * ps
        return qs[offset : offset + ps]
    return qs


def _extract_hr_value(app: Application, key: str):
    if key == "reference_number":
        return app.reference_number
    if key == "applicant_name":
        return app.applicant.full_name if app.applicant else ""
    if key == "job_opening_title":
        return app.job_opening.title if app.job_opening else "General Application"
    if key == "department_name":
        return app.preferred_department.name if app.preferred_department else ""
    if key == "designation_title":
        return app.preferred_designation.title if app.preferred_designation else ""
    if key == "status":
        return app.status
    if key == "contact_number":
        return app.applicant.contact_number if app.applicant else ""
    if key == "email":
        return app.applicant.email if app.applicant else ""
    if key == "publications_count":
        return app.publications_count if app.publications_count is not None else ""
    if key == "submitted_at":
        return app.submitted_at.strftime("%Y-%m-%d") if app.submitted_at else ""
    if key == "converted_employee_id":
        return app.converted_employee.employee_id if app.converted_employee else ""
    return ""


class RecruitmentReportExportView(APIView):
    permission_classes = [CanViewAnyHR]

    def post(self, request):
        from django.http import HttpResponse
        from core.models import InstitutionSettings, ReportSettings
        from reports.exporters import build_csv_bytes, build_docx_bytes, build_pdf_bytes, build_xlsx_bytes
        from reports.models import ExportHistory

        params = request.data or {}
        fmt = (params.get("format") or "xlsx").lower()
        if fmt not in ("xlsx", "pdf", "csv", "docx"):
            return Response({"detail": "Unsupported export format. Use xlsx, pdf, csv, or docx."}, status=status.HTTP_400_BAD_REQUEST)

        requested_cols = params.get("columns")
        if isinstance(requested_cols, str):
            requested_cols = [c.strip() for c in requested_cols.split(",") if c.strip()]
        col_map = dict(HR_REPORT_COLUMNS)
        if requested_cols:
            selected_cols = [(k, col_map[k]) for k in requested_cols if k in col_map]
        else:
            selected_cols = HR_REPORT_COLUMNS
        if not selected_cols:
            selected_cols = HR_REPORT_COLUMNS

        headers = [label for _, label in selected_cols]
        keys = [k for k, _ in selected_cols]
        text_col_indices = {idx for idx, k in enumerate(keys) if k in HR_REPORT_TEXT_KEYS}

        records = list(_filter_hr_applications(params))
        rows = [[_extract_hr_value(rec, k) for k in keys] for rec in records]

        inst = InstitutionSettings.get_solo()
        rep = ReportSettings.get_solo()
        report_title = params.get("report_title") or "HR Recruitment Applications Report"
        orientation = params.get("orientation") or "landscape"
        scope = params.get("scope", "filtered")
        timestamp = timezone.now().strftime("%Y%m%d_%H%M%S")
        filename = f"hr_applications_report_{timestamp}.{fmt}"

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
                sheet_title="HR Report",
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
                include_signatures=False,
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
            module="recruitment",
            export_format=fmt,
            scope=scope,
            record_count=len(rows),
            file_name=filename,
        )
        log_audit(
            request,
            action="DATA_EXPORTED",
            resource_type="recruitment",
            details={"format": fmt, "scope": scope, "record_count": len(rows), "file_name": filename},
        )
        response = HttpResponse(payload, content_type=content_type)
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["Cache-Control"] = "no-store, private"
        return response
