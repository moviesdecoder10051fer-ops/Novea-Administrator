"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Calculator, Save, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { FacultyDeclarationSection } from "@/components/declarations/FacultyDeclarationSection";
import { apiFetch, ApiError } from "@/lib/api";
import { previewEmployeeExperience } from "@/lib/calculations";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Department, Designation, Employee } from "@/types";

const employeeSchema = z
  .object({
    employee_id: z.string().trim().optional(),
    full_name: z.string().trim().min(2, "Full name is required"),
    gender: z.enum(["Male", "Female", "Other"]),
    date_of_birth: z.string().min(1, "Date of birth is required"),
    contact_number: z.string().trim().min(7, "Valid contact number is required"),
    email: z.string().trim().email("Valid email address is required"),
    address: z.string().trim().min(3, "Address is required"),
    department: z.string().min(1, "Department is required"),
    designation: z.string().min(1, "Designation is required"),
    qualification: z.string().trim().min(1, "Qualification is required"),
    employee_category: z.string().min(1, "Category is required"),
    date_of_joining: z.string().min(1, "Date of joining is required"),
    employment_end_date: z.string().optional(),
    employment_type: z.string().min(1, "Employment type is required"),
    employment_status: z.string().min(1, "Employment status is required"),
    remarks: z.string().optional(),
  })
  .refine(
    (data) => {
      if (!data.date_of_birth || !data.date_of_joining) return true;
      return new Date(data.date_of_joining) > new Date(data.date_of_birth);
    },
    { message: "Date of joining must be after date of birth", path: ["date_of_joining"] }
  );

type EmployeeFormValues = z.infer<typeof employeeSchema>;

const DEFAULT_VALUES: EmployeeFormValues = {
  employee_id: "",
  full_name: "",
  gender: "Male",
  date_of_birth: "",
  contact_number: "",
  email: "",
  address: "",
  department: "",
  designation: "",
  qualification: "",
  employee_category: "Teaching",
  date_of_joining: new Date().toISOString().slice(0, 10),
  employment_end_date: "",
  employment_type: "Permanent",
  employment_status: "Active",
  remarks: "",
};

function EmployeeEntryInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const { user } = useAuth();
  const { toast } = useToast();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [addAnotherMode, setAddAnotherMode] = useState(false);
  const [saveDraftMode, setSaveDraftMode] = useState(false);
  const [activeStep, setActiveStep] = useState(1);

  const STEPS = [
    { id: 1, label: "Personal & Contact" },
    { id: 2, label: "Employment & IDs" },
    { id: 3, label: "Qualifications" },
    { id: 4, label: "Experience" },
    { id: 5, label: "Academic & Declaration" },
    { id: 6, label: "Documents & Verification" },
  ];

  const canWrite = user?.role === "admin" || user?.role === "operator";
  const canAccessDeclarations =
    user?.role === "admin" || (user?.role === "operator" && Boolean(user?.can_view_sensitive_declarations));

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const watchedDept = useWatch({ control, name: "department" });
  const watchedDesig = useWatch({ control, name: "designation" });
  const watchedDob = useWatch({ control, name: "date_of_birth" });
  const watchedName = useWatch({ control, name: "full_name" });
  const watchedEmail = useWatch({ control, name: "email" });
  const watchedContact = useWatch({ control, name: "contact_number" });
  const watchedAddr = useWatch({ control, name: "address" });
  const watchedCat = useWatch({ control, name: "employee_category" });
  const watchedQual = useWatch({ control, name: "qualification" });
  const watchedDoj = useWatch({ control, name: "date_of_joining" });
  const watchedEnd = useWatch({ control, name: "employment_end_date" });
  const watchedStatus = useWatch({ control, name: "employment_status" });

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

  const step1Done = Boolean(watchedName && watchedDob && watchedContact && watchedEmail && watchedAddr);
  const step2Done = Boolean(watchedDept && watchedDesig && watchedQual && watchedDoj);

  const calculatedExpPreview = useMemo(
    () => previewEmployeeExperience(watchedDoj, watchedEnd, watchedStatus),
    [watchedDoj, watchedEnd, watchedStatus]
  );

  useEffect(() => {
    Promise.all([
      apiFetch<Department[]>("/departments/?active_only=true"),
      apiFetch<Designation[]>("/designations/?active_only=true"),
    ])
      .then(([depts, desigs]) => {
        setDepartments(depts);
        setDesignations(desigs);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoadingRecord(true);
        return apiFetch<Employee>(`/employees/${editId}/`);
      })
      .then((emp) => {
        if (!active) return;
        reset({
          employee_id: emp.employee_id,
          full_name: emp.full_name,
          gender: emp.gender,
          date_of_birth: emp.date_of_birth,
          contact_number: emp.contact_number,
          email: emp.email,
          address: emp.address,
          department: String(emp.department),
          designation: String(emp.designation),
          qualification: emp.qualification,
          employee_category: emp.employee_category,
          date_of_joining: emp.date_of_joining,
          employment_end_date: emp.employment_end_date || "",
          employment_type: emp.employment_type,
          employment_status: emp.employment_status,
          remarks: emp.remarks || "",
        });
      })
      .catch(() => {
        toast({ title: "Employee not found", type: "error" });
        router.push("/employees");
      })
      .finally(() => {
        if (active) setLoadingRecord(false);
      });
    return () => {
      active = false;
    };
  }, [editId, reset, router, toast]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const onSubmit = async (values: EmployeeFormValues) => {
    if (!canWrite) {
      toast({ title: "Permission denied", description: "Viewers cannot modify records.", type: "error" });
      return;
    }
    try {
      const payload = {
        ...values,
        department: Number(values.department),
        designation: Number(values.designation),
        employment_end_date: values.employment_end_date || null,
      };
      if (editId) {
        const updated = await apiFetch<Employee>(`/employees/${editId}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ title: "Employee updated", description: `${updated.full_name} saved.`, type: "success" });
        reset(values);
      } else {
        const created = await apiFetch<Employee>("/employees/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast({ title: "Employee created", description: `ID: ${created.employee_id}`, type: "success" });
        if (saveDraftMode) {
          setSaveDraftMode(false);
          router.replace(`/employees/entry?id=${created.id}`);
          setActiveStep(3);
        } else if (addAnotherMode) {
          reset(DEFAULT_VALUES);
          setActiveStep(1);
        } else {
          router.push("/employees");
        }
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to save employee.";
      toast({ title: "Validation Error", description: msg, type: "error" });
    }
  };

  if (loadingRecord) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading employee record...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {editId ? "Edit Employee" : "Add Employee"}
          </h2>
          {calculatedAgePreview !== null && (
            <p className="text-xs text-slate-500">
              Calculated Age: <strong>{calculatedAgePreview} years</strong> &bull; VMCH Service:{" "}
              <strong>{calculatedExpPreview}</strong>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/employees"))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      {/* 6-Step Progress Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {STEPS.map((st) => {
          const isDone = (st.id === 1 && step1Done) || (st.id === 2 && step2Done) || (st.id > 2 && Boolean(editId));
          const active = activeStep === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveStep(st.id)}
              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${
                active
                  ? "border-[#153e75] bg-[#153e75] text-white dark:border-blue-500 dark:bg-blue-600"
                  : isDone
                    ? "border-emerald-300 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                    : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
              }`}
            >
              <span className="font-bold">Step {st.id}</span>
              <p className="truncate">{st.label}</p>
            </button>
          );
        })}
      </div>

      {Object.keys(errors).length > 0 && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200">
          <strong>Please fix {Object.keys(errors).length} required field(s):</strong>{" "}
          {Object.values(errors)
            .map((e) => e?.message)
            .filter(Boolean)
            .join(" • ")}
        </div>
      )}

      {watchedCat !== "Teaching" && (
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30 px-4 py-2 text-xs text-blue-800 dark:text-blue-200">
          Non-teaching / administrative category selected: Faculty-only declaration fields (Steps 3–5) are optional.
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* Personal Information */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400 border-b border-slate-100 dark:border-slate-800 pb-2 mb-4">
            Personal Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Employee ID <span className="font-normal text-slate-400">(Optional — auto-generated)</span>
              </label>
              <input
                type="text"
                placeholder="Auto-generated if blank"
                disabled={Boolean(editId)}
                {...register("employee_id")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 focus:border-[#153e75] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Full Name <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="Enter full name"
                {...register("full_name")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#153e75] focus:outline-none"
              />
              {errors.full_name && <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Gender <span className="text-rose-600">*</span></label>
              <select
                {...register("gender")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Date of Birth <span className="text-rose-600">*</span></label>
              <input
                type="date"
                {...register("date_of_birth")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.date_of_birth && <p className="mt-1 text-xs text-rose-600">{errors.date_of_birth.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Contact Number <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="e.g. 0900000001"
                {...register("contact_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.contact_number && <p className="mt-1 text-xs text-rose-600">{errors.contact_number.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Email <span className="text-rose-600">*</span></label>
              <input
                type="email"
                placeholder="name@institution.example.org"
                {...register("email")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Address <span className="text-rose-600">*</span></label>
              <textarea
                rows={2}
                placeholder="Enter address"
                {...register("address")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>}
            </div>
          </div>
        </section>

        {/* Employment Information */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400 border-b border-slate-100 dark:border-slate-800 pb-2 mb-4">
            Employment Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Department <span className="text-rose-600">*</span></label>
              <SearchableSelect
                value={watchedDept || ""}
                onChange={(val) => setValue("department", val, { shouldDirty: true, shouldValidate: true })}
                options={departments.map((d) => ({ value: String(d.id), label: `${d.name} (${d.code})` }))}
                placeholder="Select Department"
              />
              {errors.department && <p className="mt-1 text-xs text-rose-600">{errors.department.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Designation <span className="text-rose-600">*</span></label>
              <SearchableSelect
                value={watchedDesig || ""}
                onChange={(val) => setValue("designation", val, { shouldDirty: true, shouldValidate: true })}
                options={designations.map((d) => ({ value: String(d.id), label: d.title }))}
                placeholder="Select Designation"
              />
              {errors.designation && <p className="mt-1 text-xs text-rose-600">{errors.designation.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Qualification <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="e.g. MD, Ph.D, M.Sc"
                {...register("qualification")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.qualification && <p className="mt-1 text-xs text-rose-600">{errors.qualification.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Employment Category <span className="text-rose-600">*</span></label>
              <select
                {...register("employee_category")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="Teaching">Teaching</option>
                <option value="Non-Teaching">Non-Teaching</option>
                <option value="Technical">Technical</option>
                <option value="Administrative">Administrative</option>
                <option value="Support">Support</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Date of Joining <span className="text-rose-600">*</span></label>
              <input
                type="date"
                {...register("date_of_joining")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.date_of_joining && <p className="mt-1 text-xs text-rose-600">{errors.date_of_joining.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Employment Status <span className="text-rose-600">*</span></label>
              <select
                {...register("employment_status")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="On Leave">On Leave</option>
                <option value="Resigned">Resigned</option>
                <option value="Retired">Retired</option>
              </select>
            </div>

            {["Inactive", "Resigned", "Retired"].includes(watchedStatus) && (
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Employment End Date <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  type="date"
                  {...register("employment_end_date")}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            )}

            {/* Auto-Calculated Experience Read-Only Display */}
            <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 px-3.5 py-2.5 flex items-center gap-3">
              <Calculator className="h-4 w-4 text-[#153e75] dark:text-blue-400 shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Automatically Calculated Experience
                </p>
                <p className="text-sm font-bold text-[#153e75] dark:text-blue-300">
                  {calculatedExpPreview}
                </p>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1 text-slate-500">
                Remarks <span className="font-normal">(Optional)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Optional administrative remarks"
                {...register("remarks")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/employees"))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2.5">
              {activeStep > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Previous
                </button>
              )}
              {activeStep < 6 && (
                <button
                  type="button"
                  onClick={() => setActiveStep((s) => Math.min(6, s + 1))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Next
                </button>
              )}
              {!editId && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSaveDraftMode(true);
                    setAddAnotherMode(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-60"
                >
                  Save Draft &amp; Continue
                </button>
              )}
              {!editId && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSaveDraftMode(false);
                    setAddAnotherMode(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#153e75] dark:border-blue-500 px-4 py-2 text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Save &amp; Add Another
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                onClick={() => {
                  setSaveDraftMode(false);
                  setAddAnotherMode(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {isSubmitting ? "Saving..." : editId ? "Update Employee" : "Save Employee"}
              </button>
            </div>
          )}
        </div>
      </form>

      {editId && canAccessDeclarations && (
        <FacultyDeclarationSection employeeId={Number(editId)} />
      )}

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
