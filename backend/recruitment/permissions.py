from rest_framework.permissions import BasePermission


class CanAdminRecruitment(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_hr_admin)


class CanScreenApplications(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_hr_screening)


class CanEvaluateInterviews(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_hr_evaluation)


class CanVerifyOnboarding(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_hr_onboarding)


class CanConvertApplicants(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_hr_conversion)


class CanViewAnyHR(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.is_active and u.has_any_hr_access)
