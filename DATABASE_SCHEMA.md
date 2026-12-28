# Database Schema

All models are managed via Django ORM migrations (`accounts`, `core`, `employees`, `students`, `reports`).

## Tables

| App | Model | Key Fields & Constraints |
|---|---|---|
| `accounts` | `User` | `username` (unique), `email` (unique), `full_name`, `role` (`admin` / `operator` / `viewer`, indexed), `can_view_sensitive_declarations`, `can_admin_recruitment`, `can_screen_applications`, `can_evaluate_interviews`, `can_verify_onboarding`, `can_convert_applicants`, `failed_login_attempts`, `locked_until`, `is_active` |
| `core` | `Department` | `name` (unique), `code` (unique), `is_active` (indexed) |
| `core` | `Designation` | `title` (unique), `code` (unique), `is_active` (indexed) |
| `core` | `Course` | `name`, `code` (unique), `department` (FK PROTECT), `duration_years`, unique `(name, department)` |
| `core` | `AcademicYear` | `label` (unique), `start_date`, `end_date`, `is_current` (indexed) |
| `core` | `InstitutionSettings` | Singleton (`pk=1`): branding, logo, address, date format, timezone, About Us fields |
| `core` | `ReportSettings` | Singleton (`pk=1`): header, footer, 3 signature labels, A4 paper/orientation defaults |
| `core` | `UserTablePreference` | `user` (FK CASCADE), `table_key`, `visible_columns` (JSON), `column_widths` (JSON), `page_size`, `density`; unique `(user, table_key)` |
| `core` | `AuditLog` | `actor` (FK SET_NULL), `actor_username` (indexed), `action` (indexed), `resource_type`, `resource_id`, `outcome`, `details` (JSON, sanitized), `ip_address`, `created_at` (indexed) |
| `core` | `BackupMetadata` | `filename` (unique), `file_size_bytes`, `record_counts` (JSON), `checksum_sha256`, `created_by`, `status` |
| `core` | `AutoTriggerConfig` | Singleton (`pk=1`): `module_enabled=False`, `status_label="DISABLED_PHASE_1"`, `planned_triggers` (JSON) |
| `employees` | `Employee` | `employee_id` (unique, indexed), `full_name` (indexed), `email` (unique), `department` (FK PROTECT), `designation` (FK PROTECT), `date_of_joining` (indexed), `employment_status` (indexed), `is_archived` (indexed), `extra_fields` (JSON) |
| `students` | `PGStudent` | `student_id` (unique, indexed), `registration_number` (unique, indexed), `admission_number` (unique, indexed), `email` (unique), `academic_year` (FK PROTECT), `course` (FK PROTECT), `department` (FK PROTECT), `date_of_joining` (indexed), `student_status` (indexed), `is_archived` (indexed), `extra_fields` (JSON) |
| `reports` | `ExportHistory` | `user` (FK), `module`, `export_format`, `scope`, `record_count`, `file_name`, `created_at` |
| `reports` | `DocumentTemplate` | `name` (unique), `template_type`, `module`, `placeholders` (JSON), `is_approved`, `is_active` |
| `declarations` | `DeclarationTemplateConfig` | `form_id` (unique), `version`, `title`, `is_approved`, `approved_by` (FK), `approved_at`, `notes` |
| `declarations` | `EmployeeDeclarationProfile` | `employee` (OneToOne CASCADE), encrypted AEBAS/PAN/Aadhaar/HPR/ABHA (`*_encrypted`), private `photo`, appointment/practice/MET/publications/checklist fields |
| `declarations` | `EmployeeQualification` | `employee` (FK CASCADE), `degree_type`, `subject`, `year`, `college`, `university`, `reg_no`, `reg_date`, `council` |
| `declarations` | `EmployeeExperiencePeriod` | `employee` (FK CASCADE), `role_key`, `department`, `institution`, `from_date`, `to_date`, `is_ongoing` |
| `declarations` | `EmployeeInspectionRecord` | `employee` (FK CASCADE), `designation`, `subject`, `college`, `dates` |
| `declarations` | `EmployeeTeachingSession` | `employee` (FK CASCADE), `session_date`, `session_type`, `topic` |
| `declarations` | `EmployeeSalaryYear` | `employee` (FK CASCADE), `financial_year`, `assessment_year`, `form16_fy`, `form16_ay`, `monthly_data_encrypted` |
| `declarations` | `EmployeeEvidenceReference` | `employee` (FK CASCADE), `doc_key`, `title`, `reference_code`, `verified`, `notes` |
| `recruitment` | `RecruitmentSettings` | Singleton (`pk=1`): `application_base_url`, `employee_id_prefix`, `employee_id_padding`, `applicant_retention_days`, `public_apply_enabled` |
| `recruitment` | `JobOpening` | `code` (unique), `title`, `department` (FK PROTECT), `designation` (FK PROTECT), `vacancies`, `is_published` |
| `recruitment` | `Applicant` & `Application` | `reference_number` (unique), `tracking_token` (unique), `tracking_token_expires_at`, `status` (controlled transitions), `converted_employee` (OneToOne SET_NULL) |
| `recruitment` | `ApplicantQualification`, `ApplicantExperience`, `ApplicantDocument` | Repeatable recruitment qualifications, experience, and private documents (`verified` defaults `None`) |
| `recruitment` | `Interview`, `InterviewEvaluation`, `ApplicationStatusHistory`, `EmploymentOffer`, `OnboardingRecord` | Interview scheduling/scoring, immutable status history, offer lifecycle, encrypted onboarding IDs (`aebas_id`, `hpr_id`, `abha_id`, `pan`, `aadhaar`) |
