import os
import pytest
from io import StringIO
from django.core.management import call_command
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AuditLog, Department, Designation, DeveloperConfig, InstitutionSettings, MasterItem
from employees.models import Employee


@pytest.mark.django_db
def test_branding_defaults_and_safe_migration():
    inst = InstitutionSettings.get_solo()
    assert inst.institution_name == "VMCH"
    assert "NOVEA" in inst.developer_info
    assert "Martin" in inst.developer_info

    # Public branding endpoint reflects VMCH
    client = APIClient()
    res = client.get("/api/v1/branding/")
    assert res.status_code == 200
    assert res.data["institution_name"] == "VMCH"


@pytest.mark.django_db
def test_developer_master_rbac_and_lifecycle():
    dev = User.objects.create_user(
        username="dev_admin",
        email="dev_admin@vmch.local",
        full_name="Developer Admin",
        role=User.Role.ADMINISTRATOR,
        password="DevPassword123!",
        can_manage_developer_masters=True,
    )
    other_admin = User.objects.create_user(
        username="other_admin",
        email="other_admin@vmch.local",
        full_name="Ordinary Admin",
        role=User.Role.ADMINISTRATOR,
        password="AdminPassword123!",
        can_manage_developer_masters=False,
    )
    operator = User.objects.create_user(
        username="op_user",
        email="op_user@vmch.local",
        full_name="Operator",
        role=User.Role.DATA_ENTRY_OPERATOR,
        password="OpPassword123!",
    )

    client = APIClient()

    # Ordinary admin and operator cannot create/edit/deactivate masters (403)
    for u in (other_admin, operator):
        client.force_authenticate(user=u)
        r_post = client.post("/api/v1/master-items/", {"category": "qualification", "code": "TEST_Q", "name": "Test Qual"}, format="json")
        assert r_post.status_code == 403
        r_dept = client.post("/api/v1/departments/", {"name": "Blocked Dept", "code": "BLK"}, format="json")
        assert r_dept.status_code == 403
        r_audit = client.get("/api/v1/master-items/audit-history/")
        assert r_audit.status_code == 403
        # But they CAN read permitted dropdown options
        r_opts = client.get("/api/v1/masters/options/")
        assert r_opts.status_code == 200

    # Developer can create, edit, deactivate, and view audit history
    client.force_authenticate(user=dev)
    res = client.post(
        "/api/v1/master-items/",
        {"category": "qualification", "code": "DM_CARD", "name": "DM Cardiology", "display_order": 5},
        format="json",
    )
    assert res.status_code == 201
    item_id = res.data["id"]

    # Duplicate validation
    dup = client.post(
        "/api/v1/master-items/",
        {"category": "qualification", "code": "DM_CARD", "name": "Duplicate"},
        format="json",
    )
    assert dup.status_code == 400

    # Deactivate instead of permanent delete
    del_res = client.delete(f"/api/v1/master-items/{item_id}/")
    assert del_res.status_code == 200
    assert MasterItem.objects.filter(pk=item_id, is_active=False).exists()

    # Audit history recorded
    assert AuditLog.objects.filter(action="MASTER_CREATED", resource_id=str(item_id)).exists()
    assert AuditLog.objects.filter(action="MASTER_DEACTIVATED", resource_id=str(item_id)).exists()


@pytest.mark.django_db
def test_minimal_employee_creation_and_multiple_null_emails():
    op = User.objects.create_user(
        username="entry_op",
        email="entry_op@vmch.local",
        full_name="Entry Operator",
        role=User.Role.DATA_ENTRY_OPERATOR,
        password="OpPassword123!",
    )
    dept = Department.objects.create(name="Pathology Test", code="PATH_T")
    desig = Designation.objects.create(title="Assistant Professor Test", code="ASST_T")

    client = APIClient()
    client.force_authenticate(user=op)

    # Create two minimal employees with only the 5 mandatory fields (no email, phone, gender, address, qualification)
    for idx in (1, 2):
        res = client.post(
            "/api/v1/employees/",
            {
                "full_name": f"Dr. Minimal Employee {idx}",
                "date_of_birth": "1988-05-15",
                "department": dept.id,
                "designation": desig.id,
                "date_of_joining": "2024-01-10",
                "email": "",
            },
            format="json",
        )
        assert res.status_code == 201, res.data
        assert res.data["employee_id"].startswith("EMP-")
        assert res.data["calculated_age"] is not None
        assert res.data["email"] is None

    assert Employee.objects.filter(department=dept, email__isnull=True).count() == 2


@pytest.mark.django_db
def test_form_field_config_enforces_optional_field_when_enabled():
    dev = User.objects.create_user(
        username="dev_cfg",
        email="dev_cfg@vmch.local",
        full_name="Dev Config",
        role=User.Role.ADMINISTRATOR,
        password="DevPassword123!",
        can_manage_developer_masters=True,
    )
    dept = Department.objects.create(name="Anatomy Test", code="ANAT_T")
    desig = Designation.objects.create(title="Professor Test", code="PROF_T")

    DeveloperConfig.objects.update_or_create(
        key="form_field_config",
        defaults={
            "display_name": "Form Field Configuration",
            "config": {
                "employee_required_fields": [
                    "full_name", "date_of_birth", "department", "designation", "date_of_joining", "contact_number"
                ],
                "configurable_optional_fields": ["gender", "contact_number", "email", "address", "qualification"],
            },
        },
    )

    client = APIClient()
    client.force_authenticate(user=dev)
    res = client.post(
        "/api/v1/employees/",
        {
            "full_name": "Dr. Missing Phone",
            "date_of_birth": "1985-03-20",
            "department": dept.id,
            "designation": desig.id,
            "date_of_joining": "2023-06-01",
        },
        format="json",
    )
    assert res.status_code == 400
    assert "contact_number" in res.data


@pytest.mark.django_db
def test_provision_arun_idempotent_and_permissions():
    os.environ["ARUN_BOOTSTRAP_PASSWORD"] = "ArunTempPass!987"
    try:
        out = StringIO()
        call_command("provision_arun", stdout=out)
        arun = User.objects.get(username="arun")
        assert arun.full_name == "Arun"
        assert arun.role == User.Role.DATA_ENTRY_OPERATOR
        assert arun.is_active is True
        assert arun.must_change_password is True
        assert arun.can_manage_developer_masters is False
        assert arun.can_view_sensitive_declarations is False

        # Re-running is idempotent and does not duplicate
        call_command("provision_arun", stdout=out)
        assert User.objects.filter(username="arun").count() == 1
    finally:
        os.environ.pop("ARUN_BOOTSTRAP_PASSWORD", None)
