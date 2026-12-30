from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import PermissionChangeHistory, SecurityRole, User, UserSessionRecord
from accounts.rbac import (
    check_module_permission,
    ensure_builtin_roles_seeded,
    get_field_visibility,
    mask_field_value,
)


@pytest.fixture
def seed_phase186(db):
    roles = ensure_builtin_roles_seeded()
    dev = User.objects.create_user(
        username="p186_dev",
        email="p186_dev@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        security_role=roles["developer"],
        full_name="Phase186 Developer",
        can_manage_developer_masters=True,
        can_manage_security=True,
    )
    plain_admin = User.objects.create_user(
        username="p186_admin",
        email="p186_admin@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        security_role=roles["administrator"],
        full_name="Phase186 Admin",
        can_manage_security=False,
    )
    operator = User.objects.create_user(
        username="p186_operator",
        email="p186_operator@example.invalid",
        password="Password123!",
        role=User.Role.DATA_ENTRY_OPERATOR,
        security_role=roles["data_entry_operator"],
        full_name="Phase186 Operator",
    )
    viewer = User.objects.create_user(
        username="p186_viewer",
        email="p186_viewer@example.invalid",
        password="Password123!",
        role=User.Role.VIEWER,
        security_role=roles["viewer"],
        full_name="Phase186 Viewer",
    )
    return {
        "roles": roles,
        "dev": dev,
        "plain_admin": plain_admin,
        "operator": operator,
        "viewer": viewer,
    }


@pytest.mark.django_db
def test_security_console_rbac_blocks_non_security_users(seed_phase186):
    for actor_key in ("plain_admin", "operator", "viewer"):
        c = APIClient()
        c.force_authenticate(user=seed_phase186[actor_key])
        assert c.get("/api/v1/security/catalog/").status_code == 403
        assert c.get("/api/v1/security/roles/").status_code == 403
        assert c.get("/api/v1/security/sessions/").status_code == 403
        assert c.get("/api/v1/security/permission-history/").status_code == 403

    dev_c = APIClient()
    dev_c.force_authenticate(user=seed_phase186["dev"])
    cat = dev_c.get("/api/v1/security/catalog/")
    assert cat.status_code == 200
    assert len(cat.data["modules"]) == 40
    assert len(cat.data["approvals"]) == 17


@pytest.mark.django_db
def test_custom_role_duplication_and_system_role_protection(seed_phase186):
    dev_c = APIClient()
    dev_c.force_authenticate(user=seed_phase186["dev"])

    # Cannot delete system role
    sys_role = seed_phase186["roles"]["viewer"]
    assert dev_c.delete(f"/api/v1/security/roles/{sys_role.id}/").status_code == 400

    # Duplicate role -> custom role
    dup = dev_c.post(f"/api/v1/security/roles/{sys_role.id}/duplicate/")
    assert dup.status_code == 201
    custom_id = dup.data["id"]

    # Update permissions transactionally
    upd = dev_c.put(
        f"/api/v1/security/role-permissions/{custom_id}/",
        {"permissions": {"employee_reports": {"view": True, "export": True}}, "reason": "Test custom role"},
        format="json",
    )
    assert upd.status_code == 200
    assert PermissionChangeHistory.objects.filter(affected_role_id=custom_id).exists()


@pytest.mark.django_db
def test_user_overrides_explicit_deny_and_escalation_guard(seed_phase186):
    dev_c = APIClient()
    dev_c.force_authenticate(user=seed_phase186["dev"])
    op = seed_phase186["operator"]

    assert check_module_permission(op, "employee_management", "view") is True
    assert check_module_permission(op, "employee_reports", "export") is True

    # Deny student_management.edit and try escalating developer_console.manage
    res = dev_c.put(
        f"/api/v1/security/user-overrides/{op.id}/",
        {
            "overrides": {
                "student_management": {"edit": "deny"},
                "developer_console": {"manage": "allow"},
            },
            "reason": "Phase186 override test",
        },
        format="json",
    )
    assert res.status_code == 200
    assert check_module_permission(op, "student_management", "edit") is False
    # Escalation blocked without can_manage_security
    assert check_module_permission(op, "developer_console", "manage") is False


@pytest.mark.django_db
def test_field_permissions_masking_and_department_scope(seed_phase186):
    dev_c = APIClient()
    dev_c.force_authenticate(user=seed_phase186["dev"])
    op = seed_phase186["operator"]

    assert mask_field_value("aadhaar", "123456789012") == "XXXX XXXX 9012"
    assert mask_field_value("pan", "ABCDE1234F") == "XXXXX1234X"
    assert mask_field_value("mobile_number", "9876541234") == "******1234"

    fp = dev_c.put(
        "/api/v1/security/field-permissions/",
        {
            "user_id": op.id,
            "fields": [
                {"entity_type": "employee", "field_key": "salary", "can_view": False, "visibility_level": "hidden"},
            ],
        },
        format="json",
    )
    assert fp.status_code == 200
    assert get_field_visibility(op, "employee", "salary") == "hidden"

    sc = dev_c.put(
        f"/api/v1/security/department-scope/{op.id}/",
        {"scope_mode": "departments", "department_ids": [1, 2]},
        format="json",
    )
    assert sc.status_code == 200
    assert sc.data["scope_mode"] == "departments"


@pytest.mark.django_db
def test_last_security_admin_protection_and_account_expiry_and_session_revocation(seed_phase186):
    dev_c = APIClient()
    dev_c.force_authenticate(user=seed_phase186["dev"])
    dev = seed_phase186["dev"]
    op = seed_phase186["operator"]

    # Cannot deactivate self / last security admin
    deact_self = dev_c.post(f"/api/v1/users/{dev.id}/deactivate/")
    assert deact_self.status_code == 400

    # Deactivate operator -> revokes sessions & blocks permission checks
    UserSessionRecord.objects.create(user=op, session_key_hash="abc123", session_label="sess_abc123")
    deact_op = dev_c.post(f"/api/v1/users/{op.id}/deactivate/")
    assert deact_op.status_code == 200
    op.refresh_from_db()
    assert op.is_active is False
    assert check_module_permission(op, "dashboard", "view") is False
    assert UserSessionRecord.objects.filter(user=op, is_revoked=False).count() == 0

    # Reactivate & expire account -> login blocked
    dev_c.post(f"/api/v1/users/{op.id}/reactivate/")
    op.account_expires_at = timezone.now() - timedelta(days=1)
    op.save(update_fields=["account_expires_at"])
    assert check_module_permission(op, "dashboard", "view") is False
