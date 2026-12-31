from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import CanWriteRecords
from core.audit import log_audit
from .models import Employee
from .serializers import EmployeeSerializer

ALLOWED_ORDERING = {
    "employee_id",
    "-employee_id",
    "full_name",
    "-full_name",
    "date_of_joining",
    "-date_of_joining",
    "employment_status",
    "-employment_status",
    "department__name",
    "-department__name",
    "designation__title",
    "-designation__title",
    "created_at",
    "-created_at",
}


class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = (
        Employee.objects.select_related(
            "department",
            "unit",
            "designation",
            "created_by",
            "updated_by",
            "nmc_teq_verified_by",
            "declaration_profile",
        )
        .prefetch_related("qualifications", "experience_periods")
        .all()
    )
    serializer_class = EmployeeSerializer
    permission_classes = [CanWriteRecords]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        include_archived = params.get("include_archived") == "true"
        if not include_archived:
            qs = qs.filter(is_archived=False)

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(employee_id__icontains=search)
                | Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(contact_number__icontains=search)
                | Q(department__name__icontains=search)
                | Q(designation__title__icontains=search)
                | Q(qualification__icontains=search)
            )

        if params.get("department"):
            qs = qs.filter(department_id=params["department"])
        if params.get("designation"):
            qs = qs.filter(designation_id=params["designation"])
        if params.get("employment_status"):
            qs = qs.filter(employment_status=params["employment_status"])
        if params.get("employment_type"):
            qs = qs.filter(employment_type=params["employment_type"])
        if params.get("employee_category"):
            qs = qs.filter(employee_category=params["employee_category"])
        if params.get("joining_from"):
            qs = qs.filter(date_of_joining__gte=params["joining_from"])
        if params.get("joining_to"):
            qs = qs.filter(date_of_joining__lte=params["joining_to"])

        ordering = params.get("ordering")
        if ordering in ALLOWED_ORDERING:
            qs = qs.order_by(ordering)

        return qs

    def perform_create(self, serializer):
        emp = serializer.save(created_by=self.request.user, updated_by=self.request.user)
        log_audit(
            self.request,
            action="EMPLOYEE_CREATED",
            resource_type="Employee",
            resource_id=emp.employee_id,
            details={"full_name": emp.full_name, "department": emp.department.name},
        )

    def perform_update(self, serializer):
        emp = serializer.save(updated_by=self.request.user)
        log_audit(
            self.request,
            action="EMPLOYEE_UPDATED",
            resource_type="Employee",
            resource_id=emp.employee_id,
            details={"full_name": emp.full_name, "status": emp.employment_status},
        )

    def perform_destroy(self, instance):
        emp_id = instance.employee_id
        name = instance.full_name
        instance.delete()
        log_audit(
            self.request,
            action="EMPLOYEE_DELETED",
            resource_type="Employee",
            resource_id=emp_id,
            details={"full_name": name},
        )

    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None):
        if not request.user.can_archive_records:
            return Response(
                {"detail": "You do not have permission to archive records."},
                status=status.HTTP_403_FORBIDDEN,
            )
        emp = self.get_object()
        emp.is_archived = True
        emp.employment_status = Employee.EmploymentStatus.ARCHIVED
        emp.updated_by = request.user
        emp.save(update_fields=["is_archived", "employment_status", "updated_by", "updated_at"])
        log_audit(
            request,
            action="EMPLOYEE_ARCHIVED",
            resource_type="Employee",
            resource_id=emp.employee_id,
            details={"full_name": emp.full_name},
        )
        return Response(EmployeeSerializer(emp).data)
