from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .security_views import (
    ActiveSessionsView,
    DepartmentScopeView,
    EffectivePermissionsView,
    FieldPermissionsView,
    PermissionAuditHistoryView,
    RevokeSessionView,
    RolePermissionsView,
    SecurityCatalogView,
    SecurityRoleViewSet,
    UserOverridesView,
)

router = DefaultRouter()
router.register("roles", SecurityRoleViewSet, basename="security-roles")

urlpatterns = [
    path("", include(router.urls)),
    path("catalog/", SecurityCatalogView.as_view(), name="security-catalog"),
    path("role-permissions/<int:role_id>/", RolePermissionsView.as_view(), name="security-role-permissions"),
    path("user-overrides/<int:user_id>/", UserOverridesView.as_view(), name="security-user-overrides"),
    path("effective-permissions/<int:user_id>/", EffectivePermissionsView.as_view(), name="security-effective-permissions"),
    path("field-permissions/", FieldPermissionsView.as_view(), name="security-field-permissions"),
    path("department-scope/<int:user_id>/", DepartmentScopeView.as_view(), name="security-department-scope"),
    path("sessions/", ActiveSessionsView.as_view(), name="security-sessions"),
    path("sessions/<int:session_id>/revoke/", RevokeSessionView.as_view(), name="security-session-revoke"),
    path("permission-history/", PermissionAuditHistoryView.as_view(), name="security-permission-history"),
]
