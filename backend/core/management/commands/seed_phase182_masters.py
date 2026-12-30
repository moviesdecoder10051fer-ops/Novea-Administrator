from django.core.management.base import BaseCommand
from django.db import transaction

from core.models import Department, Designation, MasterItem


LANGUAGES = [
    ("LANG_TA", "Tamil"),
    ("LANG_EN", "English"),
    ("LANG_HI", "Hindi"),
    ("LANG_ML", "Malayalam"),
    ("LANG_TE", "Telugu"),
    ("LANG_KN", "Kannada"),
    ("LANG_UR", "Urdu"),
    ("LANG_BN", "Bengali"),
    ("LANG_MR", "Marathi"),
    ("LANG_GU", "Gujarati"),
    ("LANG_PA", "Punjabi"),
    ("LANG_OR", "Odia"),
    ("LANG_AS", "Assamese"),
    ("LANG_SA", "Sanskrit"),
    ("LANG_FR", "French"),
]

RELATIONSHIPS = [
    ("REL_FATHER", "Father"),
    ("REL_MOTHER", "Mother"),
    ("REL_HUSBAND", "Husband"),
    ("REL_WIFE", "Wife"),
    ("REL_SON", "Son"),
    ("REL_DAUGHTER", "Daughter"),
    ("REL_BROTHER", "Brother"),
    ("REL_SISTER", "Sister"),
    ("REL_GRANDFATHER", "Grandfather"),
    ("REL_GRANDMOTHER", "Grandmother"),
    ("REL_LEGAL_GUARDIAN", "Legal Guardian"),
    ("REL_RELATIVE", "Relative"),
    ("REL_FRIEND", "Friend"),
    ("REL_OTHER", "Other"),
]

PROFESSIONS = [
    ("PROF_MED", "Medical Practitioner"),
    ("PROF_FACULTY", "Teaching Faculty"),
    ("PROF_SR", "Senior Resident"),
    ("PROF_JR", "Junior Resident"),
    ("PROF_TUTOR", "Tutor"),
    ("PROF_DEMO", "Demonstrator"),
    ("PROF_NURSING", "Nursing"),
    ("PROF_ALLIED", "Allied Health Professional"),
    ("PROF_ADMIN", "Administrative Staff"),
    ("PROF_TECH", "Technical Staff"),
    ("PROF_OTHER", "Other"),
]

QUALIFICATIONS = [
    ("QUAL_MBBS", "MBBS"),
    ("QUAL_MD", "MD"),
    ("QUAL_MS", "MS"),
    ("QUAL_DNB", "DNB"),
    ("QUAL_DRNB", "DrNB"),
    ("QUAL_DM", "DM"),
    ("QUAL_MCH", "MCh"),
    ("QUAL_MSC", "MSc"),
    ("QUAL_PHD", "PhD"),
    ("QUAL_BDS", "BDS"),
    ("QUAL_MDS", "MDS"),
    ("QUAL_BSC_N", "BSc Nursing"),
    ("QUAL_MSC_N", "MSc Nursing"),
]

SPECIALISATIONS = [
    ("SPEC_ANAT", "Anatomy", ["MD", "MS", "MSc", "PhD", "DNB"]),
    ("SPEC_PHYS", "Physiology", ["MD", "MSc", "PhD", "DNB"]),
    ("SPEC_BIOCHEM", "Biochemistry", ["MD", "MSc", "PhD", "DNB"]),
    ("SPEC_PATH", "Pathology", ["MD", "DNB", "PhD"]),
    ("SPEC_MICRO", "Microbiology", ["MD", "MSc", "PhD", "DNB"]),
    ("SPEC_PHARM", "Pharmacology", ["MD", "MSc", "PhD", "DNB"]),
    ("SPEC_FORENSIC", "Forensic Medicine", ["MD", "DNB"]),
    ("SPEC_COMM", "Community Medicine", ["MD", "DNB"]),
    ("SPEC_GEN_MED", "General Medicine", ["MD", "DNB", "DM", "DrNB"]),
    ("SPEC_GEN_SURG", "General Surgery", ["MS", "DNB", "MCh", "DrNB"]),
    ("SPEC_OBG", "Obstetrics and Gynaecology", ["MD", "MS", "DNB"]),
    ("SPEC_PAED", "Paediatrics", ["MD", "DNB", "DM", "DrNB"]),
    ("SPEC_ORTHO", "Orthopaedics", ["MS", "DNB"]),
    ("SPEC_OPHTH", "Ophthalmology", ["MS", "DNB"]),
    ("SPEC_ENT", "ENT", ["MS", "DNB"]),
    ("SPEC_ANAES", "Anaesthesiology", ["MD", "DNB"]),
    ("SPEC_RADIO", "Radiodiagnosis", ["MD", "DNB"]),
    ("SPEC_DERM", "Dermatology", ["MD", "DNB"]),
    ("SPEC_PSYCH", "Psychiatry", ["MD", "DNB"]),
    ("SPEC_RESP", "Respiratory Medicine", ["MD", "DNB"]),
    ("SPEC_EMERG", "Emergency Medicine", ["MD", "DNB"]),
]

MEDICAL_COUNCILS = [
    ("MC_NMC", "National Medical Commission (NMC)"),
    ("MC_TNMC", "Tamil Nadu Medical Council"),
    ("MC_PMC", "Puducherry Medical Council"),
    ("MC_MCI", "Medical Council of India (Legacy)"),
    ("MC_KMC_KL", "Kerala Medical Council"),
    ("MC_KMC_KA", "Karnataka Medical Council"),
    ("MC_APMC", "Andhra Pradesh Medical Council"),
    ("MC_TSMC", "Telangana State Medical Council"),
    ("MC_MMC", "Maharashtra Medical Council"),
    ("MC_DMC", "Delhi Medical Council"),
    ("MC_INC", "Indian Nursing Council"),
    ("MC_DCI", "Dental Council of India"),
]

INSTITUTIONS = [
    ("INST_VMMCH", "VMMCH", "Vinayaka Mission's Medical College & Hospital, Karaikal"),
    ("INST_GH", "GH Hospital", "Government General Hospital"),
]

DESIGNATIONS = [
    ("JR", "Junior Resident", 10),
    ("SR", "Senior Resident", 20),
    ("TUTOR", "Tutor", 30),
    ("DEMO", "Demonstrator", 35),
    ("ASST_PROF", "Assistant Professor", 40),
    ("ASSOC_PROF", "Associate Professor", 50),
    ("PROF", "Professor", 60),
    ("PROF_HOD", "Professor & HOD", 70),
]

DEPARTMENTS = [
    ("OBG", "Obstetrics and Gynaecology"),
]


def _upsert_master_item(category: str, code: str, name: str, order: int, description: str = "", metadata: dict | None = None):
    obj = MasterItem.objects.filter(category=category, name__iexact=name).first()
    if obj:
        changed = False
        if metadata and not obj.metadata:
            obj.metadata = metadata
            changed = True
        if description and not obj.description:
            obj.description = description
            changed = True
        if changed:
            obj.save()
        return obj, False
    obj, created = MasterItem.objects.get_or_create(
        category=category,
        code=code,
        defaults={
            "name": name,
            "description": description,
            "display_order": order,
            "is_active": True,
            "metadata": metadata or {},
        },
    )
    return obj, created


class Command(BaseCommand):
    help = "Seed Phase 1.8.2 master dropdown options (Language, Relationship, Profession, Qualification, Specialisation, Medical Council, Institution, Designation)."

    @transaction.atomic
    def handle(self, *args, **options):
        created_count = 0

        for idx, (code, name) in enumerate(LANGUAGES, start=1):
            _, c = _upsert_master_item(MasterItem.Category.LANGUAGE, code, name, idx * 10)
            created_count += int(c)

        for idx, (code, name) in enumerate(RELATIONSHIPS, start=1):
            _, c = _upsert_master_item(MasterItem.Category.RELATIONSHIP, code, name, idx * 10)
            created_count += int(c)

        for idx, (code, name) in enumerate(PROFESSIONS, start=1):
            _, c = _upsert_master_item(MasterItem.Category.PROFESSION, code, name, idx * 10)
            created_count += int(c)

        for idx, (code, name) in enumerate(QUALIFICATIONS, start=1):
            _, c = _upsert_master_item(MasterItem.Category.QUALIFICATION, code, name, idx * 10)
            created_count += int(c)

        for idx, (code, name, quals) in enumerate(SPECIALISATIONS, start=1):
            _, c = _upsert_master_item(
                MasterItem.Category.SPECIALIZATION,
                code,
                name,
                idx * 10,
                metadata={"qualifications": quals},
            )
            created_count += int(c)

        for idx, (code, name) in enumerate(MEDICAL_COUNCILS, start=1):
            _, c = _upsert_master_item(MasterItem.Category.MEDICAL_COUNCIL, code, name, idx * 10)
            created_count += int(c)

        for idx, (code, name, desc) in enumerate(INSTITUTIONS, start=1):
            _, c = _upsert_master_item(MasterItem.Category.INSTITUTION, code, name, idx * 10, description=desc)
            created_count += int(c)

        for code, title, order in DESIGNATIONS:
            if not Designation.objects.filter(title__iexact=title).exists():
                Designation.objects.get_or_create(
                    code=code,
                    defaults={"title": title, "display_order": order, "is_active": True},
                )
                created_count += 1

        for code, name in DEPARTMENTS:
            if not Department.objects.filter(name__iexact=name).exists():
                Department.objects.get_or_create(
                    code=code,
                    defaults={"name": name, "display_order": 50, "is_active": True},
                )
                created_count += 1

        self.stdout.write(self.style.SUCCESS(f"Phase 1.8.2 masters ensured. Newly created: {created_count}"))
