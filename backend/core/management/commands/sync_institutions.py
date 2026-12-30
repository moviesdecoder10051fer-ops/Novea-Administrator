import csv
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction
from openpyxl import load_workbook

from core.models import InstitutionMaster

CURATED_INSTITUTIONS = [
    # Medical Colleges & Teaching Hospitals (Puducherry, Tamil Nadu & National)
    ("NMC-PY-001", "Vinayaka Mission's Medical College & Hospital, Karaikal", "VMMCH", "Medical College", True, "Private", "India", "Puducherry", "Karaikal", "Karaikal", "Vinayaka Mission's Research Foundation (Deemed to be University)", "NMC-DIR", "https://www.nmc.org.in/information-desk/for-students-to-study-in-india/list-of-college-teaching-mbbs/"),
    ("NMC-PY-002", "Jawaharlal Institute of Postgraduate Medical Education and Research (JIPMER)", "JIPMER", "Medical College", True, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "JIPMER (Institute of National Importance)", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-PY-003", "Indira Gandhi Medical College and Research Institute", "IGMCRI", "Medical College", True, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-PY-004", "Pondicherry Institute of Medical Sciences", "PIMS", "Medical College", True, "Private", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-PY-005", "Mahatma Gandhi Medical College and Research Institute", "MGMCRI", "Medical College", True, "Private", "India", "Puducherry", "Puducherry", "Puducherry", "Sri Balaji Vidyapeeth (Deemed to be University)", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-PY-006", "Sri Manakula Vinayagar Medical College and Hospital", "SMVMCH", "Medical College", True, "Private", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-PY-007", "Sri Venkateshwaraa Medical College Hospital and Research Centre", "SVMCHRC", "Medical College", True, "Private", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-001", "Madras Medical College", "MMC Chennai", "Medical College", True, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-002", "Stanley Medical College", "SMC Chennai", "Medical College", True, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-003", "Kilpauk Medical College", "KMC Chennai", "Medical College", True, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-004", "Christian Medical College, Vellore", "CMC Vellore", "Medical College", True, "Private", "India", "Tamil Nadu", "Vellore", "Vellore", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-005", "Madurai Medical College", "MMC Madurai", "Medical College", True, "Government", "India", "Tamil Nadu", "Madurai", "Madurai", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-006", "Coimbatore Medical College", "CMC Coimbatore", "Medical College", True, "Government", "India", "Tamil Nadu", "Coimbatore", "Coimbatore", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-007", "Thanjavur Medical College", "TMC Thanjavur", "Medical College", True, "Government", "India", "Tamil Nadu", "Thanjavur", "Thanjavur", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-008", "Chengalpattu Medical College", "CMC Chengalpattu", "Medical College", True, "Government", "India", "Tamil Nadu", "Chengalpattu", "Chengalpattu", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-009", "Tirunelveli Medical College", "TVMC", "Medical College", True, "Government", "India", "Tamil Nadu", "Tirunelveli", "Tirunelveli", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-010", "Government Mohan Kumaramangalam Medical College, Salem", "GMKMC Salem", "Medical College", True, "Government", "India", "Tamil Nadu", "Salem", "Salem", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-011", "K.A.P. Viswanatham Government Medical College, Tiruchirappalli", "KAPVGMC", "Medical College", True, "Government", "India", "Tamil Nadu", "Tiruchirappalli", "Tiruchirappalli", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-012", "Government Medical College, Nagapattinam", "GMC Nagapattinam", "Medical College", True, "Government", "India", "Tamil Nadu", "Nagapattinam", "Nagapattinam", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-013", "All India Institute of Medical Sciences, Madurai", "AIIMS Madurai", "Medical College", True, "Government", "India", "Tamil Nadu", "Madurai", "Madurai", "AIIMS (Institute of National Importance)", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-014", "Sri Ramachandra Medical College and Research Institute", "SRMC", "Medical College", True, "Private", "India", "Tamil Nadu", "Chennai", "Chennai", "Sri Ramachandra Institute of Higher Education and Research", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-TN-015", "PSG Institute of Medical Sciences and Research", "PSGIMS&R", "Medical College", True, "Private", "India", "Tamil Nadu", "Coimbatore", "Coimbatore", "The Tamil Nadu Dr. M.G.R. Medical University", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-DL-001", "All India Institute of Medical Sciences, New Delhi", "AIIMS New Delhi", "Medical College", True, "Government", "India", "Delhi", "New Delhi", "New Delhi", "AIIMS (Institute of National Importance)", "NMC-DIR", "https://www.nmc.org.in/"),
    ("NMC-CH-001", "Postgraduate Institute of Medical Education and Research (PGIMER)", "PGIMER Chandigarh", "Medical College", True, "Government", "India", "Chandigarh", "Chandigarh", "Chandigarh", "PGIMER (Institute of National Importance)", "NMC-DIR", "https://www.nmc.org.in/"),
    # Hospitals
    ("HOSP-PY-001", "Government General Hospital, Karaikal", "GH Hospital", "Government Hospital", True, "Government", "India", "Puducherry", "Karaikal", "Karaikal", "", "HFR-IN", "https://facility.abdm.gov.in/"),
    ("HOSP-PY-002", "Indira Gandhi Government General Hospital & Postgraduate Institute", "IGGGH&PGI", "Government Hospital", True, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "", "HFR-IN", "https://facility.abdm.gov.in/"),
    ("HOSP-TN-001", "Government District Headquarters Hospital, Nagapattinam", "GH Nagapattinam", "Government Hospital", True, "Government", "India", "Tamil Nadu", "Nagapattinam", "Nagapattinam", "", "HFR-IN", "https://facility.abdm.gov.in/"),
    # Universities
    ("UGC-TN-001", "The Tamil Nadu Dr. M.G.R. Medical University", "TNMGRMU", "University", True, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-002", "Vinayaka Mission's Research Foundation (Deemed to be University)", "VMRF", "University", True, "Private", "India", "Tamil Nadu", "Salem", "Salem", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-PY-001", "Pondicherry University", "PU", "University", False, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-PY-002", "Sri Balaji Vidyapeeth (Deemed to be University)", "SBV", "University", True, "Private", "India", "Puducherry", "Puducherry", "Puducherry", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-003", "Sri Ramachandra Institute of Higher Education and Research", "SRIHER", "University", True, "Private", "India", "Tamil Nadu", "Chennai", "Chennai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-004", "University of Madras", "UNOM", "University", False, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-005", "Anna University", "AU Chennai", "University", False, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-006", "Annamalai University", "Annamalai Univ", "University", False, "Government", "India", "Tamil Nadu", "Cuddalore", "Chidambaram", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-007", "Bharathidasan University", "BDU", "University", False, "Government", "India", "Tamil Nadu", "Tiruchirappalli", "Tiruchirappalli", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-008", "Madurai Kamaraj University", "MKU", "University", False, "Government", "India", "Tamil Nadu", "Madurai", "Madurai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    ("UGC-TN-009", "The Tamil Nadu Dr. Ambedkar Law University", "TNDALU", "University", False, "Government", "India", "Tamil Nadu", "Chennai", "Chennai", "", "UGC-DIR", "https://www.ugc.gov.in/"),
    # Dental / Nursing / Allied Health
    ("DCI-PY-001", "Mahatma Gandhi Postgraduate Institute of Dental Sciences", "MGPGIDS", "Dental College", True, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "DCI-DIR", "https://dciindia.gov.in/"),
    ("INC-PY-001", "Vinayaka Mission's College of Nursing, Karaikal", "VMCON Karaikal", "Nursing College", True, "Private", "India", "Puducherry", "Karaikal", "Karaikal", "Vinayaka Mission's Research Foundation (Deemed to be University)", "INC-DIR", "https://www.indiannursingcouncil.org/"),
    ("INC-PY-002", "Mother Theresa Post Graduate and Research Institute of Health Sciences", "MTPG&RIHS", "Allied Health", True, "Government", "India", "Puducherry", "Puducherry", "Puducherry", "Pondicherry University", "AISHE-DIR", "https://aishe.gov.in/"),
]


class Command(BaseCommand):
    help = "Populate InstitutionMaster directory (Medical Colleges, Universities, Hospitals, Dental/Nursing/Allied) and optionally import from CSV/XLSX."

    def add_arguments(self, parser):
        parser.add_argument("--file", type=str, default="", help="Optional CSV or XLSX file with institutional records.")

    @transaction.atomic
    def handle(self, *args, **options):
        created = 0
        for row in CURATED_INSTITUTIONS:
            inst_id, name, alt, itype, is_med, own, country, state, dist, city, univ, src_id, src_url = row
            _, c = InstitutionMaster.objects.update_or_create(
                institution_id=inst_id,
                defaults={
                    "official_name": name,
                    "alternate_names": alt,
                    "institution_type": itype,
                    "is_medical": is_med,
                    "ownership_type": own,
                    "country": country,
                    "state": state,
                    "district": dist,
                    "city": city,
                    "affiliated_university": univ,
                    "source_identifier": src_id,
                    "source_url": src_url,
                    "is_active": True,
                },
            )
            created += int(c)

        file_path = options.get("file") or ""
        if file_path:
            p = Path(file_path).expanduser()
            if p.suffix.lower() == ".csv":
                with p.open("r", encoding="utf-8-sig") as f:
                    for idx, r in enumerate(csv.DictReader(f), start=1):
                        iid = (r.get("institution_id") or f"CSV-INST-{idx}").strip()
                        oname = (r.get("official_name") or r.get("name") or "").strip()
                        if not oname:
                            continue
                        _, c = InstitutionMaster.objects.update_or_create(
                            institution_id=iid,
                            defaults={
                                "official_name": oname,
                                "institution_type": (r.get("institution_type") or "Other").strip(),
                                "state": (r.get("state") or "").strip(),
                                "city": (r.get("city") or "").strip(),
                                "affiliated_university": (r.get("affiliated_university") or "").strip(),
                                "source_identifier": "CSV-IMPORT",
                                "is_active": True,
                            },
                        )
                        created += int(c)
            elif p.suffix.lower() == ".xlsx":
                wb = load_workbook(p, read_only=True, data_only=True)
                ws = wb.active
                rows = list(ws.iter_rows(values_only=True))
                if rows:
                    headers = [str(h or "").strip().lower() for h in rows[0]]
                    for idx, vals in enumerate(rows[1:], start=1):
                        r = dict(zip(headers, vals))
                        oname = str(r.get("official_name") or r.get("name") or "").strip()
                        if not oname:
                            continue
                        iid = str(r.get("institution_id") or f"XLSX-INST-{idx}").strip()
                        _, c = InstitutionMaster.objects.update_or_create(
                            institution_id=iid,
                            defaults={
                                "official_name": oname,
                                "institution_type": str(r.get("institution_type") or "Other").strip(),
                                "state": str(r.get("state") or "").strip(),
                                "city": str(r.get("city") or "").strip(),
                                "affiliated_university": str(r.get("affiliated_university") or "").strip(),
                                "source_identifier": "XLSX-IMPORT",
                                "is_active": True,
                            },
                        )
                        created += int(c)

        self.stdout.write(
            self.style.SUCCESS(
                f"Institution directory synced. Newly created: {created}, Total active: {InstitutionMaster.objects.filter(is_active=True).count()}"
            )
        )
