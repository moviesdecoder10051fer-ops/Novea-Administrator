from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .location_views import (
    CountryListView,
    DistrictListView,
    InstitutionListView,
    LocationCityListView,
    LocationStatsView,
    ProposeInstitutionView,
    PublicMasterOptionsView,
    StateListView,
)
from rest_framework.permissions import AllowAny
from .master_views import DeveloperConfigViewSet, MasterItemViewSet, MasterOptionsView
from .views import (
    AcademicYearViewSet,
    AuditLogViewSet,
    AutoTriggerView,
    BackupViewSet,
    CourseViewSet,
    DashboardView,
    DepartmentUnitViewSet,
    DepartmentViewSet,
    DesignationViewSet,
    PublicBrandingView,
    SettingsView,
    UserTablePreferenceView,
)

router = DefaultRouter()
router.register("departments", DepartmentViewSet, basename="departments")
router.register("units", DepartmentUnitViewSet, basename="units")
router.register("designations", DesignationViewSet, basename="designations")
router.register("courses", CourseViewSet, basename="courses")
router.register("academic-years", AcademicYearViewSet, basename="academic-years")
router.register("master-items", MasterItemViewSet, basename="master-items")
router.register("developer-configs", DeveloperConfigViewSet, basename="developer-configs")
router.register("audit-logs", AuditLogViewSet, basename="audit-logs")
router.register("backups", BackupViewSet, basename="backups")

urlpatterns = [
    path("", include(router.urls)),
    path("masters/options/", MasterOptionsView.as_view(), name="master-options"),
    path("locations/stats/", LocationStatsView.as_view(), name="location-stats"),
    path("locations/countries/", CountryListView.as_view(), name="location-countries"),
    path("locations/states/", StateListView.as_view(), name="location-states"),
    path("locations/districts/", DistrictListView.as_view(), name="location-districts"),
    path("locations/cities/", LocationCityListView.as_view(), name="location-cities"),
    path("institutions/", InstitutionListView.as_view(), name="institution-list"),
    path("institutions/propose/", ProposeInstitutionView.as_view(), name="institution-propose"),
    # Public read-only allowlisted endpoints for /apply
    path("public/masters/", PublicMasterOptionsView.as_view(), name="public-masters"),
    path("public/institutions/", InstitutionListView.as_view(), name="public-institutions"),
    path("public/institutions/propose/", ProposeInstitutionView.as_view(), name="public-institution-propose"),
    path("public/locations/countries/", CountryListView.as_view(permission_classes=[AllowAny]), name="public-location-countries"),
    path("public/locations/states/", StateListView.as_view(permission_classes=[AllowAny]), name="public-location-states"),
    path("public/locations/districts/", DistrictListView.as_view(permission_classes=[AllowAny]), name="public-location-districts"),
    path("public/locations/cities/", LocationCityListView.as_view(permission_classes=[AllowAny]), name="public-location-cities"),
    path("branding/", PublicBrandingView.as_view(), name="public-branding"),
    path("dashboard/", DashboardView.as_view(), name="dashboard"),
    path("settings/", SettingsView.as_view(), name="settings"),
    path("auto-trigger/", AutoTriggerView.as_view(), name="auto-trigger"),
    path("preferences/<str:table_key>/", UserTablePreferenceView.as_view(), name="table-preferences"),
]
