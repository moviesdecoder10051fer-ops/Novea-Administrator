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
import type { AcademicYear, Course, Department, PGStudent } from "@/types";

const studentSchema = z
  .object({
    student_id: z.string().trim().optional(),
    registration_number: z.string().trim().min(2, "Registration number is required"),
    full_name: z.string().trim().min(2, "Full name is required"),
    date_of_birth: z.string().min(1, "Date of birth is required"),
    gender: z.enum(["Male", "Female", "Other"]),
    contact_number: z.string().trim().min(7, "Valid contact number is required"),
    email: z.string().trim().email("Valid email address is required"),
    address: z.string().trim().min(3, "Address is required"),
    academic_year: z.string().min(1, "Academic year is required"),
    admission_number: z.string().trim().min(2, "Admission number is required"),
    course: z.string().min(1, "Course is required"),
    department: z.string().min(1, "Department is required"),
    specialization: z.string().optional(),
    date_of_joining: z.string().min(1, "Date of joining is required"),
    previous_qualification: z.string().trim().min(1, "Previous qualification is required"),
    previous_institution: z.string().trim().min(1, "Previous institution is required"),
    admission_status: z.string().min(1, "Admission status is required"),
    student_status: z.string().min(1, "Student status is required"),
    remarks: z.string().optional(),
  })
  .refine(
    (data) => {
      if (!data.date_of_birth || !data.date_of_joining) return true;
      return new Date(data.date_of_joining) > new Date(data.date_of_birth);
    },
    { message: "Date of joining must be after date of birth", path: ["date_of_joining"] }
  );

type StudentFormValues = z.infer<typeof studentSchema>;

const DEFAULT_VALUES: StudentFormValues = {
  student_id: "",
  registration_number: "",
  full_name: "",
  date_of_birth: "",
  gender: "Male",
  contact_number: "",
  email: "",
  address: "",
  academic_year: "",
  admission_number: "",
  course: "",
  department: "",
  specialization: "",
  date_of_joining: new Date().toISOString().slice(0, 10),
  previous_qualification: "MBBS",
  previous_institution: "",
  admission_status: "Confirmed",
  student_status: "Active",
  remarks: "",
};

function PGStudentJoiningInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const { user } = useAuth();
  const { toast } = useToast();

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [personalOpen, setPersonalOpen] = useState(true);
  const [academicOpen, setAcademicOpen] = useState(true);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [addAnotherMode, setAddAnotherMode] = useState(false);

  const canWrite = user?.role === "admin" || user?.role === "operator";

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    Promise.all([
      apiFetch<AcademicYear[]>("/academic-years/"),
      apiFetch<Course[]>("/courses/?active_only=true"),
      apiFetch<Department[]>("/departments/?active_only=true"),
    ])
      .then(([ays, crs, depts]) => {
        setAcademicYears(ays);
        setCourses(crs);
        setDepartments(depts);
        const current = ays.find((a) => a.is_current);
        if (current && !editId) {
          setValue("academic_year", String(current.id));
        }
      })
      .catch(() => {});
  }, [editId, setValue]);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoadingRecord(true);
        return apiFetch<PGStudent>(`/students/${editId}/`);
      })
      .then((stu) => {
        if (!active) return;
        reset({
          student_id: stu.student_id,
          registration_number: stu.registration_number,
          full_name: stu.full_name,
          date_of_birth: stu.date_of_birth,
          gender: stu.gender,
          contact_number: stu.contact_number,
          email: stu.email,
          address: stu.address,
          academic_year: String(stu.academic_year),
          admission_number: stu.admission_number,
          course: String(stu.course),
          department: String(stu.department),
          specialization: stu.specialization || "",
          date_of_joining: stu.date_of_joining,
          previous_qualification: stu.previous_qualification,
          previous_institution: stu.previous_institution,
          admission_status: stu.admission_status,
          student_status: stu.student_status,
          remarks: stu.remarks || "",
        });
      })
      .catch(() => {
        toast({ title: "PG student not found", type: "error" });
        router.push("/students");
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

  const onSubmit = async (values: StudentFormValues) => {
    if (!canWrite) {
      toast({ title: "Permission denied", description: "Viewers cannot modify records.", type: "error" });
      return;
    }
    try {
      const payload = {
        ...values,
        academic_year: Number(values.academic_year),
        course: Number(values.course),
        department: Number(values.department),
      };
      if (editId) {
        const updated = await apiFetch<PGStudent>(`/students/${editId}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSavedBanner(`Updated PG Student ${updated.student_id} (${updated.full_name}).`);
        toast({ title: "Student updated", description: updated.full_name, type: "success" });
        reset(values);
      } else {
        const created = await apiFetch<PGStudent>("/students/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSavedBanner(`Created PG Student ${created.student_id} (${created.full_name}).`);
        toast({ title: "PG Student saved", description: `ID: ${created.student_id}`, type: "success" });
        if (addAnotherMode) {
          reset(DEFAULT_VALUES);
        } else {
          router.push("/students");
        }
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to save PG student.";
      toast({ title: "Validation Error", description: msg, type: "error" });
    }
  };

  if (loadingRecord) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading PG student record...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">
            {editId ? "Edit PG Student Record" : "PG Student Joining Form"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Structured data ready for future approved joining forms, certificates, and mark sheets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/students"))}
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
        {/* Personal Info */}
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
                    Student ID <span className="font-normal text-slate-400">(Leave blank for auto ID)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank (e.g. PG-2025-0001)"
                    disabled={Boolean(editId)}
                    {...register("student_id")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60 focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Registration Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. 0025PG00001 (leading zeros preserved)"
                    {...register("registration_number")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                  {errors.registration_number && (
                    <p className="mt-1 text-xs text-rose-600">{errors.registration_number.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    placeholder="Enter student full name"
                    {...register("full_name")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                  {errors.full_name && <p className="mt-1 text-xs text-rose-600">{errors.full_name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    {...register("date_of_birth")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
                  />
                  {errors.date_of_birth && <p className="mt-1 text-xs text-rose-600">{errors.date_of_birth.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Gender *</label>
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
                  <label className="block text-xs font-semibold mb-1">Contact Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. 0800000001"
                    {...register("contact_number")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.contact_number && <p className="mt-1 text-xs text-rose-600">{errors.contact_number.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Email Address *</label>
                  <input
                    type="email"
                    placeholder="student@institution.example.org"
                    {...register("email")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Address *</label>
                  <textarea
                    rows={2}
                    placeholder="Enter residential or hostel address"
                    {...register("address")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Academic Info */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => setAcademicOpen((o) => !o)}
            className="flex w-full items-center justify-between px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left"
          >
            <span className="text-sm font-semibold">2. Academic & Joining Information</span>
            <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${academicOpen ? "rotate-0" : "-rotate-90"}`} />
          </button>

          <AnimatePresence initial={false}>
            {academicOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Academic Year *</label>
                  <select
                    {...register("academic_year")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Select Academic Year</option>
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>
                        {ay.label} {ay.is_current ? "(Current)" : ""}
                      </option>
                    ))}
                  </select>
                  {errors.academic_year && <p className="mt-1 text-xs text-rose-600">{errors.academic_year.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Admission Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. ADM-2025-00001"
                    {...register("admission_number")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                  {errors.admission_number && (
                    <p className="mt-1 text-xs text-rose-600">{errors.admission_number.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Course / Programme *</label>
                  <select
                    {...register("course")}
                    onChange={(e) => {
                      const val = e.target.value;
                      setValue("course", val, { shouldDirty: true });
                      const found = courses.find((c) => String(c.id) === val);
                      if (found) setValue("department", String(found.department), { shouldDirty: true });
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Select Course</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                  {errors.course && <p className="mt-1 text-xs text-rose-600">{errors.course.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Department *</label>
                  <select
                    {...register("department")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  {errors.department && <p className="mt-1 text-xs text-rose-600">{errors.department.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Specialization</label>
                  <input
                    type="text"
                    placeholder="e.g. Cardiology Track"
                    {...register("specialization")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Date of Joining *</label>
                  <input
                    type="date"
                    {...register("date_of_joining")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.date_of_joining && (
                    <p className="mt-1 text-xs text-rose-600">{errors.date_of_joining.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Previous Qualification *</label>
                  <input
                    type="text"
                    placeholder="e.g. MBBS, BDS, M.Sc"
                    {...register("previous_qualification")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.previous_qualification && (
                    <p className="mt-1 text-xs text-rose-600">{errors.previous_qualification.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Previous Institution *</label>
                  <input
                    type="text"
                    placeholder="Enter university / college name"
                    {...register("previous_institution")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  {errors.previous_institution && (
                    <p className="mt-1 text-xs text-rose-600">{errors.previous_institution.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Admission Status *</label>
                  <select
                    {...register("admission_status")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="Confirmed">Confirmed</option>
                    <option value="Provisional">Provisional</option>
                    <option value="Pending">Pending</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Student Status *</label>
                  <select
                    {...register("student_status")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Discontinued">Discontinued</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Remarks</label>
                  <textarea
                    rows={2}
                    placeholder="Optional notes"
                    {...register("remarks")}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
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
              onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/students"))}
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
                {isSubmitting ? "Saving..." : editId ? "Update Student" : "Save PG Student"}
              </button>
            </div>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={cancelConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes in this PG student form. Are you sure you want to leave?"
        confirmLabel="Discard Changes"
        variant="danger"
        onConfirm={() => router.push("/students")}
        onCancel={() => setCancelConfirm(false)}
      />
    </div>
  );
}

export default function PGStudentJoiningPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading form...</div>}>
        <PGStudentJoiningInner />
      </Suspense>
    </AppShell>
  );
}
