from rest_framework.permissions import BasePermission, SAFE_METHODS
from .rbac import is_user_expired


class IsAdministrator(BasePermission):
    message = "Administrator privileges are required for this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and not is_user_expired(request.user)
            and request.user.is_admin_role
        )


class CanWriteRecords(BasePermission):
    message = "You do not have permission to create or modify records."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and request.user.is_active and not is_user_expired(request.user)):
            return False
        if request.method in SAFE_METHODS:
            return True
        if request.method == "DELETE":
            return request.user.can_delete_records
        return request.user.can_write_records


class ReadOnlyOrAdmin(BasePermission):
    message = "Only administrators can modify master data or settings."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and request.user.is_active and not is_user_expired(request.user)):
            return False
        if request.method in SAFE_METHODS:
            return True
        return request.user.is_admin_role


class CanManageDeveloperMasters(BasePermission):
    message = "Developer master-management privileges are required for this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and not is_user_expired(request.user)
            and (getattr(request.user, "can_manage_developer_masters", False) or getattr(request.user, "can_manage_security", False))
        )


class ReadOnlyOrDeveloper(BasePermission):
    message = "Only authorized Developer accounts can modify master data."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and request.user.is_active and not is_user_expired(request.user)):
            return False
        if request.method in SAFE_METHODS:
            return True
        return bool(getattr(request.user, "can_manage_developer_masters", False) or getattr(request.user, "can_manage_security", False))


class CanManageSecurity(BasePermission):
    message = "Security administrator privileges (can_manage_security) are required for this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and not is_user_expired(request.user)
            and getattr(request.user, "can_manage_security", False)
        )
