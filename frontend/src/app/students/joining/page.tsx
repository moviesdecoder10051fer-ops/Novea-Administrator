"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, CalendarCheck, Save, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { apiFetch, ApiError } from "@/lib/api";
import { previewStudentProgression } from "@/lib/calculations";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { AcademicYear, Course, Department, InstitutionSettings, PGStudent } from "@/types";

const studentSchema = z
  .object({
    student_id: z.string().trim().optional(),
    registration_number: z.string().trim().min(2, "Registration number is required"),
    admission_number: z.string().trim().min(2, "Admission number is required"),
    full_name: z.string().trim().min(2, "Full name is required"),
    gender: z.enum(["Male", "Female", "Other"]),
    date_of_birth: z.string().min(1, "Date of birth is required"),
    contact_number: z.string().trim().min(7, "Valid contact number is required"),
    email: z.string().trim().email("Valid email address is required"),
    address: z.string().trim().min(3, "Address is required"),
    academic_year: z.string().min(1, "Academic year is required"),
    course: z.string().min(1, "Course is required"),
    department: z.string().min(1, "Department is required"),
    batch_label: z.string().optional(),
    academic_start_date: z.string().min(1, "Academic start date is required"),
    date_of_joining: z.string().min(1, "Date of joining is required"),
    programme_duration_years: z.string().min(1, "Duration is required"),
    progression_exception: z.string().optional(),
    progression_offset_years: z.string().optional(),
    completion_confirmed: z.boolean().optional(),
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
  admission_number: "",
  full_name: "",
  gender: "Male",
  date_of_birth: "",
  contact_number: "",
  email: "",
  address: "",
  academic_year: "",
  course: "",
  department: "",
  batch_label: "2026-2027",
  academic_start_date: "2026-06-01",
  date_of_joining: new Date().toISOString().slice(0, 10),
  programme_duration_years: "3",
  progression_exception: "none",
  progression_offset_years: "0",
  completion_confirmed: false,
  previous_qualification: "MBBS",
  previous_institution: "",
  admission_status: "Confirmed",
  student_status: "Active",
  remarks: "",
};

function StudentEntryInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const { user } = useAuth();
  const { toast } = useToast();

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [calMonth, setCalMonth] = useState(6);
  const [calDay, setCalDay] = useState(1);
  const [loadingRecord, setLoadingRecord] = useState(Boolean(editId));
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [addAnotherMode, setAddAnotherMode] = useState(false);

  const canWrite = user?.role === "admin" || user?.role === "operator";

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const watchedCourse = useWatch({ control, name: "course" });
  const watchedDept = useWatch({ control, name: "department" });
  const watchedStart = useWatch({ control, name: "academic_start_date" });
  const watchedDur = useWatch({ control, name: "programme_duration_years" });
  const watchedOffset = useWatch({ control, name: "progression_offset_years" });
  const watchedConfirmed = useWatch({ control, name: "completion_confirmed" });
  const watchedStatus = useWatch({ control, name: "student_status" });

  const progPreview = useMemo(
    () =>
      previewStudentProgression(
        watchedStart,
        Number(watchedDur || 3),
        Number(watchedOffset || 0),
        Boolean(watchedConfirmed),
        watchedStatus,
        calMonth,
        calDay
      ),
    [watchedStart, watchedDur, watchedOffset, watchedConfirmed, watchedStatus, calMonth, calDay]
  );

  useEffect(() => {
    Promise.all([
      apiFetch<AcademicYear[]>("/academic-years/"),
      apiFetch<Course[]>("/courses/?active_only=true"),
      apiFetch<Department[]>("/departments/?active_only=true"),
      apiFetch<{ institution: InstitutionSettings }>("/settings/"),
    ])
      .then(([ays, crs, depts, settingsRes]) => {
        setAcademicYears(ays);
        setCourses(crs);
        setDepartments(depts);
        if (settingsRes?.institution) {
          setCalMonth(settingsRes.institution.academic_year_start_month || 6);
          setCalDay(settingsRes.institution.academic_year_start_day || 1);
        }
        const current = ays.find((a) => a.is_current);
        if (current && !editId) {
          setValue("academic_year", String(current.id));
          setValue("batch_label", current.label);
          setValue("academic_start_date", current.start_date);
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
          admission_number: stu.admission_number,
          full_name: stu.full_name,
          gender: stu.gender,
          date_of_birth: stu.date_of_birth,
          contact_number: stu.contact_number,
          email: stu.email,
          address: stu.address,
          academic_year: String(stu.academic_year),
          course: String(stu.course),
          department: String(stu.department),
          batch_label: stu.batch_label || stu.academic_year_label || "",
          academic_start_date: stu.academic_start_date || stu.date_of_joining,
          date_of_joining: stu.date_of_joining,
          programme_duration_years: String(stu.programme_duration_years || 3),
          progression_exception: stu.progression_exception || "none",
          progression_offset_years: String(stu.progression_offset_years || 0),
          completion_confirmed: Boolean(stu.completion_confirmed),
          previous_qualification: stu.previous_qualification,
          previous_institution: stu.previous_institution,
          admission_status: stu.admission_status,
          student_status: stu.student_status,
          remarks: stu.remarks || "",
        });
      })
      .catch(() => {
        toast({ title: "Student not found", type: "error" });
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
        programme_duration_years: Number(values.programme_duration_years || 3),
        progression_offset_years: Number(values.progression_offset_years || 0),
      };
      if (editId) {
        const updated = await apiFetch<PGStudent>(`/students/${editId}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ title: "Student updated", description: updated.full_name, type: "success" });
        reset(values);
      } else {
        const created = await apiFetch<PGStudent>("/students/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast({ title: "Student saved", description: `ID: ${created.student_id}`, type: "success" });
        if (addAnotherMode) {
          reset(DEFAULT_VALUES);
        } else {
          router.push("/students");
        }
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to save student.";
      toast({ title: "Validation Error", description: msg, type: "error" });
    }
  };

  if (loadingRecord) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading student record...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {editId ? "Edit Student" : "Add Student"}
        </h2>
        <button
          type="button"
          onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/students"))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {/* Personal Information */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400 border-b border-slate-100 dark:border-slate-800 pb-2 mb-4">
            Personal Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">
                Student ID <span className="font-normal text-slate-400">(Optional — auto-generated)</span>
              </label>
              <input
                type="text"
                placeholder="Auto-generated if blank"
                disabled={Boolean(editId)}
                {...register("student_id")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Registration Number <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="e.g. 0025PG00001"
                {...register("registration_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
              {errors.registration_number && (
                <p className="mt-1 text-xs text-rose-600">{errors.registration_number.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Admission Number <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="e.g. ADM-2026-0001"
                {...register("admission_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
              {errors.admission_number && (
                <p className="mt-1 text-xs text-rose-600">{errors.admission_number.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Full Name <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="Enter student full name"
                {...register("full_name")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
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
                placeholder="e.g. 0800000001"
                {...register("contact_number")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.contact_number && <p className="mt-1 text-xs text-rose-600">{errors.contact_number.message}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Email <span className="text-rose-600">*</span></label>
              <input
                type="email"
                placeholder="student@institution.example.org"
                {...register("email")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>}
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Address <span className="text-rose-600">*</span></label>
              <textarea
                rows={2}
                placeholder="Enter residential or hostel address"
                {...register("address")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.address && <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>}
            </div>
          </div>
        </section>

        {/* Academic Information */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400 border-b border-slate-100 dark:border-slate-800 pb-2 mb-4">
            Academic Information
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Course / Programme <span className="text-rose-600">*</span></label>
              <SearchableSelect
                value={watchedCourse || ""}
                onChange={(val) => {
                  setValue("course", val, { shouldDirty: true, shouldValidate: true });
                  const found = courses.find((c) => String(c.id) === val);
                  if (found) {
                    setValue("department", String(found.department), { shouldDirty: true });
                    setValue("programme_duration_years", String(found.duration_years || 3), { shouldDirty: true });
                  }
                }}
                options={courses.map((c) => ({ value: String(c.id), label: `${c.name} (${c.code})` }))}
                placeholder="Select Course"
              />
              {errors.course && <p className="mt-1 text-xs text-rose-600">{errors.course.message}</p>}
            </div>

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
              <label className="block text-xs font-semibold mb-1">Admission Academic Year <span className="text-rose-600">*</span></label>
              <select
                {...register("academic_year")}
                onChange={(e) => {
                  const val = e.target.value;
                  setValue("academic_year", val, { shouldDirty: true });
                  const found = academicYears.find((a) => String(a.id) === val);
                  if (found) {
                    setValue("batch_label", found.label, { shouldDirty: true });
                    setValue("academic_start_date", found.start_date, { shouldDirty: true });
                  }
                }}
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
              <label className="block text-xs font-semibold mb-1">Batch</label>
              <input
                type="text"
                placeholder="e.g. 2026-2027"
                {...register("batch_label")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Academic Start Date <span className="text-rose-600">*</span></label>
              <input
                type="date"
                {...register("academic_start_date")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.academic_start_date && (
                <p className="mt-1 text-xs text-rose-600">{errors.academic_start_date.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Date of Joining <span className="text-rose-600">*</span></label>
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
              <label className="block text-xs font-semibold mb-1">Programme Duration (Years) <span className="text-rose-600">*</span></label>
              <input
                type="number"
                min="1"
                max="8"
                {...register("programme_duration_years")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Student Status <span className="text-rose-600">*</span></label>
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

            {/* Auto-Calculated Academic Year Card */}
            <div
              className={`md:col-span-2 rounded-lg border px-4 py-3 flex items-center gap-3 ${
                progPreview.reviewRequired
                  ? "border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30"
                  : "border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30"
              }`}
            >
              <CalendarCheck className="h-5 w-5 text-[#153e75] dark:text-blue-400 shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  Automatically Calculated Current Academic Year &amp; Study Year
                </p>
                <p className="text-sm font-bold text-[#153e75] dark:text-blue-300">
                  {progPreview.display}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-500">Previous Qualification <span className="text-rose-600">*</span></label>
              <input
                type="text"
                {...register("previous_qualification")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-500">Previous Institution <span className="text-rose-600">*</span></label>
              <input
                type="text"
                placeholder="Previous college or university"
                {...register("previous_institution")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
              {errors.previous_institution && (
                <p className="mt-1 text-xs text-rose-600">{errors.previous_institution.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-500">Progression Exception (Optional)</label>
              <select
                {...register("progression_exception")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="none">None</option>
                <option value="late_admission">Late Admission</option>
                <option value="academic_interruption">Academic Interruption</option>
                <option value="repeated_year">Repeated Year</option>
                <option value="deferred_progression">Deferred Progression</option>
                <option value="transfer">Transfer Student</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-500">Year Adjustment Offset (Optional)</label>
              <input
                type="number"
                min="-4"
                max="4"
                {...register("progression_offset_years")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1 text-slate-500">Remarks (Optional)</label>
              <textarea
                rows={2}
                placeholder="Optional notes"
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
            onClick={() => (isDirty ? setCancelConfirm(true) : router.push("/students"))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          {canWrite && (
            <div className="flex items-center gap-2.5">
              {!editId && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  onClick={() => setAddAnotherMode(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#153e75] dark:border-blue-500 px-4 py-2 text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 disabled:opacity-60"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Save &amp; Add Another
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                onClick={() => setAddAnotherMode(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {isSubmitting ? "Saving..." : editId ? "Update Student" : "Save Student"}
              </button>
            </div>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={cancelConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes in this student form. Are you sure you want to leave?"
        confirmLabel="Discard Changes"
        variant="danger"
        onConfirm={() => router.push("/students")}
        onCancel={() => setCancelConfirm(false)}
      />
    </div>
  );
}

export default function StudentJoiningPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading form...</div>}>
        <StudentEntryInner />
      </Suspense>
    </AppShell>
  );
}
