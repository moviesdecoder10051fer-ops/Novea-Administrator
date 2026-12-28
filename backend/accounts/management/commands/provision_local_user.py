import getpass
import os
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from accounts.models import User


class Command(BaseCommand):
    help = "Securely provision a local user account using Django password hashing without storing plaintext passwords."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--full-name", required=True)
        parser.add_argument("--email", required=True)
        parser.add_argument("--role", required=True, choices=["admin", "operator", "viewer"])
        parser.add_argument("--password-env", help="Environment variable holding the password")

    @transaction.atomic
    def handle(self, *args, **options):
        username = options["username"].strip()
        full_name = options["full_name"].strip()
        email = options["email"].strip()
        role = options["role"]
        pw_env = options.get("password_env")

        if User.objects.filter(username__iexact=username).exists():
            raise CommandError(f"User '{username}' already exists. Refusing to overwrite or duplicate.")

        password = os.environ.get(pw_env, "") if pw_env else ""
        if not password:
            password = getpass.getpass(f"Password for {username}: ")

        if len(password) < 8:
            raise CommandError("Password must be at least 8 characters.")

        is_admin = role == User.Role.ADMINISTRATOR
        user = User.objects.create_user(
            username=username,
            email=email,
            full_name=full_name,
            role=role,
            password=password,
            is_active=True,
            is_staff=is_admin,
            is_superuser=is_admin,
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Created user '{user.username}' (display='{user.full_name}', role='{user.get_role_display()}', active={user.is_active})."
            )
        )
