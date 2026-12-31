import unicodedata
from django.db.models import Q
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    CountryMaster,
    Department,
    Designation,
    DeveloperConfig,
    DistrictMaster,
    InstitutionMaster,
    LocationMaster,
    MasterItem,
    ProposedInstitution,
    StateMaster,
)


def _ascii_fold(text: str) -> str:
    if not text:
        return ""
    norm = unicodedata.normalize("NFKD", str(text))
    return "".join(ch for ch in norm if not unicodedata.combining(ch)).strip().lower()


class LocationStatsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        latest = LocationMaster.objects.order_by("-last_synced_at").first()
        return Response({
            "countries": CountryMaster.objects.filter(is_active=True).count(),
            "states": StateMaster.objects.filter(is_active=True).count(),
            "districts": DistrictMaster.objects.filter(is_active=True).count(),
            "cities": LocationMaster.objects.filter(is_active=True).count(),
            "source": latest.source if latest else "geonames",
            "source_version": latest.source_version if latest else "",
        })


class CountryListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = CountryMaster.objects.filter(is_active=True)
        search = (request.query_params.get("search") or "").strip()
        if search:
            folded = _ascii_fold(search)
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(code__icontains=search)
                | Q(local_name__icontains=search)
                | Q(search_name__icontains=folded)
            )
        qs = qs.order_by("name")[:100]
        return Response([
            {
                "id": c.id,
                "code": c.code,
                "name": c.name,
                "local_name": c.local_name,
                "has_districts": c.has_districts,
            }
            for c in qs
        ])


class StateListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = StateMaster.objects.filter(is_active=True).select_related("country")
        country_id = request.query_params.get("country_id")
        country_code = (request.query_params.get("country_code") or "").strip().upper()
        if country_id:
            qs = qs.filter(country_id=country_id)
        elif country_code:
            qs = qs.filter(country__code=country_code)
        search = (request.query_params.get("search") or "").strip()
        if search:
            folded = _ascii_fold(search)
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(local_name__icontains=search)
                | Q(code__icontains=search)
                | Q(search_name__icontains=folded)
            )
        qs = qs.order_by("name")[:150]
        return Response([
            {
                "id": s.id,
                "country_id": s.country_id,
                "country_code": s.country.code,
                "code": s.code,
                "full_code": s.full_code,
                "name": s.name,
                "local_name": s.local_name,
                "location_type": s.location_type,
            }
            for s in qs
        ])


class DistrictListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = DistrictMaster.objects.filter(is_active=True).select_related("state", "country")
        state_id = request.query_params.get("state_id")
        country_id = request.query_params.get("country_id")
        if state_id:
            qs = qs.filter(state_id=state_id)
        elif country_id:
            qs = qs.filter(country_id=country_id)
        search = (request.query_params.get("search") or "").strip()
        if search:
            folded = _ascii_fold(search)
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(local_name__icontains=search)
                | Q(search_name__icontains=folded)
            )
        qs = qs.order_by("name")[:150]
        return Response([
            {
                "id": d.id,
                "country_id": d.country_id,
                "state_id": d.state_id,
                "code": d.code,
                "full_code": d.full_code,
                "name": d.name,
                "local_name": d.local_name,
                "location_type": d.location_type,
            }
            for d in qs
        ])


class LocationCityListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = LocationMaster.objects.filter(is_active=True).select_related("district", "state", "country")
        district_id = request.query_params.get("district_id")
        state_id = request.query_params.get("state_id")
        country_id = request.query_params.get("country_id")
        all_states = request.query_params.get("all_states") in ("1", "true", "yes")
        if district_id:
            qs = qs.filter(district_id=district_id)
        elif state_id and not all_states:
            qs = qs.filter(state_id=state_id)
        elif country_id:
            qs = qs.filter(country_id=country_id)

        search = (request.query_params.get("search") or "").strip()
        if search:
            folded = _ascii_fold(search)
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(local_name__icontains=search)
                | Q(search_name__icontains=folded)
            )
        try:
            page = max(1, int(request.query_params.get("page", 1)))
        except ValueError:
            page = 1
        try:
            page_size = min(100, max(10, int(request.query_params.get("page_size", 50))))
        except ValueError:
            page_size = 50

        total = qs.count()
        offset = (page - 1) * page_size
        items = qs.order_by("-population", "name")[offset : offset + page_size]
        return Response({
            "total": total,
            "page": page,
            "page_size": page_size,
            "has_more": (offset + page_size) < total,
            "results": [
                {
                    "id": loc.id,
                    "settlement_code": loc.settlement_code,
                    "name": loc.name,
                    "local_name": loc.local_name,
                    "location_type": loc.location_type,
                    "district_id": loc.district_id,
                    "district_name": loc.district.name if loc.district else "",
                    "state_id": loc.state_id,
                    "state_name": loc.state.name if loc.state else "",
                    "country_id": loc.country_id,
                    "country_name": loc.country.name if loc.country else "",
                }
                for loc in items
            ],
        })


class InstitutionListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        qs = InstitutionMaster.objects.filter(is_active=True)
        search = (request.query_params.get("search") or "").strip()
        itype = (request.query_params.get("type") or "").strip().lower()
        if itype == "university":
            qs = qs.filter(institution_type__iexact="University")
        elif itype == "college":
            qs = qs.exclude(institution_type__iexact="University")
        elif itype:
            qs = qs.filter(institution_type__icontains=itype)
        if search:
            qs = qs.filter(
                Q(official_name__icontains=search)
                | Q(alternate_names__icontains=search)
                | Q(city__icontains=search)
                | Q(state__icontains=search)
            )
        items = qs.order_by("official_name")[:60]
        return Response([
            {
                "id": i.id,
                "institution_id": i.institution_id,
                "official_name": i.official_name,
                "alternate_names": i.alternate_names,
                "institution_type": i.institution_type,
                "is_medical": i.is_medical,
                "ownership_type": i.ownership_type,
                "state": i.state,
                "district": i.district,
                "city": i.city,
                "affiliated_university": i.affiliated_university,
                "location_label": ", ".join(p for p in (i.city, i.state) if p),
            }
            for i in items
        ])


class ProposeInstitutionView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        name = str((request.data or {}).get("proposed_name") or "").strip()[:255]
        if not name:
            return Response({"detail": "Institution name is required."}, status=status.HTTP_400_BAD_REQUEST)
        obj = ProposedInstitution.objects.create(
            proposed_name=name,
            institution_type=str((request.data or {}).get("institution_type") or "Other")[:64],
            city=str((request.data or {}).get("city") or "")[:150],
            state=str((request.data or {}).get("state") or "")[:150],
            country=str((request.data or {}).get("country") or "India")[:120],
            submitted_via=str((request.data or {}).get("submitted_via") or "public_apply")[:40],
        )
        return Response({"id": obj.id, "proposed_name": obj.proposed_name, "status": obj.status}, status=status.HTTP_201_CREATED)


class PublicMasterOptionsView(APIView):
    """Read-only allowlisted masters for the public /apply portal (no internal/employee data)."""
    permission_classes = [AllowAny]

    def get(self, request):
        allowed_cats = ("language", "relationship", "profession", "qualification", "specialization", "medical_council")
        items = MasterItem.objects.filter(is_active=True, category__in=allowed_cats).order_by("category", "display_order", "name")
        grouped: dict[str, list[dict]] = {c: [] for c in allowed_cats}
        for item in items:
            grouped[item.category].append({
                "id": item.id,
                "code": item.code,
                "name": item.name,
                "metadata": item.metadata,
            })
        return Response({
            "departments": [
                {"id": d.id, "name": d.name, "code": d.code}
                for d in Department.objects.filter(is_active=True).order_by("display_order", "name")
            ],
            "designations": [
                {"id": dg.id, "title": dg.title, "code": dg.code}
                for dg in Designation.objects.filter(is_active=True).order_by("display_order", "title")
            ],
            "masters": grouped,
            "public_field_config": DeveloperConfig.get_config("public_apply_field_config") or {
                "required_fields": ["first_name", "mobile", "present_state", "present_city", "highest_qualification", "experience_type"]
            },
        })
