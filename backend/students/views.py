from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.permissions import CanWriteRecords
from core.audit import log_audit
from .models import PGStudent
from .serializers import PGStudentSerializer

ALLOWED_ORDERING = {
    "student_id",
    "-student_id",
    "registration_number",
    "-registration_number",
    "full_name",
    "-full_name",
    "date_of_joining",
    "-date_of_joining",
    "student_status",
    "-student_status",
    "course__name",
    "-course__name",
    "department__name",
    "-department__name",
    "academic_year__label",
    "-academic_year__label",
    "created_at",
    "-created_at",
}


class PGStudentViewSet(viewsets.ModelViewSet):
    queryset = PGStudent.objects.select_related(
        "academic_year", "course", "department", "created_by", "updated_by"
    ).all()
    serializer_class = PGStudentSerializer
    permission_classes = [CanWriteRecords]

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        if params.get("include_archived") != "true":
            qs = qs.filter(is_archived=False)

        search = (params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(student_id__icontains=search)
                | Q(registration_number__icontains=search)
                | Q(admission_number__icontains=search)
                | Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(contact_number__icontains=search)
                | Q(course__name__icontains=search)
                | Q(department__name__icontains=search)
                | Q(specialization__icontains=search)
            )

        if params.get("registration_number"):
            qs = qs.filter(registration_number__icontains=params["registration_number"].strip())
        if params.get("academic_year"):
            qs = qs.filter(academic_year_id=params["academic_year"])
        if params.get("department"):
            qs = qs.filter(department_id=params["department"])
        if params.get("course"):
            qs = qs.filter(course_id=params["course"])
        if params.get("specialization"):
            qs = qs.filter(specialization__icontains=params["specialization"].strip())
        if params.get("student_status"):
            qs = qs.filter(student_status=params["student_status"])
        if params.get("admission_status"):
            qs = qs.filter(admission_status=params["admission_status"])
        if params.get("joining_from"):
            qs = qs.filter(date_of_joining__gte=params["joining_from"])
        if params.get("joining_to"):
            qs = qs.filter(date_of_joining__lte=params["joining_to"])

        ordering = params.get("ordering")
        if ordering in ALLOWED_ORDERING:
            qs = qs.order_by(ordering)

        return qs

    def perform_create(self, serializer):
        stu = serializer.save(created_by=self.request.user, updated_by=self.request.user)
        log_audit(
            self.request,
            action="STUDENT_CREATED",
            resource_type="PGStudent",
            resource_id=stu.student_id,
            details={"full_name": stu.full_name, "registration_number": stu.registration_number},
        )

    def perform_update(self, serializer):
        stu = serializer.save(updated_by=self.request.user)
        log_audit(
            self.request,
            action="STUDENT_UPDATED",
            resource_type="PGStudent",
            resource_id=stu.student_id,
            details={"full_name": stu.full_name, "status": stu.student_status},
        )

    def perform_destroy(self, instance):
        stu_id = instance.student_id
        name = instance.full_name
        instance.delete()
        log_audit(
            self.request,
            action="STUDENT_DELETED",
            resource_type="PGStudent",
            resource_id=stu_id,
            details={"full_name": name},
        )

    @action(detail=True, methods=["post"], url_path="archive")
    def archive(self, request, pk=None):
        if not request.user.can_archive_records:
            return Response(
                {"detail": "You do not have permission to archive records."},
                status=status.HTTP_403_FORBIDDEN,
            )
        stu = self.get_object()
        stu.is_archived = True
        stu.student_status = PGStudent.StudentStatus.ARCHIVED
        stu.updated_by = request.user
        stu.save(update_fields=["is_archived", "student_status", "updated_by", "updated_at"])
        log_audit(
            request,
            action="STUDENT_ARCHIVED",
            resource_type="PGStudent",
            resource_id=stu.student_id,
            details={"full_name": stu.full_name},
        )
        return Response(PGStudentSerializer(stu).data)
