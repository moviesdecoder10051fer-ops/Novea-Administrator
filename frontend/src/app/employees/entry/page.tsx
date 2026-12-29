"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  Save,
  Trash2,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { FacultyDeclarationSection } from "@/components/declarations/FacultyDeclarationSection";
import { EmployeeReportFieldsSection } from "@/components/employees/EmployeeReportFieldsSection";
import { apiFetch, ApiError } from "@/lib/api";
import { previewEmployeeExperience } from "@/lib/calculations";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Employee, MasterOptionsResponse } from "@/types";

const employeeSchema = z
  .object({
    employee_id: z.string().trim().optional(),
    full_name: z.string().trim().min(2, "Employee name is required"),
    date_of_birth: z.string().min(1, "Date of birth is required"),
    department: z.string().min(1, "Department is required"),
    designation: z.string().min(1, "Designation is required"),
    date_of_joining: z.string().min(1, "Date of joining is required"),
    employment_end_date: z.string().optional(),
    employment_status: z.string().min(1),
    // Optional fields (validated only when supplied or when Developer Form Field Config requires them)
    gender: z.string().optional(),
    contact_number: z.string().trim().optional(),
    email: z
      .string()
      .trim()
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address")
      .optional(),
    address: z.string().trim().optional(),
    qualification: z.string().trim().optional(),
    employee_category: z.string().optional(),
    employment_type: z.string().optional(),
    remarks: z.string().optional(),
  })
  .refine(
    (data) => {
      if (!data.date_of_birth || !data.date_of_joining) return true;
      return new Date(data.date_of_joining) > new Date(data.date_of_birth);
    },
    { message: "Date of joining must be after date of birth", path: ["date_of_joining"] }
  )
  .refine(
    (data) => {
      if (!data.date_of_joining || !data.employment_end_date) return true;
      return new Date(data.employment_end_date) >= new Date(data.date_of_joining);
    },
    { message: "Employment end date cannot be before date of joining", path: ["employment_end_date"] }
  );

type EmployeeFormValues = z.infer<typeof employeeSchema>;

const DEFAULT_VALUES: EmployeeFormValues = {
  employee_id: "",
  full_name: "",
  date_of_birth: "",
  department: "",
  designation: "",
  date_of_joining: new Date().toISOString().slice(0, 10),
  employment_end_date: "",
  employment_status: "Active",
  gender: "",
  contact_number: "",
  email: "",
  address: "",
  qualification: "",
  employee_category: "Teaching",
  employment_type: "Permanent",
  remarks: "",
};

interface PrevEmploymentRow {
  institution: string;
  designation: string;
  from_date: string;
  to_date: string;
}

function CollapsibleSection({
  code,
  title,
  complete,
  partial,
  defaultOpen = false,
  children,
}: {
  code: string;
  title: string;
  complete?: boolean;
  partial?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          {open ? (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
          )}
          <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#153e75]/10 text-[#153e75] dark:bg-blue-950 dark:text-blue-300">
            {code}
          </span>
          <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            complete
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              : partial
              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
          }`}
        >
          {complete ? <CheckCircle2 className="h-3 w-3" /> : null}
          {complete ? "Complete" : partial ? "Partial" : "Optional"}
        </span>
      </button>
      {open && <div className="border-t border-slate-100 dark:border-slate-800 p-4">{children}</div>}
    </div>
  );
}

function EmployeeEntryInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const { user } = useAuth();
  const { toast } = useToast();

  const [options, setOptions] = useState<MasterOptionsResponse | null>(null);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [savedIncompleteBanner, setSavedIncompleteBanner] = useState<{ id: number; empId: string } | null>(null);

  // Extended optional section states (stored in extra_fields on create, and synced with Declaration Profile)
  const [permanentAddress, setPermanentAddress] = useState("");
  const [aebasId, setAebasId] = useState("");
  const [hprId, setHprId] = useState("");
  const [abhaId, setAbhaId] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [medicalCouncil, setMedicalCouncil] = useState("");
  const [registrationType, setRegistrationType] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [prevEmployments, setPrevEmployments] = useState<PrevEmploymentRow[]>([]);
  const [teachingExpNotes, setTeachingExpNotes] = useState("");
  const [nmcAssessmentDate, setNmcAssessmentDate] = useState("");
  const [nmcAssessmentLevel, setNmcAssessmentLevel] = useState("");
  const [metAttended, setMetAttended] = useState("");
  const [academicNotes, setAcademicNotes] = useState("");
  const [publicationsCount, setPublicationsCount] = useState("");
  const [appointmentType, setAppointmentType] = useState("Regular");
  const [salaryNotes, setSalaryNotes] = useState("");
  const [docNotes, setDocNotes] = useState("");

  const canWrite = user?.role === "admin" || user?.role === "operator";
  const canAccessDeclarations =
    user?.role === "admin" || (user?.role === "operator" && Boolean(user?.can_view_sensitive_declarations));

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const watchedDept = useWatch({ control, name: "department" });
  const watchedDesig = useWatch({ control, name: "designation" });
  const watchedDob = useWatch({ control, name: "date_of_birth" });
  const watchedGender = useWatch({ control, name: "gender" });
  const watchedEmail = useWatch({ control, name: "email" });
  const watchedContact = useWatch({ control, name: "contact_number" });
  const watchedAddr = useWatch({ control, name: "address" });
  const watchedQual = useWatch({ control, name: "qualification" });
  const watchedDoj = useWatch({ control, name: "date_of_joining" });
  const watchedEnd = useWatch({ control, name: "employment_end_date" });
  const watchedStatus = useWatch({ control, name: "employment_status" });

  const configuredRequired = useMemo(
    () => new Set(options?.configs?.form_field_config?.employee_required_fields || []),
    [options]
  );

  const calculatedAgePreview = useMemo(() => {
    if (!watchedDob) return null;
    const dob = new Date(watchedDob);
    const today = new Date();
    if (Number.isNaN(dob.getTime()) || dob > today) return null;
    let age = today.getFullYear() - dob.getFullYear();
    const mDiff = today.getMonth() - dob.getMonth();
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < dob.getDate())) age -= 1;
    return Math.max(0, age);
  }, [watchedDob]);

  const calculatedExpPreview = useMemo(
    () => previewEmployeeExperience(watchedDoj, watchedEnd, watchedStatus),
    [watchedDoj, watchedEnd, watchedStatus]
  );

  useEffect(() => {
    apiFetch<MasterOptionsResponse>("/masters/options/")
      .then((res) => setOptions(res))
      .catch(() => {
        toast({ title: "Failed to load master dropdowns", type: "error" });
      });
  }, [toast]);

  useEffect(() => {
    if (!editId) return;
    apiFetch<Employee>(`/employees/${editId}/`)
      .then((emp) => {
        reset({
          employee_id: emp.employee_id,
          full_name: emp.full_name,
          gender: emp.gender || "",
          date_of_birth: emp.date_of_birth,
          contact_number: emp.contact_number || "",
          email: emp.email || "",
          address: emp.address || "",
          department: String(emp.department),
          designation: String(emp.designation),
          qualification: emp.qualification || "",
          employee_category: emp.employee_category || "Teaching",
          date_of_joining: emp.date_of_joining,
          employment_end_date: emp.employment_end_date || "",
          employment_type: emp.employment_type || "Permanent",
          employment_status: emp.employment_status || "Active",
          remarks: emp.remarks || "",
        });
        const extra = (emp.extra_fields || {}) as Record<string, unknown>;
        setPermanentAddress(String(extra.permanent_address || ""));
        setSpecialization(String(extra.specialization || ""));
        setMedicalCouncil(String(extra.medical_council || ""));
        setRegistrationType(String(extra.registration_type || ""));
        setRegistrationNo(String(extra.registration_no || ""));
        if (Array.isArray(extra.previous_employment)) {
          setPrevEmployments(extra.previous_employment as PrevEmploymentRow[]);
        }
        setTeachingExpNotes(String(extra.teaching_experience_notes || ""));
        setNmcAssessmentDate(String(extra.nmc_assessment_date || ""));
        setNmcAssessmentLevel(String(extra.nmc_assessment_level || ""));
        setMetAttended(String(extra.met_attended || ""));
        setAcademicNotes(String(extra.academic_notes || ""));
        setPublicationsCount(String(extra.publications_count || ""));
        setAppointmentType(String(extra.appointment_type || "Regular"));
        setSalaryNotes(String(extra.salary_notes || ""));
        setDocNotes(String(extra.doc_notes || ""));
      })
      .catch((err) => {
        toast({
          title: "Error loading employee",
          description: err instanceof ApiError ? err.message : "Record not found.",
          type: "error",
        });
        router.push("/employees");
      })
      .finally(() => setLoadingRecord(false));
  }, [editId, reset, router, toast]);

  const submitEmployee = async (
    values: EmployeeFormValues,
    mode: "save" | "draft" | "add_another"
  ) => {
    if (!canWrite) return;

    // Enforce Developer Form Field Configuration (except for Drafts)
    if (mode !== "draft") {
      for (const reqField of configuredRequired) {
        if (["full_name", "date_of_birth", "department", "designation", "date_of_joining"].includes(reqField)) {
          continue;
        }
        const val = values[reqField as keyof EmployeeFormValues];
        if (!val || (typeof val === "string" && !val.trim())) {
          setError(reqField as keyof EmployeeFormValues, {
            message: `${reqField.replace(/_/g, " ")} is required by Developer configuration.`,
          });
          return;
        }
      }
    }

    const extra_fields: Record<string, unknown> = {
      permanent_address: permanentAddress,
      specialization,
      medical_council: medicalCouncil,
      registration_type: registrationType,
      registration_no: registrationNo,
      previous_employment: prevEmployments,
      teaching_experience_notes: teachingExpNotes,
      nmc_assessment_date: nmcAssessmentDate,
      nmc_assessment_level: nmcAssessmentLevel,
      met_attended: metAttended,
      academic_notes: academicNotes,
      publications_count: publicationsCount,
      appointment_type: appointmentType,
      salary_notes: salaryNotes,
      doc_notes: docNotes,
      // Store non-sensitive flags only; sensitive IDs go to encrypted Declaration Profile if supplied
      has_identification_details: Boolean(aebasId || hprId || abhaId || panNumber || aadhaarNumber),
    };

    const payload = {
      employee_id: values.employee_id?.trim() || "",
      full_name: values.full_name.trim(),
      date_of_birth: values.date_of_birth,
      department: Number(values.department),
      designation: Number(values.designation),
      date_of_joining: values.date_of_joining,
      employment_end_date: values.employment_end_date || null,
      employment_status: mode === "draft" ? "Draft" : values.employment_status,
      gender: values.gender || "",
      contact_number: values.contact_number?.trim() || "",
      email: values.email?.trim() || null,
      address: values.address?.trim() || "",
      qualification: values.qualification?.trim() || "",
      employee_category: values.employee_category || "Teaching",
      employment_type: values.employment_type || "Permanent",
      remarks: values.remarks || "",
      extra_fields,
    };

    try {
      let saved: Employee;
      if (editId) {
        saved = await apiFetch<Employee>(`/employees/${editId}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ title: "Employee updated", description: `${saved.full_name} (${saved.employee_id})`, type: "success" });
        router.push("/employees");
        return;
      }

      saved = await apiFetch<Employee>("/employees/", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      // Optionally persist sensitive IDs to encrypted declaration profile if user has permission & supplied them
      if (canAccessDeclarations && (aebasId || hprId || abhaId || panNumber || aadhaarNumber || permanentAddress)) {
        await apiFetch(`/declarations/employee/${saved.id}/`, {
          method: "PUT",
          body: JSON.stringify({
            present_address: values.address || "",
            permanent_address: permanentAddress,
            aebas_id: aebasId,
            hpr_id: hprId,
            abha_id: abhaId,
            pan: panNumber,
            aadhaar: aadhaarNumber,
          }),
        }).catch(() => {});
      }

      if (mode === "draft") {
        toast({
          title: "Employee draft saved",
          description: `${saved.full_name} (${saved.employee_id}) saved as Draft.`,
          type: "success",
        });
        router.push(`/employees/entry?id=${saved.id}`);
      } else if (mode === "add_another") {
        toast({
          title: "Employee saved successfully",
          description: `${saved.full_name} (${saved.employee_id}) created. Declaration information is incomplete.`,
          type: "success",
        });
        reset(DEFAULT_VALUES);
        setPermanentAddress("");
        setAebasId("");
        setHprId("");
        setAbhaId("");
        setPanNumber("");
        setAadhaarNumber("");
        setPrevEmployments([]);
      } else {
        setSavedIncompleteBanner({ id: saved.id, empId: saved.employee_id });
        toast({
          title: "Employee saved successfully",
          description: "Declaration information is incomplete.",
          type: "success",
        });
      }
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof ApiError ? err.message : "Please check highlighted fields.",
        type: "error",
      });
    }
  };

  if (loadingRecord) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
        Loading employee record...
      </div>
    );
  }

  const deptOptions = (options?.departments || []).map((d) => ({
    value: String(d.id),
    label: `${d.name} (${d.code})`,
  }));
  const desigOptions = (options?.designations || []).map((d) => ({
    value: String(d.id),
    label: `${d.title} (${d.code})`,
  }));
  const qualOptions = (options?.masters?.qualification || []).map((q) => ({ value: q.name, label: q.name }));
  const catOptions = options?.masters?.employee_category || [];
  const empTypeOptions = options?.masters?.employment_type || [];
  const specOptions = options?.masters?.specialization || [];
  const councilOptions = options?.masters?.medical_council || [];
  const regTypeOptions = options?.masters?.registration_type || [];
  const apptTypeOptions = options?.masters?.appointment_type || [];

  const isReq = (field: string) => configuredRequired.has(field);

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {editId ? "Edit Employee Record" : "Add Employee (Single-Page Entry)"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter the 5 mandatory fields to create an employee immediately. All other sections are optional and expandable below.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/employees")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Employees
        </button>
      </div>

      {savedIncompleteBanner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                Employee saved successfully ({savedIncompleteBanner.empId}).
              </p>
              <p className="text-emerald-700 dark:text-emerald-300 mt-0.5">
                Declaration information is incomplete. You can complete it now or later.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(`/employees/entry?id=${savedIncompleteBanner.id}`)}
              className="rounded-lg bg-[#153e75] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#1e4e8c]"
            >
              Edit Missing Details
            </button>
            <button
              type="button"
              onClick={() => router.push("/employees")}
              className="rounded-lg border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200"
            >
              View Directory
            </button>
          </div>
        </div>
      )}

      <form className="space-y-4">
        {/* Core Mandatory Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">
                Core Identity &amp; Appointment Details
              </h2>
              <p className="text-[11px] text-slate-500">
                Fields marked with <span className="text-rose-500 font-bold">*</span> are mandatory.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-300">
                Age: <strong>{calculatedAgePreview !== null ? `${calculatedAgePreview} yrs` : "—"}</strong>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 font-medium text-[#153e75] dark:text-blue-300">
                <Calculator className="h-3.5 w-3.5" />
                VMCH Exp: <strong>{calculatedExpPreview}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                1. Employee Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Full name"
                {...register("full_name")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {errors.full_name && <p className="text-[11px] text-rose-500 mt-1">{errors.full_name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                2. Date of Birth <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                {...register("date_of_birth")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {errors.date_of_birth && <p className="text-[11px] text-rose-500 mt-1">{errors.date_of_birth.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                3. Department <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={deptOptions}
                value={watchedDept}
                onChange={(val) => setValue("department", val, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select department..."
              />
              {errors.department && <p className="text-[11px] text-rose-500 mt-1">{errors.department.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                4. Designation <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={desigOptions}
                value={watchedDesig}
                onChange={(val) => setValue("designation", val, { shouldValidate: true, shouldDirty: true })}
                placeholder="Select designation..."
              />
              {errors.designation && <p className="text-[11px] text-rose-500 mt-1">{errors.designation.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                5. Date of Joining <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                {...register("date_of_joining")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
              {errors.date_of_joining && <p className="text-[11px] text-rose-500 mt-1">{errors.date_of_joining.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Employee ID <span className="text-slate-400 font-normal">(Auto-generated if blank)</span>
              </label>
              <input
                type="text"
                placeholder="AUTO"
                {...register("employee_id")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Employee Category {isReq("employee_category") && <span className="text-rose-500">*</span>}
              </label>
              <select
                {...register("employee_category")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {catOptions.length > 0 ? (
                  catOptions.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))
                ) : (
                  <>
                    <option value="Teaching">Teaching</option>
                    <option value="Non-Teaching">Non-Teaching</option>
                    <option value="Technical">Technical</option>
                    <option value="Administrative">Administrative</option>
                    <option value="Support">Support</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Employment Type {isReq("employment_type") && <span className="text-rose-500">*</span>}
              </label>
              <select
                {...register("employment_type")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                {empTypeOptions.length > 0 ? (
                  empTypeOptions.map((t) => (
                    <option key={t.id} value={t.name}>{t.name}</option>
                  ))
                ) : (
                  <>
                    <option value="Permanent">Permanent</option>
                    <option value="Contractual">Contractual</option>
                    <option value="Visiting">Visiting</option>
                    <option value="Probation">Probation</option>
                    <option value="Temporary">Temporary</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Employment Status</label>
              <select
                {...register("employment_status")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              >
                <option value="Active">Active</option>
                <option value="Draft">Draft</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
                <option value="Resigned">Resigned</option>
                <option value="Retired">Retired</option>
              </select>
            </div>
          </div>
        </section>

        {/* A. Contact and Address */}
        <CollapsibleSection
          code="A"
          title="Contact and Address"
          complete={Boolean(watchedGender && watchedContact && watchedEmail && watchedAddr)}
          partial={Boolean(watchedGender || watchedContact || watchedEmail || watchedAddr || permanentAddress)}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">
                Gender {isReq("gender") && <span className="text-rose-500">*</span>}
              </label>
              <select
                {...register("gender")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                <option value="">Select gender (optional)</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
              {errors.gender && <p className="text-[11px] text-rose-500 mt-1">{errors.gender.message}</p>}
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Mobile Number {isReq("contact_number") && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="text"
                placeholder="Optional mobile number"
                {...register("contact_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              {errors.contact_number && <p className="text-[11px] text-rose-500 mt-1">{errors.contact_number.message}</p>}
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Email Address {isReq("email") && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="email"
                placeholder="Optional email"
                {...register("email")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              {errors.email && <p className="text-[11px] text-rose-500 mt-1">{errors.email.message}</p>}
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">
                Present Address {isReq("address") && <span className="text-rose-500">*</span>}
              </label>
              <textarea
                rows={2}
                placeholder="Optional present residential address"
                {...register("address")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
              {errors.address && <p className="text-[11px] text-rose-500 mt-1">{errors.address.message}</p>}
            </div>
            <div>
              <label className="block font-semibold mb-1">Permanent Address</label>
              <textarea
                rows={2}
                value={permanentAddress}
                onChange={(e) => setPermanentAddress(e.target.value)}
                placeholder="Optional permanent address"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>
        </CollapsibleSection>

        {/* B. Identification Details */}
        <CollapsibleSection
          code="B"
          title="Identification Details (AEBAS, HPR, ABHA, PAN, Aadhaar)"
          complete={Boolean(aebasId && panNumber && aadhaarNumber)}
          partial={Boolean(aebasId || hprId || abhaId || panNumber || aadhaarNumber)}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">AEBAS ID</label>
              <input value={aebasId} onChange={(e) => setAebasId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">HPR ID</label>
              <input value={hprId} onChange={(e) => setHprId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">ABHA ID</label>
              <input value={abhaId} onChange={(e) => setAbhaId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">PAN Number</label>
              <input value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Aadhaar Number</label>
              <input value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
            </div>
          </div>
        </CollapsibleSection>

        {/* C. Qualifications and Registration */}
        <CollapsibleSection
          code="C"
          title="Qualifications and Registration"
          complete={Boolean(watchedQual && registrationNo)}
          partial={Boolean(watchedQual || specialization || medicalCouncil || registrationNo)}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">
                Highest Qualification {isReq("qualification") && <span className="text-rose-500">*</span>}
              </label>
              <SearchableSelect
                options={qualOptions}
                value={watchedQual || ""}
                onChange={(v) => setValue("qualification", v, { shouldDirty: true })}
                placeholder="Select qualification..."
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Specialization</label>
              <select value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2">
                <option value="">Select specialization</option>
                {specOptions.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Medical Council</label>
              <select value={medicalCouncil} onChange={(e) => setMedicalCouncil(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2">
                <option value="">Select council</option>
                {councilOptions.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Registration Type</label>
              <select value={registrationType} onChange={(e) => setRegistrationType(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2">
                <option value="">Select registration type</option>
                {regTypeOptions.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Registration Number</label>
              <input value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
          </div>
        </CollapsibleSection>

        {/* D. Previous Employment */}
        <CollapsibleSection
          code="D"
          title="Previous Employment"
          complete={prevEmployments.length > 0 && prevEmployments.every((p) => p.institution && p.from_date)}
          partial={prevEmployments.length > 0}
        >
          <div className="space-y-3 text-xs">
            {prevEmployments.map((row, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end rounded-lg bg-slate-50 dark:bg-slate-800/40 p-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Institution</label>
                  <input
                    value={row.institution}
                    onChange={(e) => {
                      const next = [...prevEmployments];
                      next[idx].institution = e.target.value;
                      setPrevEmployments(next);
                    }}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Designation</label>
                  <input
                    value={row.designation}
                    onChange={(e) => {
                      const next = [...prevEmployments];
                      next[idx].designation = e.target.value;
                      setPrevEmployments(next);
                    }}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">From Date</label>
                  <input
                    type="date"
                    value={row.from_date}
                    onChange={(e) => {
                      const next = [...prevEmployments];
                      next[idx].from_date = e.target.value;
                      setPrevEmployments(next);
                    }}
                    className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block font-semibold mb-1">To Date</label>
                    <input
                      type="date"
                      value={row.to_date}
                      onChange={(e) => {
                        const next = [...prevEmployments];
                        next[idx].to_date = e.target.value;
                        setPrevEmployments(next);
                      }}
                      className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrevEmployments(prevEmployments.filter((_, i) => i !== idx))}
                    className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setPrevEmployments([...prevEmployments, { institution: "", designation: "", from_date: "", to_date: "" }])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Previous Employment Row
            </button>
          </div>
        </CollapsibleSection>

        {/* E - K Optional Sections */}
        <CollapsibleSection code="E" title="Teaching Experience" partial={Boolean(teachingExpNotes)}>
          <textarea
            rows={2}
            value={teachingExpNotes}
            onChange={(e) => setTeachingExpNotes(e.target.value)}
            placeholder="Summary of designation-wise teaching experience (detailed intervals can be managed in Declaration section)."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
        </CollapsibleSection>

        <CollapsibleSection code="F" title="NMC Assessment" partial={Boolean(nmcAssessmentDate || nmcAssessmentLevel)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Last Assessment Date</label>
              <input type="date" value={nmcAssessmentDate} onChange={(e) => setNmcAssessmentDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Assessment Level</label>
              <input value={nmcAssessmentLevel} onChange={(e) => setNmcAssessmentLevel(e.target.value)} placeholder="e.g. UG / PG Recognition" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection code="G" title="Medical Education Training" partial={Boolean(metAttended)}>
          <input
            value={metAttended}
            onChange={(e) => setMetAttended(e.target.value)}
            placeholder="e.g. rBCW / BCME / CISP / ACME details"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
        </CollapsibleSection>

        <CollapsibleSection code="H" title="Academic Activities" partial={Boolean(academicNotes)}>
          <textarea
            rows={2}
            value={academicNotes}
            onChange={(e) => setAcademicNotes(e.target.value)}
            placeholder="UG/PG teacher recognition, inspections, CMEs, or academic responsibilities"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
        </CollapsibleSection>

        <CollapsibleSection code="I" title="Publications and Research" partial={Boolean(publicationsCount)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Total Indexed Publications</label>
              <input type="number" min={0} value={publicationsCount} onChange={(e) => setPublicationsCount(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection code="J" title="Salary and Tax" partial={Boolean(salaryNotes)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Appointment Type</label>
              <select value={appointmentType} onChange={(e) => setAppointmentType(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2">
                {apptTypeOptions.length > 0 ? apptTypeOptions.map((a) => <option key={a.id} value={a.name}>{a.name}</option>) : (
                  <>
                    <option value="Regular">Regular</option>
                    <option value="Contractual">Contractual</option>
                    <option value="Ad-hoc">Ad-hoc</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Pay / Form 16 Remarks</label>
              <input value={salaryNotes} onChange={(e) => setSalaryNotes(e.target.value)} placeholder="Optional remarks" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection code="K" title="Supporting Documents" partial={Boolean(docNotes)}>
          <textarea
            rows={2}
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Notes on submitted certificates (upload files via Declaration section after saving)."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
          />
        </CollapsibleSection>

        <CollapsibleSection code="L" title="Declaration Information" defaultOpen={Boolean(editId)}>
          {editId && canAccessDeclarations ? (
            <FacultyDeclarationSection employeeId={Number(editId)} />
          ) : (
            <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <AlertCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                {editId
                  ? "Declaration editing requires sensitive declaration access permission."
                  : "Save the employee first to unlock full NMC Declaration checklists, photo upload, and A4 PDF generation. Incomplete declaration info will never block employee creation."}
              </span>
            </div>
          )}
        </CollapsibleSection>

        {editId && (
          <CollapsibleSection code="M" title="Institutional Reports, Unit, NMC TEQ &amp; Promotion History">
            <EmployeeReportFieldsSection employeeId={Number(editId)} />
          </CollapsibleSection>
        )}

        {/* Sticky Action Bar */}
        <div className="sticky bottom-3 z-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/employees"))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2.5">
              {!editId && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmit((v) => submitEmployee(v, "draft"))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-60"
                >
                  Save Draft
                </button>
              )}
              {!editId && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSubmit((v) => submitEmployee(v, "add_another"))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#153e75] dark:border-blue-500 px-4 py-2 text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Save &amp; Add Another
                </button>
              )}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit((v) => submitEmployee(v, "save"))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {isSubmitting ? "Saving..." : editId ? "Update Employee" : "Save Employee"}
              </button>
            </div>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={cancelConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes in this form. Are you sure you want to leave?"
        confirmLabel="Discard Changes"
        variant="danger"
        onConfirm={() => router.push("/employees")}
        onCancel={() => setCancelConfirm(false)}
      />
    </div>
  );
}

export default function EmployeeEntryPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading form...</div>}>
        <EmployeeEntryInner />
      </Suspense>
    </AppShell>
  );
}
