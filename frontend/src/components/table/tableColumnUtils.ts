export interface ColumnWidthConfig {
  width: number;
  minWidth: number;
  maxWidth: number;
  align: "left" | "center" | "right";
  tabularNums?: boolean;
  sticky?: boolean;
  sortable?: boolean;
}

const COLUMN_CONFIGS: Record<string, ColumnWidthConfig> = {
  checkbox: { width: 40, minWidth: 40, maxWidth: 40, align: "center", sticky: true, sortable: false },
  select: { width: 40, minWidth: 40, maxWidth: 40, align: "center", sticky: true, sortable: false },
  sr_no: { width: 54, minWidth: 48, maxWidth: 90, align: "center", tabularNums: true, sticky: true },
  sl_no: { width: 54, minWidth: 48, maxWidth: 90, align: "center", tabularNums: true, sticky: true },
  employee_id: { width: 120, minWidth: 95, maxWidth: 190, align: "center", tabularNums: true },
  student_id: { width: 120, minWidth: 95, maxWidth: 190, align: "center", tabularNums: true },
  registration_number: { width: 130, minWidth: 105, maxWidth: 200, align: "center", tabularNums: true },
  admission_number: { width: 130, minWidth: 105, maxWidth: 200, align: "center", tabularNums: true },
  reference_number: { width: 135, minWidth: 110, maxWidth: 210, align: "center", tabularNums: true },
  full_name: { width: 195, minWidth: 150, maxWidth: 360, align: "left", sticky: true },
  faculty_name: { width: 195, minWidth: 150, maxWidth: 360, align: "left", sticky: true },
  name: { width: 195, minWidth: 150, maxWidth: 360, align: "left", sticky: true },
  applicant_name: { width: 195, minWidth: 150, maxWidth: 360, align: "left", sticky: true },
  father_name: { width: 180, minWidth: 130, maxWidth: 300, align: "left" },
  batch: { width: 105, minWidth: 90, maxWidth: 150, align: "center", tabularNums: true },
  current_study_year: { width: 115, minWidth: 95, maxWidth: 160, align: "center" },
  current_academic_year: { width: 125, minWidth: 105, maxWidth: 170, align: "center", tabularNums: true },
  course_duration: { width: 110, minWidth: 90, maxWidth: 160, align: "center" },
  expected_completion_date: { width: 135, minWidth: 110, maxWidth: 180, align: "center", tabularNums: true },
  department: { width: 170, minWidth: 120, maxWidth: 300, align: "left" },
  department_name: { width: 170, minWidth: 120, maxWidth: 300, align: "left" },
  unit_name: { width: 130, minWidth: 95, maxWidth: 220, align: "left" },
  designation: { width: 190, minWidth: 135, maxWidth: 320, align: "left" },
  designation_title: { width: 190, minWidth: 135, maxWidth: 320, align: "left" },
  qualification: { width: 150, minWidth: 110, maxWidth: 260, align: "left" },
  specialization: { width: 180, minWidth: 125, maxWidth: 300, align: "left" },
  course_name: { width: 170, minWidth: 125, maxWidth: 290, align: "left" },
  academic_year_label: { width: 120, minWidth: 100, maxWidth: 170, align: "center", tabularNums: true },
  calculated_academic_year: { width: 140, minWidth: 115, maxWidth: 210, align: "center" },
  job_opening_title: { width: 200, minWidth: 140, maxWidth: 320, align: "left" },
  college: { width: 240, minWidth: 160, maxWidth: 380, align: "left" },
  university: { width: 240, minWidth: 160, maxWidth: 380, align: "left" },
  institution: { width: 240, minWidth: 160, maxWidth: 380, align: "left" },
  aebas_id: { width: 125, minWidth: 105, maxWidth: 175, align: "center", tabularNums: true },
  hpr_id: { width: 145, minWidth: 115, maxWidth: 200, align: "center", tabularNums: true },
  abha_id: { width: 155, minWidth: 120, maxWidth: 210, align: "center", tabularNums: true },
  reg_no: { width: 160, minWidth: 130, maxWidth: 240, align: "center", tabularNums: true },
  contact_number: { width: 135, minWidth: 110, maxWidth: 180, align: "center", tabularNums: true },
  phone_no: { width: 135, minWidth: 110, maxWidth: 180, align: "center", tabularNums: true },
  email: { width: 230, minWidth: 160, maxWidth: 360, align: "left" },
  joining_date: { width: 105, minWidth: 95, maxWidth: 160, align: "center", tabularNums: true },
  date_of_joining: { width: 105, minWidth: 95, maxWidth: 160, align: "center", tabularNums: true },
  date_of_birth: { width: 120, minWidth: 105, maxWidth: 160, align: "center", tabularNums: true },
  current_pos_joining_date: { width: 145, minWidth: 125, maxWidth: 190, align: "center", tabularNums: true },
  present_college_joining_date: { width: 145, minWidth: 125, maxWidth: 190, align: "center", tabularNums: true },
  relieving_retirement_date: { width: 140, minWidth: 115, maxWidth: 185, align: "center", tabularNums: true },
  submitted_at: { width: 135, minWidth: 110, maxWidth: 175, align: "center", tabularNums: true },
  nature_of_employment: { width: 155, minWidth: 125, maxWidth: 220, align: "center" },
  employment_type: { width: 145, minWidth: 115, maxWidth: 200, align: "center" },
  employee_category: { width: 145, minWidth: 115, maxWidth: 200, align: "center" },
  employment_status: { width: 145, minWidth: 115, maxWidth: 200, align: "center" },
  relieved_retired_working: { width: 145, minWidth: 115, maxWidth: 200, align: "center" },
  student_status: { width: 115, minWidth: 95, maxWidth: 180, align: "center" },
  admission_status: { width: 145, minWidth: 115, maxWidth: 200, align: "center" },
  status: { width: 155, minWidth: 120, maxWidth: 220, align: "center" },
  nmc_teq_status: { width: 175, minWidth: 145, maxWidth: 240, align: "center" },
  attendance: { width: 145, minWidth: 115, maxWidth: 200, align: "center", tabularNums: true },
  calculated_experience: { width: 145, minWidth: 115, maxWidth: 220, align: "left", tabularNums: true },
  teaching_experience: { width: 145, minWidth: 115, maxWidth: 200, align: "right", tabularNums: true },
  publications_count: { width: 110, minWidth: 90, maxWidth: 150, align: "right", tabularNums: true },
  gender: { width: 95, minWidth: 80, maxWidth: 130, align: "center" },
  signature: { width: 120, minWidth: 100, maxWidth: 180, align: "center", sortable: false },
  actions: { width: 130, minWidth: 100, maxWidth: 200, align: "center", sortable: false },
};

export function getColumnWidthConfig(key: string): ColumnWidthConfig {
  return (
    COLUMN_CONFIGS[key] || {
      width: 150,
      minWidth: 100,
      maxWidth: 320,
      align: "left",
    }
  );
}

/**
 * Formats ISO dates (YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss...) to DD.MM.YYYY.
 * Leaves non-date strings untouched.
 */
export function formatDisplayDate(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "—";
  const str = String(raw).trim();
  if (!str || str === "null" || str === "undefined" || str === "NaN" || str === "Invalid Date") {
    return "—";
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(str);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str);
  if (slashMatch) {
    return `${slashMatch[1]}.${slashMatch[2]}.${slashMatch[3]}`;
  }
  return str;
}

export function formatEmptyCell(
  raw: string | number | boolean | null | undefined,
  options?: { allowBlank?: boolean }
): string {
  if (raw === 0) return "0";
  if (raw === false) return "No";
  if (raw === true) return "Yes";
  if (raw === null || raw === undefined) return options?.allowBlank ? "" : "—";
  const s = String(raw).trim();
  if (!s || s === "null" || s === "undefined" || s === "NaN" || s === "Invalid Date" || s === "[object Object]") {
    return options?.allowBlank ? "" : "—";
  }
  return s;
}
