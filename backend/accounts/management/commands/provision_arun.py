import getpass
import os
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import User


class Command(BaseCommand):
    help = "Idempotently provision the 'arun' Data Entry Operator account using ARUN_BOOTSTRAP_PASSWORD or hidden prompt."

    def add_arguments(self, parser):
        parser.add_argument("--email", default="arun@vmch.local", help="Email address for arun (used on initial creation).")
        parser.add_argument(
            "--reset-password",
            action="store_true",
            help="Explicitly reset password for existing arun account (sets must_change_password=True).",
        )

    def _get_password(self) -> str:
        pwd = os.environ.get("ARUN_BOOTSTRAP_PASSWORD", "").strip()
        if not pwd:
            pwd = getpass.getpass("Enter temporary password for 'arun' (ARUN_BOOTSTRAP_PASSWORD): ").strip()
        if not pwd:
            raise CommandError("Password cannot be empty. Set ARUN_BOOTSTRAP_PASSWORD or enter it interactively.")
        try:
            validate_password(pwd)
        except ValidationError as exc:
            raise CommandError("; ".join(exc.messages))
        return pwd

    @transaction.atomic
    def handle(self, *args, **options):
        existing = User.objects.filter(username__iexact="arun").first()
        if existing:
            self.stdout.write(
                self.style.WARNING(
                    f"User 'arun' already exists (id={existing.id}, role={existing.role}, active={existing.is_active}). Preserving existing record."
                )
            )
            if options["reset_password"]:
                pwd = self._get_password()
                existing.set_password(pwd)
                existing.must_change_password = True
                existing.failed_login_attempts = 0
                existing.locked_until = None
                existing.save()
                self.stdout.write(self.style.SUCCESS("Password updated for 'arun' (must_change_password=True)."))
            return

        pwd = self._get_password()
        user = User(
            username="arun",
            email=options["email"],
            full_name="Arun",
            role=User.Role.DATA_ENTRY_OPERATOR,
            is_active=True,
            is_staff=False,
            is_superuser=False,
            can_manage_developer_masters=False,
            can_view_sensitive_declarations=False,
            can_admin_recruitment=False,
            can_screen_applications=False,
            can_evaluate_interviews=False,
            can_verify_onboarding=False,
            can_convert_applicants=False,
            must_change_password=True,
        )
        user.set_password(pwd)
        user.save()
        self.stdout.write(
            self.style.SUCCESS(
                f"Provisioned user 'arun' (role=operator, active=True, must_change_password=True)."
            )
        )
