"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, ChevronDown, RotateCcw, Save, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Department, Designation, Employee } from "@/types";

const employeeSchema = z
  .object({
    employee_id: z.string().trim().optional(),
    full_name: z.string().trim().min(2, "Full name is required"),
    date_of_birth: z.string().min(1, "Date of birth is required"),
    gender: z.enum(["Male", "Female", "Other"]),
    contact_number: z.string().trim().min(7, "Valid contact number is required"),
    email: z.string().trim().email("Valid email address is required"),
    address: z.string().trim().min(3, "Address is required"),
    department: z.string().min(1, "Department is required"),
    designation: z.string().min(1, "Designation is required"),
    employee_category: z.string().min(1, "Category is required"),
    date_of_joining: z.string().min(1, "Date of joining is required"),
    employment_type: z.string().min(1, "Employment type is required"),
    employment_status: z.string().min(1, "Employment status is required"),
    qualification: z.string().trim().min(1, "Qualification is required"),
    experience_years: z.string().min(1, "Experience is required"),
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
  date_of_birth: "",
  gender: "Male",
  contact_number: "",
  email: "",
  address: "",
  department: "",
  designation: "",
  employee_category: "Teaching",
  date_of_joining: new Date().toISOString().slice(0, 10),
  employment_type: "Permanent",
  employment_status: "Active",
  qualification: "",
  experience_years: "0",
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
  const [personalOpen, setPersonalOpen] = useState(true);
  const [employmentOpen, setEmploymentOpen] = useState(true);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [addAnotherMode, setAddAnotherMode] = useState(false);

  const canWrite = user?.role === "admin" || user?.role === "operator";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeSchema),
    defaultValues: DEFAULT_VALUES,
  });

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
          date_of_birth: emp.date_of_birth,
          gender: emp.gender,
          contact_number: emp.contact_number,
          email: emp.email,
          address: emp.address,
          department: String(emp.department),
          designation: String(emp.designation),
          employee_category: emp.employee_category,
          date_of_joining: emp.date_of_joining,
          employment_type: emp.employment_type,
          employment_status: emp.employment_status,
          qualification: emp.qualification,
          experience_years: String(emp.experience_years),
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
        experience_years: Number(values.experience_years),
      };
      if (editId) {
        const updated = await apiFetch<Employee>(`/employees/${editId}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSavedBanner(`Updated employee ${updated.employee_id} (${updated.full_name}).`);
        toast({ title: "Employee updated", description: `${updated.full_name} saved.`, type: "success" });
        reset(values);
      } else {
        const created = await apiFetch<Employee>("/employees/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSavedBanner(`Created employee ${created.employee_id} (${created.full_name}).`);
        toast({ title: "Employee created", description: `ID: ${created.employee_id}`, type: "success" });
        if (addAnotherMode) {
          reset(DEFAULT_VALUES);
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
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">{editId ? "Edit Employee Record" : "New Employee Entry"}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter data once. Employee information is reused across listings and reports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/employees"))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Listing
        </button>
      </div>

      {!canWrite && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          You are signed in as a <strong>Viewer</strong>. Form submission is disabled by role permissions.
        </div>
      )}

      <AnimatePresence>
        {savedBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {/* Section 1: Personal Information */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => setPersonalOpen((o) => !o)}
            className="flex w-full items-center justify-between px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left"
          >
            <span className="text-sm font-semibold">1. Personal Information</span>
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${personalOpen ? "rotate-0" : "-rotate-90"}`} />
          </button>

          <AnimatePresence initial={false}>
            {personalOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Employee ID <span className="font-normal text-slate-400">(Leave blank for auto ID)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank (e.g. EMP-2025-0001)"
                    disabled={Boolean(editId)}
                    {...register("employee_id")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    placeholder="Enter full name"
                    {...register("full_name")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                  {errors.full_name && <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    {...register("date_of_birth")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                  {errors.date_of_birth && <p className="mt-1 text-xs text-rose-600">{errors.date_of_birth.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Gender *</label>
                  <select
                    {...register("gender")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. 0900000001"
                    {...register("contact_number")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                  {errors.contact_number && <p className="mt-1 text-xs text-rose-600">{errors.contact_number.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Email Address *</label>
                  <input
                    type="email"
                    placeholder="name@institution.example.org"
                    {...register("email")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                  {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Residential Address *</label>
                  <textarea
                    rows={2}
                    placeholder="Enter address"
                    {...register("address")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none transition-colors"
                  />
                  {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Section 2: Employment Information */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => setEmploymentOpen((o) => !o)}
            className="flex w-full items-center justify-between px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left"
          >
            <span className="text-sm font-semibold">2. Employment Information</span>
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${employmentOpen ? "rotate-0" : "-rotate-90"}`} />
          </button>

          <AnimatePresence initial={false}>
            {employmentOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Department *</label>
                  <select
                    {...register("department")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                  {errors.department && <p className="mt-1 text-xs text-rose-600">{errors.department.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Designation *</label>
                  <select
                    {...register("designation")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Select Designation</option>
                    {designations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                  {errors.designation && <p className="mt-1 text-xs text-rose-600">{errors.designation.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Employee Category *</label>
                  <select
                    {...register("employee_category")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Teaching">Teaching</option>
                    <option value="Non-Teaching">Non-Teaching</option>
                    <option value="Technical">Technical</option>
                    <option value="Administrative">Administrative</option>
                    <option value="Support">Support</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Date of Joining *</label>
                  <input
                    type="date"
                    {...register("date_of_joining")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                  {errors.date_of_joining && <p className="mt-1 text-xs text-rose-600">{errors.date_of_joining.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Employment Type *</label>
                  <select
                    {...register("employment_type")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Permanent">Permanent</option>
                    <option value="Contractual">Contractual</option>
                    <option value="Visiting">Visiting</option>
                    <option value="Probation">Probation</option>
                    <option value="Temporary">Temporary</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Employment Status *</label>
                  <select
                    {...register("employment_status")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Resigned">Resigned</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Qualification *</label>
                  <input
                    type="text"
                    placeholder="e.g. MD, Ph.D, M.Sc"
                    {...register("qualification")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                  {errors.qualification && <p className="mt-1 text-xs text-rose-600">{errors.qualification.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Experience (Years) *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    {...register("experience_years")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Remarks</label>
                  <textarea
                    rows={2}
                    placeholder="Optional administrative remarks"
                    {...register("remarks")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => reset(DEFAULT_VALUES)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/employees"))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>

          {canWrite && (
            <div className="flex items-center gap-2.5">
              {!editId && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  onClick={() => setAddAnotherMode(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1e3a5f] dark:border-blue-500 px-4 py-2 text-xs font-semibold text-[#1e3a5f] dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Save & Add Another
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                onClick={() => setAddAnotherMode(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#162d4a] dark:bg-blue-600 dark:hover:bg-blue-700 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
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
