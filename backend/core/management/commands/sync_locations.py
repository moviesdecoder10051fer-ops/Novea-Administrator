import io
import os
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.models import CountryMaster, DistrictMaster, LocationMaster, StateMaster

GEONAMES_BASE = "https://download.geonames.org/export/dump/"


def _fetch_bytes(filename: str, local_dir: Path | None) -> bytes:
    if local_dir:
        candidate = local_dir / filename
        if candidate.exists():
            return candidate.read_bytes()
    url = f"{GEONAMES_BASE}{filename}"
    req = urllib.request.Request(url, headers={"User-Agent": "VMCH-Admin-LocationSync/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read()


class Command(BaseCommand):
    help = "Synchronize Country, State, District, and City/Town/Village masters from genuine GeoNames datasets (or --local-dir)."

    def add_arguments(self, parser):
        parser.add_argument("--country", type=str, default="IN", help="ISO-3166 alpha-2 country code (default: IN).")
        parser.add_argument("--all", action="store_true", help="Import all countries + international cities15000.")
        parser.add_argument("--dry-run", action="store_true", help="Parse and count without writing to the database.")
        parser.add_argument("--update", action="store_true", help="Update existing location names/metadata on conflict.")
        parser.add_argument("--local-dir", type=str, default="", help="Optional local directory containing GeoNames dump files.")

    def handle(self, *args, **options):
        country_filter = (options["country"] or "IN").strip().upper()
        sync_all = bool(options["all"])
        dry_run = bool(options["dry_run"])
        update_existing = bool(options["update"])
        local_dir = Path(options["local_dir"]).expanduser() if options["local_dir"] else None

        now = timezone.now()
        version_tag = f"geonames-{date.today().isoformat()}"

        self.stdout.write(f"Fetching GeoNames datasets (source_version={version_tag}, dry_run={dry_run})...")

        country_bytes = _fetch_bytes("countryInfo.txt", local_dir)
        admin1_bytes = _fetch_bytes("admin1CodesASCII.txt", local_dir)
        admin2_bytes = _fetch_bytes("admin2Codes.txt", local_dir)

        countries_parsed = []
        for line in country_bytes.decode("utf-8", errors="replace").splitlines():
            if not line or line.startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) < 17:
                continue
            iso2 = cols[0].strip().upper()
            iso3 = cols[1].strip().upper()
            name = cols[4].strip()
            gid = int(cols[16]) if cols[16].strip().isdigit() else None
            if iso2 and name:
                countries_parsed.append((iso2, iso3, name, gid))

        target_countries = None if sync_all else {country_filter}

        states_parsed = []
        for line in admin1_bytes.decode("utf-8", errors="replace").splitlines():
            if not line or line.startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) < 4:
                continue
            full_code = cols[0].strip()
            if "." not in full_code:
                continue
            cc, s_code = full_code.split(".", 1)
            cc = cc.upper()
            if target_countries and cc not in target_countries:
                continue
            name = cols[1].strip()
            gid = int(cols[3]) if cols[3].strip().isdigit() else None
            states_parsed.append((cc, s_code, full_code, name, gid))

        districts_parsed = []
        for line in admin2_bytes.decode("utf-8", errors="replace").splitlines():
            if not line or line.startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) < 4:
                continue
            full_code = cols[0].strip()
            parts = full_code.split(".")
            if len(parts) < 3:
                continue
            cc = parts[0].upper()
            if target_countries and cc not in target_countries:
                continue
            state_full = f"{cc}.{parts[1]}"
            d_code = parts[2]
            name = cols[1].strip()
            gid = int(cols[3]) if cols[3].strip().isdigit() else None
            districts_parsed.append((cc, state_full, d_code, full_code, name, gid))

        # Populated places (feature_class == 'P') from <COUNTRY>.zip or cities15000.zip
        places_parsed = []
        zip_targets = [f"{country_filter}.zip"] if not sync_all else ["cities15000.zip", f"{country_filter}.zip"]
        seen_gids = set()
        for zname in zip_targets:
            try:
                zbytes = _fetch_bytes(zname, local_dir)
            except Exception as exc:
                self.stdout.write(self.style.WARNING(f"Skipping {zname}: {exc}"))
                continue
            with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
                txt_names = [n for n in zf.namelist() if n.endswith(".txt") and not n.startswith("readme")]
                for tname in txt_names:
                    with zf.open(tname) as tf:
                        for raw in io.TextIOWrapper(tf, encoding="utf-8", errors="replace"):
                            cols = raw.rstrip("\n").split("\t")
                            if len(cols) < 15:
                                continue
                            fclass = cols[6].strip()
                            fcode = cols[7].strip()
                            if fclass != "P":
                                continue
                            gid = int(cols[0]) if cols[0].strip().isdigit() else None
                            if not gid or gid in seen_gids:
                                continue
                            seen_gids.add(gid)
                            name = cols[1].strip()
                            cc = cols[8].strip().upper()
                            a1 = cols[10].strip()
                            a2 = cols[11].strip()
                            pop = int(cols[14]) if cols[14].strip().isdigit() else 0
                            ltype = "City" if (pop >= 100000 or fcode in ("PPLC", "PPLA", "PPLA2")) else ("Town" if pop >= 10000 else "Village")
                            places_parsed.append((gid, cc, a1, a2, name, ltype, pop))

        self.stdout.write(
            f"Parsed -> Countries: {len(countries_parsed)}, States: {len(states_parsed)}, "
            f"Districts: {len(districts_parsed)}, Cities/Towns/Villages: {len(places_parsed)}"
        )

        if dry_run:
            self.stdout.write(self.style.SUCCESS("Dry run complete; no database changes made."))
            return

        with transaction.atomic():
            country_map: dict[str, CountryMaster] = {c.code: c for c in CountryMaster.objects.all()}
            new_countries = []
            for iso2, iso3, name, gid in countries_parsed:
                if iso2 in country_map:
                    if update_existing:
                        c = country_map[iso2]
                        c.name = name
                        c.iso3 = iso3
                        c.geoname_id = gid
                        c.source = "geonames"
                        c.source_version = version_tag
                        c.last_synced_at = now
                        c.save()
                else:
                    new_countries.append(
                        CountryMaster(
                            code=iso2,
                            iso3=iso3,
                            geoname_id=gid,
                            name=name,
                            source="geonames",
                            source_version=version_tag,
                            is_active=True,
                            last_synced_at=now,
                        )
                    )
            if new_countries:
                CountryMaster.objects.bulk_create(new_countries, ignore_conflicts=True)
            country_map = {c.code: c for c in CountryMaster.objects.all()}

            state_map: dict[str, StateMaster] = {s.full_code: s for s in StateMaster.objects.all()}
            new_states = []
            for cc, s_code, full_code, name, gid in states_parsed:
                c_obj = country_map.get(cc)
                if not c_obj:
                    continue
                ltype = "Union Territory" if cc == "IN" and s_code in ("07", "22", "52", "01", "05", "06", "14", "17") else "State"
                if full_code in state_map:
                    if update_existing:
                        s = state_map[full_code]
                        s.name = name
                        s.geoname_id = gid
                        s.source = "geonames"
                        s.source_version = version_tag
                        s.last_synced_at = now
                        s.save()
                else:
                    new_states.append(
                        StateMaster(
                            country=c_obj,
                            code=s_code,
                            full_code=full_code,
                            geoname_id=gid,
                            name=name,
                            location_type=ltype,
                            source="geonames",
                            source_version=version_tag,
                            is_active=True,
                            last_synced_at=now,
                        )
                    )
            if new_states:
                StateMaster.objects.bulk_create(new_states, ignore_conflicts=True)
            state_map = {s.full_code: s for s in StateMaster.objects.all()}

            dist_map: dict[str, DistrictMaster] = {d.full_code: d for d in DistrictMaster.objects.all()}
            new_dists = []
            for cc, state_full, d_code, full_code, name, gid in districts_parsed:
                c_obj = country_map.get(cc)
                if not c_obj:
                    continue
                s_obj = state_map.get(state_full)
                if full_code in dist_map:
                    if update_existing:
                        d = dist_map[full_code]
                        d.name = name
                        d.state = s_obj
                        d.geoname_id = gid
                        d.source = "geonames"
                        d.source_version = version_tag
                        d.last_synced_at = now
                        d.save()
                else:
                    new_dists.append(
                        DistrictMaster(
                            country=c_obj,
                            state=s_obj,
                            code=d_code,
                            full_code=full_code,
                            geoname_id=gid,
                            name=name,
                            location_type="District",
                            source="geonames",
                            source_version=version_tag,
                            is_active=True,
                            last_synced_at=now,
                        )
                    )
            if new_dists:
                DistrictMaster.objects.bulk_create(new_dists, batch_size=2000, ignore_conflicts=True)
            dist_map = {d.full_code: d for d in DistrictMaster.objects.all()}

            existing_gids = set(
                LocationMaster.objects.exclude(geoname_id__isnull=True).values_list("geoname_id", flat=True)
            )
            new_locs = []
            for gid, cc, a1, a2, name, ltype, pop in places_parsed:
                if gid in existing_gids:
                    continue
                c_obj = country_map.get(cc)
                if not c_obj:
                    continue
                s_obj = state_map.get(f"{cc}.{a1}") if a1 else None
                d_obj = dist_map.get(f"{cc}.{a1}.{a2}") if (a1 and a2) else None
                new_locs.append(
                    LocationMaster(
                        country=c_obj,
                        state=s_obj,
                        district=d_obj,
                        settlement_code=f"geonames:{gid}",
                        geoname_id=gid,
                        name=name,
                        location_type=ltype,
                        population=pop,
                        source="geonames",
                        source_version=version_tag,
                        is_active=True,
                        last_synced_at=now,
                    )
                )
            if new_locs:
                LocationMaster.objects.bulk_create(new_locs, batch_size=5000, ignore_conflicts=True)

        self.stdout.write(
            self.style.SUCCESS(
                f"Sync complete ({version_tag}). Totals -> "
                f"Countries: {CountryMaster.objects.count()}, "
                f"States: {StateMaster.objects.count()}, "
                f"Districts: {DistrictMaster.objects.count()}, "
                f"Locations: {LocationMaster.objects.count()}"
            )
        )
