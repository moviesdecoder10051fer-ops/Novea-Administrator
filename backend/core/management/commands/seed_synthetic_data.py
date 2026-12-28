import random
from datetime import date, timedelta
from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import User
from core.models import (
    AcademicYear,
    AutoTriggerConfig,
    Course,
    Department,
    Designation,
    InstitutionSettings,
    ReportSettings,
)
from employees.models import Employee
from reports.models import DocumentTemplate
from students.models import PGStudent


class Command(BaseCommand):
    help = "Seed synthetic non-personal data for development and performance testing."

    def add_arguments(self, parser):
        parser.add_argument("--employees", type=int, default=25)
        parser.add_argument("--students", type=int, default=25)

    @transaction.atomic
    def handle(self, *args, **options):
        emp_count = options["employees"]
        stu_count = options["students"]

        # Users
        users_spec = [
            ("admin", "admin@demo.local", "System Administrator (Demo)", User.Role.ADMINISTRATOR, "Admin@12345", True),
            ("operator", "operator@demo.local", "Admin Operator (Demo)", User.Role.DATA_ENTRY_OPERATOR, "Operator@123", False),
            ("viewer", "viewer@demo.local", "Audit Viewer (Demo)", User.Role.VIEWER, "Viewer@12345", False),
        ]
        admin_user = None
        for uname, email, fname, role, pwd, is_super in users_spec:
            user, created = User.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "full_name": fname,
                    "role": role,
                    "is_staff": is_super,
                    "is_superuser": is_super,
                    "can_manage_developer_masters": is_super,
                },
            )
            if created:
                user.set_password(pwd)
                user.save()
            if uname == "admin":
                admin_user = user

        # Departments
        dept_specs = [
            ("General Medicine", "MED"),
            ("General Surgery", "SURG"),
            ("Pathology", "PATH"),
            ("Biochemistry", "BIOC"),
            ("Anatomy", "ANAT"),
            ("Physiology", "PHYS"),
            ("Administration", "ADMIN"),
            ("Information Systems", "IT"),
        ]
        depts = []
        for name, code in dept_specs:
            d, _ = Department.objects.get_or_create(code=code, defaults={"name": name})
            depts.append(d)

        # Designations
        desig_specs = [
            ("Professor", "PROF"),
            ("Associate Professor", "ASSOC"),
            ("Assistant Professor", "ASST"),
            ("Senior Resident", "SR"),
            ("Administrative Officer", "AO"),
            ("Office Assistant", "OA"),
            ("Technical Officer", "TO"),
        ]
        desigs = []
        for title, code in desig_specs:
            dg, _ = Designation.objects.get_or_create(code=code, defaults={"title": title})
            desigs.append(dg)

        # Courses
        course_specs = [
            ("MD General Medicine", "MD-MED", depts[0], 3),
            ("MS General Surgery", "MS-SURG", depts[1], 3),
            ("MD Pathology", "MD-PATH", depts[2], 3),
            ("MD Biochemistry", "MD-BIOC", depts[3], 3),
            ("MD Anatomy", "MD-ANAT", depts[4], 3),
        ]
        courses = []
        for name, code, dept, dur in course_specs:
            c, _ = Course.objects.get_or_create(
                code=code, defaults={"name": name, "department": dept, "duration_years": dur}
            )
            courses.append(c)

        # Academic Years
        ay_specs = [
            ("2023-2024", date(2023, 6, 1), date(2024, 5, 31), False),
            ("2024-2025", date(2024, 6, 1), date(2025, 5, 31), False),
            ("2025-2026", date(2025, 6, 1), date(2026, 5, 31), True),
        ]
        ays = []
        for label, s_d, e_d, curr in ay_specs:
            ay, _ = AcademicYear.objects.get_or_create(
                label=label, defaults={"start_date": s_d, "end_date": e_d, "is_current": curr}
            )
            ays.append(ay)

        InstitutionSettings.get_solo()
        ReportSettings.get_solo()
        AutoTriggerConfig.get_solo()

        # Reusable Document Templates (Phase 2 ready)
        templates = [
            ("PG Student Joining Form", "joining_form", "students", ["student_id", "registration_number", "full_name", "course_name", "academic_year_label", "date_of_joining"]),
            ("PG Bonafide Certificate", "certificate", "students", ["student_id", "registration_number", "full_name", "course_name", "academic_year_label"]),
            ("PG Academic Mark Sheet", "mark_sheet", "students", ["student_id", "registration_number", "full_name", "course_name", "specialization"]),
        ]
        for name, t_type, mod, fields in templates:
            DocumentTemplate.objects.get_or_create(
                name=name,
                defaults={
                    "template_type": t_type,
                    "module": mod,
                    "description": f"Placeholder template awaiting approved institutional layout for {name}.",
                    "placeholders": fields,
                    "is_approved": False,
                },
            )

        # Synthetic Employees
        first_names = ["Aarav", "Meera", "Karthik", "Divya", "Rohan", "Ananya", "Vikram", "Sneha", "Nikhil", "Priya"]
        last_names = ["Nair", "Sharma", "Iyer", "Reddy", "Menon", "Patel", "Rao", "Verma", "Pillai", "Kulkarni"]
        statuses = ["Active", "Active", "Active", "Active", "Inactive", "On Leave"]
        categories = ["Teaching", "Non-Teaching", "Administrative", "Technical"]
        emp_types = ["Permanent", "Contractual", "Probation"]
        genders = ["Male", "Female", "Other"]

        existing_emp = Employee.objects.count()
        new_emps = []
        for i in range(existing_emp + 1, existing_emp + emp_count + 1):
            emp_id = f"EMP-2025-{i:04d}"
            if Employee.objects.filter(employee_id=emp_id).exists():
                continue
            fn = f"{random.choice(first_names)} {random.choice(last_names)} {i}"
            doj = date(2025, 1, 1) + timedelta(days=random.randint(0, 340))
            dob = date(1975, 1, 1) + timedelta(days=random.randint(0, 8000))
            new_emps.append(
                Employee(
                    employee_id=emp_id,
                    full_name=fn,
                    date_of_birth=dob,
                    gender=random.choice(genders),
                    contact_number=f"090000{i:04d}"[:10],
                    email=f"emp.{i:04d}@synthetic.demo.local",
                    address=f"Block {i % 12 + 1}, Staff Quarters, Demo Campus",
                    department=random.choice(depts),
                    designation=random.choice(desigs),
                    employee_category=random.choice(categories),
                    date_of_joining=doj,
                    employment_type=random.choice(emp_types),
                    employment_status=random.choice(statuses),
                    qualification=random.choice(["MD", "MS", "M.Sc", "Ph.D", "MBA", "B.Tech"]),
                    experience_years=round(random.uniform(1.0, 20.0), 1),
                    remarks="Synthetic test record",
                    created_by=admin_user,
                    updated_by=admin_user,
                )
            )
        if new_emps:
            Employee.objects.bulk_create(new_emps, batch_size=500)

        # Synthetic PG Students
        existing_stu = PGStudent.objects.count()
        new_stus = []
        specs = ["Cardiology Track", "Neurology Track", "Clinical Hematology", "Laparoscopic Surgery", "Molecular Diagnostics"]
        stu_statuses = ["Active", "Active", "Active", "Completed", "On Leave"]
        adm_statuses = ["Confirmed", "Confirmed", "Provisional"]
        for i in range(existing_stu + 1, existing_stu + stu_count + 1):
            stu_id = f"PG-2025-{i:04d}"
            if PGStudent.objects.filter(student_id=stu_id).exists():
                continue
            course = random.choice(courses)
            fn = f"{random.choice(first_names)} {random.choice(last_names)} PG{i}"
            doj = date(2025, 6, 1) + timedelta(days=random.randint(0, 180))
            dob = date(1995, 1, 1) + timedelta(days=random.randint(0, 2500))
            new_stus.append(
                PGStudent(
                    student_id=stu_id,
                    registration_number=f"0025PG{i:05d}",
                    full_name=fn,
                    date_of_birth=dob,
                    gender=random.choice(genders),
                    contact_number=f"080000{i:04d}"[:10],
                    email=f"pg.{i:04d}@synthetic.demo.local",
                    address=f"PG Hostel Room {i % 200 + 1}, Demo Campus",
                    academic_year=random.choice(ays),
                    admission_number=f"ADM-2025-{i:05d}",
                    course=course,
                    department=course.department,
                    specialization=random.choice(specs),
                    date_of_joining=doj,
                    previous_qualification="MBBS",
                    previous_institution="Demo Medical University",
                    admission_status=random.choice(adm_statuses),
                    student_status=random.choice(stu_statuses),
                    remarks="Synthetic PG student record",
                    created_by=admin_user,
                    updated_by=admin_user,
                )
            )
        if new_stus:
            PGStudent.objects.bulk_create(new_stus, batch_size=500)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded successfully: {Employee.objects.count()} employees, {PGStudent.objects.count()} PG students."
            )
        )
