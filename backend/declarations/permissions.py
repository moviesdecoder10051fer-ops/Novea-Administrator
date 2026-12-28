from rest_framework.permissions import BasePermission


class CanAccessDeclarations(BasePermission):
    message = "You do not have permission to access employee declarations or sensitive records."

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_admin_role:
            return True
        if user.role == "operator" and getattr(user, "can_view_sensitive_declarations", False):
            return True
        return False
