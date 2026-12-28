from datetime import timedelta
from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.audit import log_audit
from core.models import AuditLog
from .models import User
from .permissions import IsAdministrator
from .serializers import (
    ChangeOwnPasswordSerializer,
    PasswordResetByAdminSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)

MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15


class CSRFTokenView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        token = get_token(request)
        return Response({"csrfToken": token})


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        identifier = (request.data.get("username") or "").strip()
        password = request.data.get("password") or ""

        if not identifier or not password:
            return Response(
                {"detail": "Username or email and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_obj = User.objects.filter(
            Q(username__iexact=identifier) | Q(email__iexact=identifier)
        ).first()

        if user_obj and user_obj.locked_until and user_obj.locked_until > timezone.now():
            log_audit(
                request,
                action="LOGIN_LOCKED",
                resource_type="Auth",
                resource_id=str(user_obj.id),
                outcome=AuditLog.Outcome.DENIED,
                details={"username": user_obj.username},
                actor=user_obj,
            )
            return Response(
                {"detail": "Account temporarily locked due to repeated failed login attempts. Try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        auth_username = user_obj.username if user_obj else identifier
        user = authenticate(request, username=auth_username, password=password)

        if user is None:
            if user_obj:
                user_obj.failed_login_attempts += 1
                if user_obj.failed_login_attempts >= MAX_FAILED_ATTEMPTS:
                    user_obj.locked_until = timezone.now() + timedelta(minutes=LOCKOUT_MINUTES)
                user_obj.save(update_fields=["failed_login_attempts", "locked_until"])
            log_audit(
                request,
                action="LOGIN_FAILED",
                resource_type="Auth",
                resource_id=str(user_obj.id) if user_obj else "",
                outcome=AuditLog.Outcome.FAILURE,
                details={"identifier": identifier},
                actor=user_obj,
            )
            return Response(
                {"detail": "Invalid username/email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not user.is_active:
            log_audit(
                request,
                action="LOGIN_INACTIVE",
                resource_type="Auth",
                resource_id=str(user.id),
                outcome=AuditLog.Outcome.DENIED,
                actor=user,
            )
            return Response(
                {"detail": "This account is deactivated. Contact an administrator."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=["failed_login_attempts", "locked_until"])

        login(request, user)
        log_audit(
            request,
            action="LOGIN_SUCCESS",
            resource_type="Auth",
            resource_id=str(user.id),
            outcome=AuditLog.Outcome.SUCCESS,
            actor=user,
        )
        return Response({"user": UserSerializer(user).data, "csrfToken": get_token(request)})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        log_audit(
            request,
            action="LOGOUT",
            resource_type="Auth",
            resource_id=str(user.id),
            outcome=AuditLog.Outcome.SUCCESS,
            actor=user,
        )
        logout(request)
        return Response({"detail": "Logged out successfully."})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"user": UserSerializer(request.user).data})


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangeOwnPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data["old_password"]):
            return Response(
                {"detail": "Current password is incorrect."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(serializer.validated_data["new_password"])
        user.must_change_password = False
        user.save()
        login(request, user)
        log_audit(
            request,
            action="PASSWORD_CHANGED",
            resource_type="User",
            resource_id=str(user.id),
            outcome=AuditLog.Outcome.SUCCESS,
        )
        return Response({"detail": "Password updated successfully.", "user": UserSerializer(user).data})


class UserManagementViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by("full_name", "username")
    permission_classes = [IsAdministrator]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ("update", "partial_update"):
            return UserUpdateSerializer
        return UserSerializer

    def perform_create(self, serializer):
        extra = {}
        if not getattr(self.request.user, "can_manage_developer_masters", False):
            extra["can_manage_developer_masters"] = False
        user = serializer.save(**extra)
        log_audit(
            self.request,
            action="USER_CREATED",
            resource_type="User",
            resource_id=str(user.id),
            details={"username": user.username, "role": user.role},
        )

    def perform_update(self, serializer):
        extra = {}
        if not getattr(self.request.user, "can_manage_developer_masters", False):
            extra["can_manage_developer_masters"] = serializer.instance.can_manage_developer_masters
        user = serializer.save(**extra)
        log_audit(
            self.request,
            action="USER_UPDATED",
            resource_type="User",
            resource_id=str(user.id),
            details={"username": user.username, "role": user.role, "is_active": user.is_active},
        )

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        target_user = self.get_object()
        serializer = PasswordResetByAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_user.set_password(serializer.validated_data["new_password"])
        target_user.failed_login_attempts = 0
        target_user.locked_until = None
        target_user.save()
        log_audit(
            request,
            action="USER_PASSWORD_RESET",
            resource_type="User",
            resource_id=str(target_user.id),
            details={"target_username": target_user.username},
        )
        return Response({"detail": f"Password reset for {target_user.username}."})
