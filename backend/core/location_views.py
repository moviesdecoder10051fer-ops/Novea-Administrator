from django.db.models import Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import CountryMaster, DistrictMaster, LocationMaster, StateMaster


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
            qs = qs.filter(Q(name__icontains=search) | Q(code__icontains=search) | Q(local_name__icontains=search))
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
            qs = qs.filter(Q(name__icontains=search) | Q(local_name__icontains=search) | Q(code__icontains=search))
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
            qs = qs.filter(Q(name__icontains=search) | Q(local_name__icontains=search))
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
        if district_id:
            qs = qs.filter(district_id=district_id)
        elif state_id:
            qs = qs.filter(state_id=state_id)
        elif country_id:
            qs = qs.filter(country_id=country_id)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(local_name__icontains=search))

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
