import hashlib
from typing import Any

from django.core.cache import cache
from django.utils import timezone

from .models import (
    FieldPermission,
    RolePermission,
    SecurityRole,
    User,
    UserDepartmentScope,
    UserPermissionOverride,
)

ALL_ACTIONS = ["view", "add", "edit", "delete", "import", "export", "print", "approve", "verify", "manage"]

# 40 modules matching Phase 1.8.6 Section 8
MODULES_CATALOG: list[dict[str, Any]] = [
    {"key": "dashboard", "label": "Dashboard", "group": "Core", "actions": ["view"]},
    {"key": "employee_management", "label": "Employee Management", "group": "Employee Management", "actions": ["view", "add", "edit", "delete", "import", "export", "print", "manage"]},
    {"key": "employee_registration", "label": "Employee Registration", "group": "Employee Management", "actions": ["view", "add", "edit", "approve"]},
    {"key": "employee_drafts", "label": "Employee Drafts", "group": "Employee Management", "actions": ["view", "add", "edit", "delete"]},
    {"key": "employee_edit", "label": "Employee Edit", "group": "Employee Management", "actions": ["view", "edit"]},
    {"key": "employee_experience", "label": "Employee Experience", "group": "Employee Management", "actions": ["view", "add", "edit", "delete", "verify"]},
    {"key": "employee_promotions", "label": "Employee Promotions", "group": "Employee Management", "actions": ["view", "add", "edit", "delete", "approve"]},
    {"key": "employee_attendance", "label": "Employee Attendance", "group": "Employee Management", "actions": ["view", "add", "edit", "verify", "manage"]},
    {"key": "employee_documents", "label": "Employee Documents", "group": "Employee Management", "actions": ["view", "add", "edit", "delete", "verify"]},
    {"key": "employee_declarations", "label": "Employee Declarations", "group": "Employee Management", "actions": ["view", "edit", "export", "print", "approve"]},
    {"key": "student_management", "label": "Student Management", "group": "Student Management", "actions": ["view", "add", "edit", "delete", "import", "export", "print"]},
    {"key": "student_joining", "label": "Student Joining", "group": "Student Management", "actions": ["view", "add", "edit", "verify"]},
    {"key": "student_certificates", "label": "Student Certificates", "group": "Student Management", "actions": ["view", "print", "approve"]},
    {"key": "hr_dashboard", "label": "HR Dashboard", "group": "HR Management", "actions": ["view"]},
    {"key": "job_openings", "label": "Job Openings", "group": "HR Management", "actions": ["view", "add", "edit", "delete", "manage"]},
    {"key": "recruitment_applications", "label": "Recruitment Applications", "group": "HR Management", "actions": ["view", "edit", "delete", "export"]},
    {"key": "shortlisting", "label": "Shortlisting", "group": "HR Management", "actions": ["view", "approve"]},
    {"key": "interviews", "label": "Interviews", "group": "HR Management", "actions": ["view", "add", "edit", "manage"]},
    {"key": "interview_evaluation", "label": "Interview Evaluation", "group": "HR Management", "actions": ["view", "add", "edit", "approve"]},
    {"key": "employment_offers", "label": "Employment Offers", "group": "HR Management", "actions": ["view", "add", "edit", "approve", "print"]},
    {"key": "onboarding", "label": "Onboarding", "group": "HR Management", "actions": ["view", "edit", "verify"]},
    {"key": "applicant_conversion", "label": "Applicant Conversion", "group": "HR Management", "actions": ["view", "approve", "manage"]},
    {"key": "employee_reports", "label": "Employee Reports", "group": "Reports", "actions": ["view", "export", "print"]},
    {"key": "student_reports", "label": "Student Reports", "group": "Reports", "actions": ["view", "export", "print"]},
    {"key": "unit_wise_faculty_report", "label": "Unit-wise Faculty Report", "group": "Reports", "actions": ["view", "export", "print"]},
    {"key": "nmc_faculty_report", "label": "NMC Faculty Report", "group": "Reports", "actions": ["view", "export", "print", "verify"]},
    {"key": "annexure_a", "label": "Annexure A", "group": "Reports", "actions": ["view", "export", "print", "verify"]},
    {"key": "hr_reports", "label": "HR Reports", "group": "Reports", "actions": ["view", "export", "print"]},
    {"key": "auto_trigger", "label": "Auto Trigger", "group": "System", "actions": ["view"]},
    {"key": "master_management", "label": "Master Management", "group": "Developer & Masters", "actions": ["view", "add", "edit", "delete", "import", "approve", "manage"]},
    {"key": "institution_settings", "label": "Institution Settings", "group": "Settings", "actions": ["view", "edit", "manage"]},
    {"key": "academic_calendar", "label": "Academic Calendar", "group": "Settings", "actions": ["view", "add", "edit", "manage"]},
    {"key": "report_settings", "label": "Report Settings", "group": "Settings", "actions": ["view", "edit", "manage"]},
    {"key": "user_management", "label": "User Management", "group": "Security", "actions": ["view", "add", "edit", "delete", "manage"]},
    {"key": "role_management", "label": "Role Management", "group": "Security", "actions": ["view", "add", "edit", "delete", "manage"]},
    {"key": "permission_management", "label": "Permission Management", "group": "Security", "actions": ["view", "edit", "manage"]},
    {"key": "audit_logs", "label": "Audit Logs", "group": "Security", "actions": ["view", "export"]},
    {"key": "backup_management", "label": "Backup Management", "group": "Security", "actions": ["view", "add", "export"]},
    {"key": "restore_management", "label": "Restore Management", "group": "Security", "actions": ["view", "manage"]},
    {"key": "developer_console", "label": "Developer Console", "group": "Security", "actions": ["view", "manage"]},
]

BUILTIN_ROLES: list[dict[str, Any]] = [
    {"code": "developer", "name": "Developer", "base_legacy_role": "admin", "description": "Full platform security, master data, and system administration."},
    {"code": "administrator", "name": "Administrator", "base_legacy_role": "admin", "description": "Full institutional administration across employees, students, HR, and reports."},
    {"code": "hr_manager", "name": "HR Manager", "base_legacy_role": "operator", "description": "End-to-end recruitment, screening, interviews, offers, onboarding, and conversion."},
    {"code": "hr_executive", "name": "HR Executive", "base_legacy_role": "operator", "description": "Candidate screening, interview scheduling, and onboarding verification."},
    {"code": "data_entry_operator", "name": "Data Entry Operator", "base_legacy_role": "operator", "description": "Employee and student data entry, editing, listings, and permitted exports."},
    {"code": "department_head", "label": "Department Head", "name": "Department Head", "base_legacy_role": "viewer", "description": "Department-scoped view, attendance verification, and faculty report review."},
    {"code": "attendance_operator", "name": "Attendance Operator", "base_legacy_role": "operator", "description": "Employee attendance recording and monthly eligibility summaries."},
    {"code": "report_manager", "name": "Report Manager", "base_legacy_role": "viewer", "description": "All employee, student, HR, and NMC faculty report viewing and exports."},
    {"code": "auditor", "name": "Auditor", "base_legacy_role": "viewer", "description": "Read-only inspection of audit logs, permission history, and reports."},
    {"code": "viewer", "name": "Viewer", "base_legacy_role": "viewer", "description": "Read-only access to dashboards and permitted listings."},
]

SENSITIVE_FIELD_CATALOG: list[dict[str, str]] = [
    {"entity_type": "employee", "field_key": "employee_id", "label": "Employee ID"},
    {"entity_type": "employee", "field_key": "full_name", "label": "Employee Name"},
    {"entity_type": "employee", "field_key": "father_name", "label": "Father's Name"},
    {"entity_type": "employee", "field_key": "mother_name", "label": "Mother's Name"},
    {"entity_type": "employee", "field_key": "guardian_name", "label": "Guardian Name"},
    {"entity_type": "employee", "field_key": "date_of_birth", "label": "DOB"},
    {"entity_type": "employee", "field_key": "age", "label": "Age"},
    {"entity_type": "employee", "field_key": "gender", "label": "Gender"},
    {"entity_type": "employee", "field_key": "contact_number", "label": "Mobile Number"},
    {"entity_type": "employee", "field_key": "email", "label": "Email"},
    {"entity_type": "employee", "field_key": "present_address", "label": "Present Address"},
    {"entity_type": "employee", "field_key": "permanent_address", "label": "Permanent Address"},
    {"entity_type": "employee", "field_key": "department", "label": "Department"},
    {"entity_type": "employee", "field_key": "designation", "label": "Designation"},
    {"entity_type": "employee", "field_key": "date_of_joining", "label": "Joining Date"},
    {"entity_type": "employee", "field_key": "qualification", "label": "Qualification"},
    {"entity_type": "employee", "field_key": "previous_experience", "label": "Previous Experience"},
    {"entity_type": "employee", "field_key": "teaching_experience", "label": "Teaching Experience"},
    {"entity_type": "employee", "field_key": "promotion_history", "label": "Promotion History"},
    {"entity_type": "employee", "field_key": "aadhaar", "label": "Aadhaar"},
    {"entity_type": "employee", "field_key": "pan", "label": "PAN"},
    {"entity_type": "employee", "field_key": "aebas_id", "label": "AEBAS ID"},
    {"entity_type": "employee", "field_key": "hpr_id", "label": "HPR ID"},
    {"entity_type": "employee", "field_key": "abha_id", "label": "ABHA ID"},
    {"entity_type": "employee", "field_key": "medical_council_reg", "label": "Medical Council Registration"},
    {"entity_type": "employee", "field_key": "salary", "label": "Salary"},
    {"entity_type": "employee", "field_key": "form16", "label": "Form 16"},
    {"entity_type": "employee", "field_key": "photograph", "label": "Employee Photograph"},
    {"entity_type": "employee", "field_key": "documents", "label": "Employee Documents"},
]

APPROVAL_CATALOG: list[dict[str, str]] = [
    {"key": "employee_registration_approval", "label": "Employee Registration Approval", "module_key": "employee_registration", "action_key": "approve"},
    {"key": "employee_document_verification", "label": "Employee Document Verification", "module_key": "employee_documents", "action_key": "verify"},
    {"key": "experience_verification", "label": "Experience Verification", "module_key": "employee_experience", "action_key": "verify"},
    {"key": "pg_residency_eligibility_verification", "label": "PG Residency Eligibility Verification", "module_key": "student_joining", "action_key": "verify"},
    {"key": "nmc_teq_verification", "label": "NMC TEQ Verification", "module_key": "annexure_a", "action_key": "verify"},
    {"key": "attendance_verification", "label": "Attendance Verification", "module_key": "employee_attendance", "action_key": "verify"},
    {"key": "promotion_approval", "label": "Promotion Approval", "module_key": "employee_promotions", "action_key": "approve"},
    {"key": "declaration_approval", "label": "Declaration Approval", "module_key": "employee_declarations", "action_key": "approve"},
    {"key": "recruitment_screening", "label": "Recruitment Screening", "module_key": "recruitment_applications", "action_key": "edit"},
    {"key": "candidate_shortlisting", "label": "Candidate Shortlisting", "module_key": "shortlisting", "action_key": "approve"},
    {"key": "interview_evaluation", "label": "Interview Evaluation", "module_key": "interview_evaluation", "action_key": "approve"},
    {"key": "employment_offer_approval", "label": "Employment Offer Approval", "module_key": "employment_offers", "action_key": "approve"},
    {"key": "onboarding_verification", "label": "Onboarding Verification", "module_key": "onboarding", "action_key": "verify"},
    {"key": "applicant_conversion", "label": "Applicant Conversion", "module_key": "applicant_conversion", "action_key": "approve"},
    {"key": "institution_master_approval", "label": "Institution Master Approval", "module_key": "master_management", "action_key": "approve"},
    {"key": "location_master_management", "label": "Location Master Management", "module_key": "master_management", "action_key": "manage"},
    {"key": "report_template_approval", "label": "Report Template Approval", "module_key": "report_settings", "action_key": "manage"},
]


def _default_allow_for_role(role_code: str, module_key: str, action_key: str) -> bool:
    if role_code == "developer":
        return True
    if role_code == "administrator":
        return module_key not in ("developer_console", "role_management", "permission_management")
    if role_code == "hr_manager":
        return module_key in (
            "dashboard", "hr_dashboard", "job_openings", "recruitment_applications",
            "shortlisting", "interviews", "interview_evaluation", "employment_offers",
            "onboarding", "applicant_conversion", "hr_reports", "employee_management",
        ) and action_key != "delete"
    if role_code == "hr_executive":
        return module_key in (
            "dashboard", "hr_dashboard", "job_openings", "recruitment_applications",
            "shortlisting", "interviews", "onboarding", "hr_reports",
        ) and action_key in ("view", "add", "edit", "verify")
    if role_code == "data_entry_operator":
        return module_key in (
            "dashboard", "employee_management", "employee_registration", "employee_drafts",
            "employee_edit", "employee_experience", "employee_promotions", "employee_documents",
            "student_management", "student_joining", "employee_reports", "student_reports",
        ) and action_key in ("view", "add", "edit", "import", "export", "print")
    if role_code == "department_head":
        return module_key in (
            "dashboard", "employee_management", "employee_attendance", "employee_reports",
            "unit_wise_faculty_report", "nmc_faculty_report", "annexure_a",
        ) and action_key in ("view", "verify", "export", "print")
    if role_code == "attendance_operator":
        return module_key in ("dashboard", "employee_attendance", "employee_management") and action_key in ("view", "add", "edit")
    if role_code == "report_manager":
        return module_key in (
            "dashboard", "employee_reports", "student_reports", "unit_wise_faculty_report",
            "nmc_faculty_report", "annexure_a", "hr_reports",
        ) and action_key in ("view", "export", "print")
    if role_code == "auditor":
        return module_key in ("dashboard", "audit_logs", "employee_reports", "student_reports", "hr_reports") and action_key in ("view", "export")
    # viewer
    return module_key in ("dashboard", "employee_management", "student_management") and action_key == "view"


def ensure_builtin_roles_seeded() -> dict[str, SecurityRole]:
    roles: dict[str, SecurityRole] = {}
    for spec in BUILTIN_ROLES:
        role_obj, _ = SecurityRole.objects.get_or_create(
            code=spec["code"],
            defaults={
                "name": spec["name"],
                "description": spec["description"],
                "base_legacy_role": spec["base_legacy_role"],
                "is_system": True,
                "is_active": True,
            },
        )
        roles[spec["code"]] = role_obj
        if not role_obj.permissions.exists():
            bulk = []
            for mod in MODULES_CATALOG:
                for act in mod["actions"]:
                    bulk.append(
                        RolePermission(
                            role=role_obj,
                            module_key=mod["key"],
                            action_key=act,
                            allowed=_default_allow_for_role(spec["code"], mod["key"], act),
                        )
                    )
            RolePermission.objects.bulk_create(bulk, ignore_conflicts=True)
    return roles


def hash_session_key(session_key: str) -> str:
    return hashlib.sha256((session_key or "").encode("utf-8")).hexdigest()


def invalidate_user_permission_cache(user_id: int) -> None:
    cache.delete(f"vmch_eff_perms_{user_id}")


def is_user_expired(user: User) -> bool:
    return bool(user.account_expires_at and user.account_expires_at <= timezone.now())


def resolve_user_effective_permissions(user: User) -> dict[str, Any]:
    if not user or not user.is_authenticated:
        return {"effective": {}, "reasons": {}, "expired": False, "inactive": True}

    cache_key = f"vmch_eff_perms_{user.id}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    expired = is_user_expired(user)
    inactive = not user.is_active
    effective: dict[str, dict[str, bool]] = {}
    reasons: dict[str, dict[str, str]] = {}

    if inactive or expired:
        reason = "Blocked: account is inactive." if inactive else "Blocked by account expiry."
        for mod in MODULES_CATALOG:
            effective[mod["key"]] = {act: False for act in mod["actions"]}
            reasons[mod["key"]] = {act: reason for act in mod["actions"]}
        res = {"effective": effective, "reasons": reasons, "expired": expired, "inactive": inactive}
        cache.set(cache_key, res, 60)
        return res

    role_obj = user.security_role
    if role_obj is None:
        fallback_code = (
            "developer"
            if user.can_manage_security or user.can_manage_developer_masters
            else "administrator"
            if user.role == User.Role.ADMINISTRATOR
            else "data_entry_operator"
            if user.role == User.Role.DATA_ENTRY_OPERATOR
            else "viewer"
        )
        role_obj = SecurityRole.objects.filter(code=fallback_code).first()

    role_map: dict[tuple[str, str], bool] = {}
    if role_obj and role_obj.is_active:
        for rp in RolePermission.objects.filter(role=role_obj):
            role_map[(rp.module_key, rp.action_key)] = rp.allowed

    override_map: dict[tuple[str, str], UserPermissionOverride] = {
        (ov.module_key, ov.action_key): ov
        for ov in UserPermissionOverride.objects.filter(user=user)
    }

    role_name = role_obj.name if role_obj else user.get_role_display()
    for mod in MODULES_CATALOG:
        mkey = mod["key"]
        effective[mkey] = {}
        reasons[mkey] = {}
        for act in mod["actions"]:
            allowed = role_map.get((mkey, act), False)
            reason = f"{'Allowed' if allowed else 'Denied'} by {role_name} role."
            ov = override_map.get((mkey, act))
            if ov:
                if ov.effect == UserPermissionOverride.Effect.DENY:
                    allowed = False
                    reason = ov.reason or "Denied by individual override."
                elif ov.effect == UserPermissionOverride.Effect.ALLOW:
                    # Security-critical modules still require security admin authority
                    if mkey in ("developer_console", "role_management", "permission_management", "restore_management") and not user.can_manage_security:
                        allowed = False
                        reason = "Blocked: requires security administrator authority."
                    else:
                        allowed = True
                        reason = ov.reason or "Allowed by individual override."
            effective[mkey][act] = allowed
            reasons[mkey][act] = reason

    res = {"effective": effective, "reasons": reasons, "expired": False, "inactive": False}
    cache.set(cache_key, res, 60)
    return res


def check_module_permission(user: User, module_key: str, action_key: str) -> bool:
    if not user or not user.is_authenticated or not user.is_active or is_user_expired(user):
        return False
    resolved = resolve_user_effective_permissions(user)
    return bool(resolved.get("effective", {}).get(module_key, {}).get(action_key, False))


def mask_field_value(field_key: str, value: Any) -> str:
    if value is None:
        return ""
    s = str(value).strip()
    if not s:
        return ""
    if field_key == "aadhaar" and len(s) >= 4:
        return f"XXXX XXXX {s[-4:]}"
    if field_key == "pan" and len(s) >= 5:
        return f"{'X' * max(len(s) - 5, 1)}{s[-5:-1]}X"
    if field_key in ("contact_number", "mobile_number") and len(s) >= 4:
        return f"{'*' * max(len(s) - 4, 2)}{s[-4:]}"
    if len(s) <= 4:
        return "XXXX"
    return f"{'*' * (len(s) - 4)}{s[-4:]}"


def get_field_visibility(user: User, entity_type: str, field_key: str) -> str:
    if not user or not user.is_authenticated or not user.is_active or is_user_expired(user):
        return FieldPermission.Visibility.HIDDEN
    user_fp = FieldPermission.objects.filter(user=user, entity_type=entity_type, field_key=field_key).first()
    if user_fp:
        return user_fp.visibility_level
    if user.security_role_id:
        role_fp = FieldPermission.objects.filter(role_id=user.security_role_id, entity_type=entity_type, field_key=field_key).first()
        if role_fp:
            return role_fp.visibility_level
    # Default: sensitive IDs masked unless user has sensitive access
    if field_key in ("aadhaar", "pan", "salary", "form16") and not user.has_report_sensitive_access:
        return FieldPermission.Visibility.MASKED
    return FieldPermission.Visibility.FULL


def get_user_department_scope(user: User) -> dict[str, Any]:
    scope = UserDepartmentScope.objects.filter(user=user).first()
    if not scope:
        return {"scope_mode": UserDepartmentScope.ScopeMode.ALL, "department_ids": [], "unit_ids": []}
    return {
        "scope_mode": scope.scope_mode,
        "department_ids": scope.department_ids or [],
        "unit_ids": scope.unit_ids or [],
    }


def count_other_active_security_admins(exclude_user_id: int | None = None) -> int:
    qs = User.objects.filter(is_active=True, can_manage_security=True)
    if exclude_user_id is not None:
        qs = qs.exclude(id=exclude_user_id)
    return qs.count()
