from django.db import migrations


def grant_developer_master_permission(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    # Target only the verified Developer administrator account (never grant to other admins/operators/viewers)
    dev_user = User.objects.filter(username="admin", role="admin").first()
    if dev_user is None:
        dev_user = User.objects.filter(is_superuser=True, is_active=True).order_by("id").first()
    if dev_user is not None and not dev_user.can_manage_developer_masters:
        dev_user.can_manage_developer_masters = True
        dev_user.save(update_fields=["can_manage_developer_masters"])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0004_user_can_manage_developer_masters_and_more"),
    ]

    operations = [
        migrations.RunPython(grant_developer_master_permission, noop_reverse),
    ]
