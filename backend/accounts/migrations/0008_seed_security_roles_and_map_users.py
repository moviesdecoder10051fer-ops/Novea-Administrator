from django.db import migrations


def seed_roles_and_map_users(apps, schema_editor):
    from accounts.rbac import ALL_ACTIONS, BUILTIN_ROLES, MODULES_CATALOG, _default_allow_for_role

    SecurityRole = apps.get_model("accounts", "SecurityRole")
    RolePermission = apps.get_model("accounts", "RolePermission")
    User = apps.get_model("accounts", "User")

    roles = {}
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
        for mod in MODULES_CATALOG:
            for act in mod["actions"]:
                RolePermission.objects.get_or_create(
                    role=role_obj,
                    module_key=mod["key"],
                    action_key=act,
                    defaults={"allowed": _default_allow_for_role(spec["code"], mod["key"], act)},
                )

    for user in User.objects.all():
        updated_fields = []
        if user.can_manage_developer_masters:
            if not user.can_manage_security:
                user.can_manage_security = True
                updated_fields.append("can_manage_security")
            if user.security_role_id != roles["developer"].id:
                user.security_role = roles["developer"]
                updated_fields.append("security_role")
        elif user.security_role_id is None:
            if user.role == "admin":
                user.security_role = roles["administrator"]
            elif user.role == "operator":
                user.security_role = roles["data_entry_operator"]
            else:
                user.security_role = roles["viewer"]
            updated_fields.append("security_role")
        if updated_fields:
            user.save(update_fields=updated_fields)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0007_securityrole_user_account_expires_at_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_roles_and_map_users, migrations.RunPython.noop),
    ]
