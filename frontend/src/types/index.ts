export type UserRole = "admin" | "operator" | "viewer";

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  role_display: string;
  department_name: string;
  can_view_sensitive_declarations?: boolean;
  can_admin_recruitment?: boolean;
  can_screen_applications?: boolean;
  can_evaluate_interviews?: boolean;
  can_verify_onboarding?: boolean;
  can_convert_applicants?: boolean;
  can_manage_developer_masters?: boolean;
  can_manage_security?: boolean;
  security_role?: number | null;
  security_role_name?: string;
  security_role_code?: string;
  can_view_faculty_reports?: boolean;
  can_export_faculty_reports?: boolean;
  can_print_faculty_reports?: boolean;
  can_view_report_sensitive_ids?: boolean;
  can_manage_attendance?: boolean;
  can_verify_attendance?: boolean;
  can_verify_nmc_teq?: boolean;
  can_manage_report_templates?: boolean;
  must_change_password?: boolean;
  is_active: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

export interface MasterItem {
  id: number;
  category: string;
  category_display?: string;
  code: string;
  name: string;
  description: string;
  display_order: number;
  is_active: boolean;
  metadata?: Record<string, unknown>;
  created_by_name?: string;
  updated_by_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DeveloperConfig {
  id: number;
  key: string;
  display_name: string;
  description: string;
  config: Record<string, unknown>;
  is_active: boolean;
  updated_by_name?: string;
  updated_at?: string;
}

export interface MasterOptionsResponse {
  departments: Department[];
  designations: Designation[];
  courses: Course[];
  academic_years: AcademicYear[];
  masters: Record<string, MasterItem[]>;
  configs: {
    employee_id_config: { prefix: string; padding: number; separator: string; auto_generate: boolean };
    application_id_config: { prefix: string; padding: number; include_year: boolean };
    form_field_config: { employee_required_fields: string[]; configurable_optional_fields: string[] };
    recruitment_config: { application_base_url: string; applicant_retention_days: number; public_apply_enabled: boolean };
    report_config: { default_paper_size: string; default_orientation: string; include_logo: boolean };
  };
}

export interface Department {
  id: number;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
}

export interface DepartmentUnit {
  id: number;
  unit_code: string;
  unit_name: string;
  department: number;
  department_name: string;
  unit_head: string;
  display_order: number;
  is_active: boolean;
  effective_date?: string | null;
}

export interface Designation {
  id: number;
  title: string;
  code: string;
  priority?: number;
  is_active: boolean;
}

export interface Course {
  id: number;
  name: string;
  code: string;
  department: number;
  department_name: string;
  duration_years: number;
  is_active: boolean;
}

export interface AcademicYear {
  id: number;
  label: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  is_active: boolean;
}

export interface Employee {
  id: number;
  employee_id: string;
  salutation?: string;
  first_name?: string;
  last_name?: string;
  full_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  contact_number: string;
  email: string;
  address: string;
  department: number;
  department_name: string;
  department_code: string;
  unit?: number | null;
  unit_name?: string;
  designation: number;
  designation_title: string;
  employee_category: string;
  faculty_category?: string;
  nature_of_employment?: string;
  full_part_time?: string;
  is_teaching?: boolean;
  current_position_joining_date?: string | null;
  relieving_date?: string | null;
  retirement_date?: string | null;
  specialization?: string;
  medical_council_name?: string;
  medical_council_reg_no?: string;
  registration_date?: string | null;
  registration_validity?: string | null;
  nmc_teq_status?: string;
  nmc_teq_verified_date?: string | null;
  nmc_teq_verified_by_username?: string;
  nmc_teq_remarks?: string;
  nmc_teq_evidence?: string;
  report_eligible?: boolean;
  date_of_joining: string;
  employment_end_date?: string | null;
  employment_type: string;
  employment_status: string;
  qualification: string;
  experience_years: string | number;
  calculated_age?: number | null;
  experience_summary?: {
    vmch_service: string;
    previous_experience: string;
    total_professional_experience: string;
    total_teaching_experience: string;
  };
  calculated_experience?: {
    years: number;
    months: number;
    total_months: number;
    display: string;
    as_of: string;
    is_future: boolean;
  };
  remarks: string;
  guardian_name?: string;
  guardian_relationship?: string;
  mother_tongue?: string;
  languages_known?: Array<Record<string, unknown>>;
  profession?: string;
  qualifications?: Array<{
    id?: number;
    degree_type: string;
    subject: string;
    passing_year?: string;
    year?: number | null;
    college_name?: string;
    college?: string;
    university_name?: string;
    university?: string;
    reg_no?: string;
    reg_date?: string;
    council?: string;
  }>;
  experience_periods?: Array<{
    id?: number;
    role_key: string;
    designation_title?: string;
    department?: string;
    institution: string;
    institution_code?: string;
    institution_location?: string;
    from_date: string;
    to_date?: string;
    is_ongoing?: boolean;
    appointment_type?: string;
    is_teaching?: boolean;
    pg_residency_type?: string;
    verification_status?: string;
    is_verified_eligible?: boolean | null;
    certificate_document_id?: number | null;
    remarks?: string;
  }>;
  declaration_profile?: {
    present_address?: string;
    permanent_address?: string;
    alternative_address?: string;
    hostel_room?: string;
    office_phone?: string;
    home_phone?: string;
    appointment_type?: string;
    time_type?: string;
    aebas_id?: string;
    hpr_id?: string;
    abha_id?: string;
    pan?: string;
    aadhaar?: string;
  } | null;
  extra_fields?: Record<string, unknown>;
  is_archived: boolean;
  created_by_username?: string;
  updated_by_username?: string;
  created_at: string;
  updated_at: string;
}

export interface PGStudent {
  id: number;
  student_id: string;
  registration_number: string;
  full_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  contact_number: string;
  email: string;
  address: string;
  academic_year: number;
  academic_year_label: string;
  admission_number: string;
  course: number;
  course_name: string;
  course_code: string;
  department: number;
  department_name: string;
  specialization: string;
  batch_label?: string;
  academic_start_date?: string | null;
  programme_duration_years?: number | null;
  progression_exception?: string;
  progression_offset_years?: number;
  completion_confirmed?: boolean;
  calculated_progression?: {
    current_academic_period: string;
    study_year: number;
    study_year_label: string;
    programme_duration_years: number;
    review_required: boolean;
    status_note: string;
    display: string;
  };
  calculated_batch?: {
    batch: string;
    admission_year: number | null;
    completion_year: number | null;
    expected_completion_date: string;
    duration_years: number;
    extra_months: number;
    duration_display: string;
  };
  date_of_joining: string;
  previous_qualification: string;
  previous_institution: string;
  admission_status: string;
  student_status: string;
  remarks: string;
  extra_fields?: Record<string, unknown>;
  is_archived: boolean;
  created_by_username?: string;
  updated_by_username?: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface InstitutionSettings {
  institution_name: string;
  short_name: string;
  logo_url: string | null;
  address: string;
  phone: string;
  email: string;
  website: string;
  date_format: string;
  time_zone: string;
  academic_year_start_month: number;
  academic_year_start_day: number;
  about_description: string;
  app_purpose: string;
  app_version: string;
  developer_info: string;
  support_contact: string;
  updated_at: string;
}

export interface ReportSettings {
  report_header: string;
  report_footer: string;
  signature_left_label: string;
  signature_center_label: string;
  signature_right_label: string;
  default_paper_size: "A4";
  default_orientation: "portrait" | "landscape";
  include_logo: boolean;
  updated_at: string;
}

export interface DashboardData {
  stats: {
    total_employees: number;
    active_employees: number;
    inactive_employees: number;
    employees_joined_this_month: number;
    total_pg_students: number;
    active_pg_students: number;
    students_joined_this_month: number;
    current_academic_year_students: number;
    current_academic_year_label: string;
  };
  recent_employees: Array<{
    id: number;
    employee_id: string;
    full_name: string;
    department__name: string;
    designation__title: string;
    employment_status: string;
    date_of_joining: string;
    created_at: string;
  }>;
  recent_students: Array<{
    id: number;
    student_id: string;
    registration_number: string;
    full_name: string;
    course__name: string;
    department__name: string;
    academic_year__label: string;
    student_status: string;
    date_of_joining: string;
    created_at: string;
  }>;
  employee_department_distribution: Array<{ name: string; code: string; count: number }>;
  student_course_distribution: Array<{ name: string; code: string; count: number }>;
  monthly_joining: Array<{ month: string; employees: number; students: number }>;
  recent_activity: Array<{
    id: number;
    actor_username: string;
    action: string;
    resource_type: string;
    resource_id: string;
    outcome: string;
    created_at: string;
  }>;
}

export interface AuditLog {
  id: number;
  actor_username: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: "SUCCESS" | "FAILURE" | "DENIED";
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface BackupMetadata {
  id: number;
  filename: string;
  file_size_bytes: number;
  record_counts: Record<string, number>;
  checksum_sha256: string;
  created_by_username: string;
  status: string;
  notes: string;
  created_at: string;
}
