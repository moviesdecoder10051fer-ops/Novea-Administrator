from django.db import transaction
from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    FieldPermission,
    PermissionChangeHistory,
    RolePermission,
    SecurityRole,
    User,
    UserDepartmentScope,
    UserPermissionOverride,
    UserSessionRecord,
)
from .permissions import CanManageSecurity
from .rbac import (
    APPROVAL_CATALOG,
    MODULES_CATALOG,
    SENSITIVE_FIELD_CATALOG,
    _default_allow_for_role,
    invalidate_user_permission_cache,
    resolve_user_effective_permissions,
)
from .serializers import (
    FieldPermissionSerializer,
    PermissionChangeHistorySerializer,
    SecurityRoleSerializer,
    UserDepartmentScopeSerializer,
    UserSessionRecordSerializer,
)


class SecurityCatalogView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request):
        return Response({
            "modules": MODULES_CATALOG,
            "sensitive_fields": SENSITIVE_FIELD_CATALOG,
            "approvals": APPROVAL_CATALOG,
            "report_modules": [m for m in MODULES_CATALOG if m["group"] == "Reports" or m["key"] == "employee_declarations"],
            "stats": {
                "total_users": User.objects.count(),
                "active_users": User.objects.filter(is_active=True).count(),
                "total_roles": SecurityRole.objects.filter(is_active=True).count(),
                "active_sessions": UserSessionRecord.objects.filter(is_revoked=False).count(),
                "recent_changes": PermissionChangeHistory.objects.count(),
            },
        })


class SecurityRoleViewSet(viewsets.ModelViewSet):
    queryset = SecurityRole.objects.all().order_by("-is_system", "name")
    serializer_class = SecurityRoleSerializer
    permission_classes = [CanManageSecurity]

    def perform_create(self, serializer):
        role = serializer.save(is_system=False)
        bulk = [
            RolePermission(role=role, module_key=m["key"], action_key=act, allowed=_default_allow_for_role("viewer", m["key"], act))
            for m in MODULES_CATALOG
            for act in m["actions"]
        ]
        RolePermission.objects.bulk_create(bulk, ignore_conflicts=True)
        PermissionChangeHistory.objects.create(
            performed_by=self.request.user,
            affected_role=role,
            action="Role created",
            new_value=role.name,
        )

    def perform_update(self, serializer):
        inst = serializer.instance
        if inst.is_system and serializer.validated_data.get("is_active") is False:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"detail": "System-critical roles cannot be deactivated."})
        if serializer.validated_data.get("is_active") is False and inst.users.filter(is_active=True).exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"detail": "Reassign active users before deactivating this role."})
        role = serializer.save()
        for uid in role.users.values_list("id", flat=True):
            invalidate_user_permission_cache(uid)
        PermissionChangeHistory.objects.create(
            performed_by=self.request.user,
            affected_role=role,
            action="Role updated",
            new_value=f"active={role.is_active}",
        )

    def destroy(self, request, *args, **kwargs):
        role = self.get_object()
        if role.is_system:
            return Response({"detail": "System-critical roles cannot be deleted."}, status=status.HTTP_400_BAD_REQUEST)
        if role.users.exists():
            return Response({"detail": "Reassign users before deleting this role."}, status=status.HTTP_400_BAD_REQUEST)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            action="Role deleted",
            previous_value=role.name,
        )
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"], url_path="duplicate")
    def duplicate(self, request, pk=None):
        src = self.get_object()
        base_code = f"{src.code}_copy"
        idx = 1
        code = base_code
        while SecurityRole.objects.filter(code=code).exists():
            idx += 1
            code = f"{base_code}_{idx}"
        copy_role = SecurityRole.objects.create(
            code=code,
            name=f"{src.name} (Copy {idx})" if idx > 1 else f"{src.name} (Copy)",
            description=src.description,
            base_legacy_role=src.base_legacy_role,
            is_system=False,
            is_active=True,
        )
        perms = [
            RolePermission(role=copy_role, module_key=rp.module_key, action_key=rp.action_key, allowed=rp.allowed)
            for rp in src.permissions.all()
        ]
        RolePermission.objects.bulk_create(perms, ignore_conflicts=True)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_role=copy_role,
            action="Role duplicated",
            previous_value=src.name,
            new_value=copy_role.name,
        )
        return Response(SecurityRoleSerializer(copy_role).data, status=status.HTTP_201_CREATED)


class RolePermissionsView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request, role_id):
        role = SecurityRole.objects.filter(id=role_id).first()
        if not role:
            return Response({"detail": "Role not found."}, status=status.HTTP_404_NOT_FOUND)
        matrix: dict[str, dict[str, bool]] = {}
        for rp in RolePermission.objects.filter(role=role):
            matrix.setdefault(rp.module_key, {})[rp.action_key] = rp.allowed
        return Response({"role": SecurityRoleSerializer(role).data, "permissions": matrix})

    @transaction.atomic
    def put(self, request, role_id):
        role = SecurityRole.objects.filter(id=role_id).first()
        if not role:
            return Response({"detail": "Role not found."}, status=status.HTTP_404_NOT_FOUND)
        updates = request.data.get("permissions") or {}
        reason = (request.data.get("reason") or "").strip()
        changes = []
        for module_key, actions_map in updates.items():
            if not isinstance(actions_map, dict):
                continue
            for action_key, allowed in actions_map.items():
                rp, _ = RolePermission.objects.get_or_create(
                    role=role, module_key=module_key, action_key=action_key, defaults={"allowed": False}
                )
                next_val = bool(allowed)
                if rp.allowed != next_val:
                    changes.append((module_key, action_key, rp.allowed, next_val))
                    rp.allowed = next_val
                    rp.save(update_fields=["allowed"])
        for mkey, akey, prev_v, new_v in changes:
            PermissionChangeHistory.objects.create(
                performed_by=request.user,
                affected_role=role,
                module_key=f"{mkey}.{akey}",
                action="Permission granted" if new_v else "Permission revoked",
                previous_value=str(prev_v),
                new_value=str(new_v),
                reason=reason,
            )
        for uid in role.users.values_list("id", flat=True):
            invalidate_user_permission_cache(uid)
        return Response({"detail": f"Updated {len(changes)} permission(s) for {role.name}.", "changes_count": len(changes)})


class UserOverridesView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request, user_id):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        overrides = {
            f"{ov.module_key}.{ov.action_key}": {"effect": ov.effect, "reason": ov.reason}
            for ov in UserPermissionOverride.objects.filter(user=user)
        }
        resolved = resolve_user_effective_permissions(user)
        return Response({
            "user_id": user.id,
            "username": user.username,
            "overrides": overrides,
            "effective": resolved.get("effective", {}),
            "reasons": resolved.get("reasons", {}),
        })

    @transaction.atomic
    def put(self, request, user_id):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        updates = request.data.get("overrides") or {}
        reason = (request.data.get("reason") or "").strip()
        changes = []
        for module_key, actions_map in updates.items():
            if not isinstance(actions_map, dict):
                continue
            for action_key, effect in actions_map.items():
                if effect not in ("inherit", "allow", "deny"):
                    continue
                existing = UserPermissionOverride.objects.filter(
                    user=user, module_key=module_key, action_key=action_key
                ).first()
                prev_effect = existing.effect if existing else "inherit"
                if prev_effect != effect:
                    changes.append((module_key, action_key, prev_effect, effect))
                if effect == "inherit":
                    if existing:
                        existing.delete()
                else:
                    UserPermissionOverride.objects.update_or_create(
                        user=user,
                        module_key=module_key,
                        action_key=action_key,
                        defaults={"effect": effect, "reason": reason},
                    )
        for mkey, akey, prev_v, new_v in changes:
            PermissionChangeHistory.objects.create(
                performed_by=request.user,
                affected_user=user,
                module_key=f"{mkey}.{akey}",
                action="Permission granted" if new_v == "allow" else "Permission revoked" if new_v == "deny" else "Override reset",
                previous_value=prev_v,
                new_value=new_v,
                reason=reason,
            )
        invalidate_user_permission_cache(user.id)
        return Response({"detail": f"Saved {len(changes)} override change(s).", "changes_count": len(changes)})


class EffectivePermissionsView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request, user_id):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        resolved = resolve_user_effective_permissions(user)
        scope = UserDepartmentScope.objects.filter(user=user).first()
        return Response({
            "user_id": user.id,
            "username": user.username,
            "effective": resolved.get("effective", {}),
            "reasons": resolved.get("reasons", {}),
            "department_scope": UserDepartmentScopeSerializer(scope).data if scope else {"scope_mode": "all", "department_ids": [], "unit_ids": []},
        })


class FieldPermissionsView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request):
        role_id = request.query_params.get("role_id")
        user_id = request.query_params.get("user_id")
        qs = FieldPermission.objects.all()
        if user_id:
            qs = qs.filter(user_id=user_id)
        elif role_id:
            qs = qs.filter(role_id=role_id)
        else:
            qs = qs.none()
        return Response(FieldPermissionSerializer(qs, many=True).data)

    @transaction.atomic
    def put(self, request):
        role_id = request.data.get("role_id")
        user_id = request.data.get("user_id")
        items = request.data.get("fields") or []
        if not role_id and not user_id:
            return Response({"detail": "role_id or user_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        for item in items:
            fkey = item.get("field_key")
            etype = item.get("entity_type", "employee")
            if not fkey:
                continue
            lookup = {"entity_type": etype, "field_key": fkey}
            if user_id:
                lookup["user_id"] = user_id
                lookup["role_id"] = None
            else:
                lookup["role_id"] = role_id
                lookup["user_id"] = None
            FieldPermission.objects.update_or_create(
                **lookup,
                defaults={
                    "can_view": bool(item.get("can_view", True)),
                    "can_edit": bool(item.get("can_edit", False)),
                    "can_view_full": bool(item.get("can_view_full", False)),
                    "can_export": bool(item.get("can_export", False)),
                    "can_print": bool(item.get("can_print", False)),
                    "visibility_level": item.get("visibility_level", FieldPermission.Visibility.MASKED),
                },
            )
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user_id=user_id or None,
            affected_role_id=role_id or None,
            action="Sensitive-field permission changed",
            new_value=f"fields_updated={len(items)}",
        )
        return Response({"detail": f"Updated {len(items)} field permission(s)."})


class DepartmentScopeView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request, user_id):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        scope, _ = UserDepartmentScope.objects.get_or_create(user=user)
        return Response(UserDepartmentScopeSerializer(scope).data)

    def put(self, request, user_id):
        user = User.objects.filter(id=user_id).first()
        if not user:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        scope, _ = UserDepartmentScope.objects.get_or_create(user=user)
        prev_mode = scope.scope_mode
        ser = UserDepartmentScopeSerializer(scope, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        invalidate_user_permission_cache(user.id)
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=user,
            action="Department scope changed",
            previous_value=prev_mode,
            new_value=scope.scope_mode,
        )
        return Response(ser.data)


class ActiveSessionsView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request):
        qs = UserSessionRecord.objects.select_related("user").all()[:200]
        return Response(UserSessionRecordSerializer(qs, many=True).data)


class RevokeSessionView(APIView):
    permission_classes = [CanManageSecurity]

    def post(self, request, session_id):
        rec = UserSessionRecord.objects.filter(id=session_id).first()
        if not rec:
            return Response({"detail": "Session not found."}, status=status.HTTP_404_NOT_FOUND)
        rec.is_revoked = True
        rec.save(update_fields=["is_revoked"])
        PermissionChangeHistory.objects.create(
            performed_by=request.user,
            affected_user=rec.user,
            action="Session revoked",
            new_value=rec.session_label,
        )
        return Response({"detail": "Session revoked."})


class PermissionAuditHistoryView(APIView):
    permission_classes = [CanManageSecurity]

    def get(self, request):
        qs = PermissionChangeHistory.objects.select_related("performed_by", "affected_user", "affected_role").all()
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(action__icontains=search)
                | Q(module_key__icontains=search)
                | Q(affected_user__username__icontains=search)
                | Q(performed_by__username__icontains=search)
            )
        user_id = request.query_params.get("user_id")
        if user_id:
            qs = qs.filter(affected_user_id=user_id)
        return Response(PermissionChangeHistorySerializer(qs[:250], many=True).data)
