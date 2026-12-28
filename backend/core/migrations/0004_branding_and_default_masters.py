from django.db import migrations


DEFAULT_MASTER_ITEMS = [
    # 03. Qualification
    ("qualification", "MBBS", "MBBS", 1),
    ("qualification", "MD", "MD", 2),
    ("qualification", "MS", "MS", 3),
    ("qualification", "DNB", "DNB", 4),
    ("qualification", "DM", "DM", 5),
    ("qualification", "MCH", "MCh", 6),
    ("qualification", "MSC", "M.Sc.", 7),
    ("qualification", "PHD", "Ph.D.", 8),
    ("qualification", "BSC", "B.Sc.", 9),
    ("qualification", "GRAD", "Graduate / Other", 10),
    # 04. Specialization
    ("specialization", "GEN_MED", "General Medicine", 1),
    ("specialization", "GEN_SURG", "General Surgery", 2),
    ("specialization", "PATH", "Pathology", 3),
    ("specialization", "ANAT", "Anatomy", 4),
    ("specialization", "PHYS", "Physiology", 5),
    ("specialization", "BIOC", "Biochemistry", 6),
    # 05. Employee Category
    ("employee_category", "Teaching", "Teaching", 1),
    ("employee_category", "Non-Teaching", "Non-Teaching", 2),
    ("employee_category", "Technical", "Technical", 3),
    ("employee_category", "Administrative", "Administrative", 4),
    ("employee_category", "Support", "Support", 5),
    # 06. Teaching / Non-Teaching Category
    ("teaching_category", "TEACHING", "Teaching Faculty", 1),
    ("teaching_category", "NON_TEACHING", "Non-Teaching Staff", 2),
    # 07. Employment Type
    ("employment_type", "Permanent", "Permanent", 1),
    ("employment_type", "Contractual", "Contractual", 2),
    ("employment_type", "Visiting", "Visiting", 3),
    ("employment_type", "Probation", "Probation", 4),
    ("employment_type", "Temporary", "Temporary", 5),
    # 08. Appointment Type
    ("appointment_type", "Regular", "Regular", 1),
    ("appointment_type", "Contractual", "Contractual", 2),
    ("appointment_type", "Ad-hoc", "Ad-hoc", 3),
    # 11. Batch
    ("batch", "2024", "2024 Batch", 1),
    ("batch", "2025", "2025 Batch", 2),
    ("batch", "2026", "2026 Batch", 3),
    # 12. University
    ("university", "VMRF", "Vinayaka Mission's Research Foundation (DU)", 1),
    ("university", "PONDY", "Pondicherry University", 2),
    ("university", "TNMGRMU", "The Tamil Nadu Dr. M.G.R. Medical University", 3),
    # 13. Medical Council
    ("medical_council", "NMC", "National Medical Commission (NMC)", 1),
    ("medical_council", "TNMC", "Tamil Nadu Medical Council", 2),
    ("medical_council", "PMC", "Puducherry Medical Council", 3),
    # 14. Registration Type
    ("registration_type", "UG", "UG Registration", 1),
    ("registration_type", "PG", "PG Additional Qualification Registration", 2),
    ("registration_type", "TEMP", "Temporary / Provisional Registration", 3),
    # 15. Document Type
    ("document_type", "PHOTO", "Passport Photograph", 1),
    ("document_type", "RESUME", "Resume / CV", 2),
    ("document_type", "DEGREE", "Degree Certificate", 3),
    ("document_type", "REG", "Medical Registration Certificate", 4),
    ("document_type", "EXP", "Experience / Relieving Certificate", 5),
    ("document_type", "APPT", "Appointment Order", 6),
    ("document_type", "JOIN", "Joining Report", 7),
    ("document_type", "PAN_AADHAAR", "PAN / Aadhaar Copy", 8),
    # 16. Experience Category
    ("experience_category", "TEACHING", "Teaching Experience", 1),
    ("experience_category", "CLINICAL", "Clinical Experience", 2),
    ("experience_category", "ADMIN", "Administrative Experience", 3),
    ("experience_category", "RESEARCH", "Research Experience", 4),
    # 17. Institution
    ("institution", "VMCH", "VMCH", 1),
    # 18. Recruitment Job Category
    ("recruitment_job_category", "FACULTY", "Medical Faculty", 1),
    ("recruitment_job_category", "SR_TUTOR", "Senior Resident / Tutor", 2),
    ("recruitment_job_category", "ADMIN", "Administrative & Support", 3),
    ("recruitment_job_category", "TECH", "Paramedical & Technical", 4),
    # 19. Interview Type
    ("interview_type", "IN_PERSON", "In-Person", 1),
    ("interview_type", "ONLINE", "Video / Online", 2),
    ("interview_type", "DEMO", "Teaching Demonstration", 3),
    # 20. Interview Panel
    ("interview_panel", "PANEL_A", "Academic & Dean Selection Panel", 1),
    ("interview_panel", "PANEL_B", "Departmental HOD Review Panel", 2),
]

DEFAULT_CONFIGS = [
    (
        "employee_id_config",
        "Employee ID Configuration",
        "Controls automatic Employee ID prefix, zero-padding, separator, and auto-generation.",
        {"prefix": "EMP", "padding": 4, "separator": "", "auto_generate": True},
    ),
    (
        "application_id_config",
        "Application ID Configuration",
        "Controls automatic Application Reference Number prefix, padding, and year format.",
        {"prefix": "VMCH-APP", "padding": 4, "include_year": True},
    ),
    (
        "form_field_config",
        "Form Field Configuration",
        "Configure which optional Employee fields are required during creation.",
        {
            "employee_required_fields": [
                "full_name",
                "date_of_birth",
                "department",
                "designation",
                "date_of_joining",
            ],
            "configurable_optional_fields": [
                "gender",
                "contact_number",
                "email",
                "address",
                "qualification",
                "employee_category",
                "employment_type",
            ],
        },
    ),
    (
        "recruitment_config",
        "Recruitment Configuration",
        "Controls public recruitment portal URL, retention days, and public apply availability.",
        {
            "application_base_url": "https://vmch.vercel.app/apply",
            "applicant_retention_days": 365,
            "public_apply_enabled": True,
        },
    ),
    (
        "report_config",
        "Report Configuration",
        "Controls default A4 report header, footer, orientation, and signatory labels.",
        {
            "default_paper_size": "A4",
            "default_orientation": "portrait",
            "include_logo": True,
        },
    ),
]


def apply_branding_and_seed_masters(apps, schema_editor):
    InstitutionSettings = apps.get_model("core", "InstitutionSettings")
    MasterItem = apps.get_model("core", "MasterItem")
    DeveloperConfig = apps.get_model("core", "DeveloperConfig")

    for inst in InstitutionSettings.objects.all():
        changed_fields = []
        if inst.institution_name in (
            "Vanguard Medical College & Hospital (Placeholder)",
            "Vinayaka Missions Medical College and Hospital - Karaikal",
            "",
        ):
            inst.institution_name = "VMCH"
            changed_fields.append("institution_name")
        if (
            not inst.developer_info
            or "Placeholder" in inst.developer_info
            or "CSVS" in inst.developer_info.upper()
            or "Internal Systems Engineering" in inst.developer_info
        ):
            inst.developer_info = "NOVEA — Developed by Martin"
            changed_fields.append("developer_info")
        if inst.app_version in ("1.0.0-phase1", ""):
            inst.app_version = "1.5.0"
            changed_fields.append("app_version")
        if changed_fields:
            inst.save(update_fields=changed_fields)

    for category, code, name, order in DEFAULT_MASTER_ITEMS:
        MasterItem.objects.get_or_create(
            category=category,
            code=code,
            defaults={"name": name, "display_order": order, "is_active": True},
        )

    for key, display_name, description, config in DEFAULT_CONFIGS:
        DeveloperConfig.objects.get_or_create(
            key=key,
            defaults={
                "display_name": display_name,
                "description": description,
                "config": config,
                "is_active": True,
            },
        )


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0003_alter_academicyear_options_alter_course_options_and_more"),
    ]

    operations = [
        migrations.RunPython(apply_branding_and_seed_masters, noop_reverse),
    ]
