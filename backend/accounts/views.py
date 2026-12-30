from datetime import timedelta
from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.middleware.csrf import get_token
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.audit import log_audit
from core.models import AuditLog
from .models import PermissionChangeHistory, SecurityRole, User, UserSessionRecord
from .permissions import CanManageSecurity, IsAdministrator
from .rbac import (
    count_other_active_security_admins,
    hash_session_key,
    invalidate_user_permission_cache,
    is_user_expired,
    resolve_user_effective_permissions,
)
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

        if is_user_expired(user):
            log_audit(
                request,
                action="LOGIN_EXPIRED",
                resource_type="Auth",
                resource_id=str(user.id),
                outcome=AuditLog.Outcome.DENIED,
                actor=user,
            )
            return Response(
                {"detail": "This account has expired. Contact a security administrator."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user.failed_login_attempts = 0
        user.locked_until = None
        user.save(update_fields=["failed_login_attempts", "locked_until"])

        login(request, user)
        skey = request.session.session_key or ""
        if skey:
            UserSessionRecord.objects.create(
                user=user,
                session_key_hash=hash_session_key(skey),
                session_label=f"sess_{skey[:6]}",
                device_info=(request.META.get("HTTP_USER_AGENT") or "")[:240],
                ip_address=(request.META.get("REMOTE_ADDR") or "")[:64],
            )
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
        skey = request.session.session_key or ""
        if skey:
            UserSessionRecord.objects.filter(user=user, session_key_hash=hash_session_key(skey), is_revoked=False).update(is_revoked=True)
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
        skey = request.session.session_key or ""
        if skey and UserSessionRecord.objects.filter(
            user=request.user, session_key_hash=hash_session_key(skey), is_revoked=True
        ).exists():
            logout(request)
            return Response({"detail": "Session has been revoked."}, status=status.HTTP_401_UNAUTHORIZED)
        if not request.user.is_active or is_user_expired(request.user):
            logout(request)
            return Response({"detail": "Account inactive or expired."}, status=status.HTTP_403_FORBIDDEN)
        resolved = resolve_user_effective_permissions(request.user)
        return Response({
            "user": UserSerializer(request.user).data,
            "effective_permissions": resolved.get("effective", {}),
        })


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
    queryset = User.objects.select_related("security_role", "linked_employee").all().order_by("full_name", "username")
    permission_classes = [IsAdministrator]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy", "unlock", "deactivate", "reactivate", "revoke_sessions"):
            if getattr(self.request.user, "can_manage_security", False):
                return [CanManageSecurity()]
        return super().get_permissions()

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ("update", "partial_update"):
            return UserUpdateSerializer
        return UserSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(username__icontains=search)
                | Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(department_name__icontains=search)
            )
        role = (self.request.query_params.get("role") or "").strip()
        if role:
            qs = qs.filter(Q(role=role) | Q(security_role__code=role))
        dept = (self.request.query_params.get("department") or "").strip()
        if dept:
            qs = qs.filter(department_name__icontains=dept)
        is_active = self.request.query_params.get("is_active")
        if is_active in ("true", "false"):
            qs = qs.filter(is_active=(is_active == "true"))
        return qs

    def perform_create(self, serializer):
        extra = {}
        if not getattr(self.request.user, "can_manage_security", False):
            extra["can_manage_security"] = False
        if not getattr(self.request.user, "can_manage_developer_masters", False):
            extra["can_manage_developer_masters"] = False
        user = serializer.save(**extra)
        if user.security_role_id is None:
            role_code = "administrator" if user.role == User.Role.ADMINISTRATOR else "data_entry_operator" if user.role == User.Role.DATA_ENTRY_OPERATOR else "viewer"
            sr = SecurityRole.objects.filter(code=role_code).first()
            if sr:
                user.security_role = sr
                user.save(update_fields=["security_role"])
        PermissionChangeHistory.objects.create(
            performed_by=self.request.user,
            affected_user=user,
            affected_role=user.security_role,
            action="User created",
            new_value=f"role={user.role}, active={user.is_active}",
        )
        log_audit(
            self.request,
            action="USER_CREATED",
            resource_type="User",
            resource_id=str(user.id),
            details={"username": user.username, "role": user.role},
        )

    def perform_update(self, serializer):
        inst = serializer.instance
        next_active = serializer.validated_data.get("is_active", inst.is_active)
        next_sec_admin = serializer.validated_data.get("can_manage_security", inst.can_manage_security)
        if inst.can_manage_security and (not next_active or not next_sec_admin):
            if inst.id == self.request.user.id:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"detail": "You cannot remove your own security administrator access or deactivate yourself."})
            if count_other_active_security_admins(exclude_user_id=inst.id) == 0:
                from rest_framework.exceptions import ValidationError
                raise ValidationError({"detail": "Cannot disable or demote the last active security administrator."})

        extra = {}
        if not getattr(self.request.user, "can_manage_security", False):
            extra["can_manage_security"] = inst.can_manage_security
        if not getattr(self.request.user, "can_manage_developer_masters", False):
            extra["can_manage_developer_masters"] = inst.can_manage_developer_masters
        prev_role = inst.role
        prev_active = inst.is_active
        user = serializer.save(**extra)
        invalidate_user_permission_cache(user.id)
        if not user.is_active:
            UserSessionRecord.objects.filter(user=user, is_revoked=False).update(is_revoked=True)
        PermissionChangeHistory.objects.create(
            performed_by=self.request.user,
            affected_user=user,
            affected_role=user.security_role,
            action="User updated",
            previous_value=f"role={prev_role}, active={prev_active}",
            new_value=f"role={user.role}, active={user.is_active}",
        )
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
        target_user.must_change_password = bool(request.data.get("must_change_password", True))
        target_user.save()
        UserSessionRecord.objects.filter(user=target_user, is_revoked=False).update(is_revoked=True)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=target_user,
            action="Password reset initiated",
            new_value="must_change_password=" + str(target_user.must_change_password),
        )
        log_audit(
            request,
            action="USER_PASSWORD_RESET",
            resource_type="User",
            resource_id=str(target_user.id),
            details={"target_username": target_user.username},
        )
        return Response({"detail": f"Password reset for {target_user.username}."})

    @action(detail=True, methods=["post"], url_path="unlock")
    def unlock(self, request, pk=None):
        target_user = self.get_object()
        target_user.failed_login_attempts = 0
        target_user.locked_until = None
        target_user.save(update_fields=["failed_login_attempts", "locked_until"])
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=target_user,
            action="Account unlocked",
        )
        return Response({"detail": f"{target_user.username} unlocked."})

    @action(detail=True, methods=["post"], url_path="deactivate")
    def deactivate(self, request, pk=None):
        target_user = self.get_object()
        if target_user.id == request.user.id:
            return Response({"detail": "You cannot deactivate your own account."}, status=status.HTTP_400_BAD_REQUEST)
        if target_user.can_manage_security and count_other_active_security_admins(exclude_user_id=target_user.id) == 0:
            return Response({"detail": "Cannot deactivate the last active security administrator."}, status=status.HTTP_400_BAD_REQUEST)
        target_user.is_active = False
        target_user.save(update_fields=["is_active"])
        UserSessionRecord.objects.filter(user=target_user, is_revoked=False).update(is_revoked=True)
        invalidate_user_permission_cache(target_user.id)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=target_user,
            action="User deactivated",
            previous_value="active=True",
            new_value="active=False",
        )
        return Response({"detail": f"{target_user.username} deactivated and sessions revoked."})

    @action(detail=True, methods=["post"], url_path="reactivate")
    def reactivate(self, request, pk=None):
        target_user = self.get_object()
        target_user.is_active = True
        target_user.save(update_fields=["is_active"])
        invalidate_user_permission_cache(target_user.id)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=target_user,
            action="User reactivated",
            previous_value="active=False",
            new_value="active=True",
        )
        return Response({"detail": f"{target_user.username} reactivated."})

    @action(detail=True, methods=["post"], url_path="revoke-sessions")
    def revoke_sessions(self, request, pk=None):
        target_user = self.get_object()
        count = UserSessionRecord.objects.filter(user=target_user, is_revoked=False).update(is_revoked=True)
        invalidate_user_permission_cache(target_user.id)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=target_user,
            action="Session revoked",
            new_value=f"revoked_count={count}",
        )
        return Response({"detail": f"Revoked {count} active session(s) for {target_user.username}."})
