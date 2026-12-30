from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from django.http import JsonResponse


def health_check(request):
    return JsonResponse({"status": "ok", "service": "vmch-admin-api", "version": "1.0.0"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", health_check, name="health-check"),
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/users/", include("accounts.user_urls")),
    path("api/v1/security/", include("accounts.security_urls")),
    path("api/v1/", include("core.urls")),
    path("api/v1/employees/", include("employees.urls")),
    path("api/v1/students/", include("students.urls")),
    path("api/v1/declarations/", include("declarations.urls")),
    path("api/v1/recruitment/", include("recruitment.urls")),
    path("api/v1/", include("reports.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
