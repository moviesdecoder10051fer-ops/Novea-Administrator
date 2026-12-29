"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SimpleReportColumn, SimpleReportTable } from "@/components/reports/SimpleReportTable";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { AcademicYear, Course, Department, PGStudent } from "@/types";

interface StudentReportResponse {
  records: PGStudent[];
  total_count: number;
}

export default function StudentReportPage() {
  const [records, setRecords] = useState<PGStudent[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [search, setSearch] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [studentStatus, setStudentStatus] = useState("");

  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "pdf" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ results: AcademicYear[] } | AcademicYear[]>("/academic-years/")
      .then((d) => setAcademicYears(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{ results: Course[] } | Course[]>("/courses/")
      .then((d) => setCourses(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{ results: Department[] } | Department[]>("/departments/")
      .then((d) => setDepartments(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (academicYearId) qs.set("academic_year", academicYearId);
      if (courseId) qs.set("course", courseId);
      if (departmentId) qs.set("department", departmentId);
      if (studentStatus) qs.set("student_status", studentStatus);
      const data = await apiFetch<StudentReportResponse>(`/reports/students/?${qs.toString()}`);
      setRecords(data.records || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load student report.");
    } finally {
      setLoading(false);
    }
  }, [search, academicYearId, courseId, departmentId, studentStatus]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadRecords();
    }, 180);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const columns = useMemo<SimpleReportColumn<PGStudent>[]>(
    () => [
      { key: "student_id", label: "Student ID", accessor: (r) => r.student_id },
      { key: "registration_number", label: "Registration No.", accessor: (r) => r.registration_number || "" },
      { key: "admission_number", label: "Admission No.", defaultVisible: false, accessor: (r) => r.admission_number || "" },
      { key: "full_name", label: "Full Name", accessor: (r) => r.full_name },
      { key: "academic_year_label", label: "Academic Year", accessor: (r) => r.academic_year_label || "" },
      {
        key: "calculated_academic_year",
        label: "Current Study Year",
        accessor: (r) => r.calculated_progression?.display || "",
      },
      { key: "course_name", label: "Course", accessor: (r) => r.course_name || "" },
      { key: "department_name", label: "Department", accessor: (r) => r.department_name || "" },
      { key: "specialization", label: "Specialization", defaultVisible: false, accessor: (r) => r.specialization || "" },
      { key: "date_of_joining", label: "Date of Joining", align: "center", accessor: (r) => r.date_of_joining || "" },
      {
        key: "student_status",
        label: "Student Status",
        align: "center",
        accessor: (r) => r.student_status,
        render: (r) => (
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              r.student_status === "Active"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {r.student_status}
          </span>
        ),
      },
      { key: "admission_status", label: "Admission Status", defaultVisible: false, accessor: (r) => r.admission_status || "" },
      { key: "contact_number", label: "Contact Number", defaultVisible: false, accessor: (r) => r.contact_number || "" },
      { key: "email", label: "Email", defaultVisible: false, accessor: (r) => r.email || "" },
      { key: "gender", label: "Gender", defaultVisible: false, accessor: (r) => r.gender || "" },
      { key: "remarks", label: "Remarks", defaultVisible: false, accessor: (r) => r.remarks || "" },
    ],
    []
  );

  const hasActiveFilters = Boolean(search || academicYearId || courseId || departmentId || studentStatus);

  const clearFilters = () => {
    setSearch("");
    setAcademicYearId("");
    setCourseId("");
    setDepartmentId("");
    setStudentStatus("");
    setSelectedIds([]);
  };

  const handleExport = async (fmt: "xlsx" | "pdf", visibleColumnKeys: string[]) => {
    setExportingFormat(fmt);
    setErrorMsg(null);
    try {
      await downloadExportFile(
        "/exports/students/",
        {
          format: fmt,
          scope: selectedIds.length > 0 ? "selected" : "filtered",
          selected_ids: selectedIds,
          columns: visibleColumnKeys,
          search: search.trim() || undefined,
          academic_year: academicYearId || undefined,
          course: courseId || undefined,
          department: departmentId || undefined,
          student_status: studentStatus || undefined,
          report_title: "Student Master Report",
          orientation: "landscape",
        },
        `student_report.${fmt}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  const filterControls = (
    <>
      <select
        value={academicYearId}
        onChange={(e) => {
          setAcademicYearId(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Academic Year"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Academic Years</option>
        {academicYears.map((ay) => (
          <option key={ay.id} value={String(ay.id)}>
            {ay.label}
          </option>
        ))}
      </select>

      <select
        value={courseId}
        onChange={(e) => {
          setCourseId(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Course"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Courses</option>
        {courses.map((c) => (
          <option key={c.id} value={String(c.id)}>
            {c.name}
          </option>
        ))}
      </select>

      <select
        value={departmentId}
        onChange={(e) => {
          setDepartmentId(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Department"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Departments</option>
        {departments.map((d) => (
          <option key={d.id} value={String(d.id)}>
            {d.name}
          </option>
        ))}
      </select>

      <select
        value={studentStatus}
        onChange={(e) => {
          setStudentStatus(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Student Status"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Statuses</option>
        <option value="Active">Active</option>
        <option value="Completed">Completed</option>
        <option value="Discontinued">Discontinued</option>
      </select>
    </>
  );

  return (
    <AppShell>
      <div className="space-y-3">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
        <SimpleReportTable
          tableKey="student_report"
          title="Student Report"
          subtitle="Filter student records, customize visible columns, and export Excel or PDF."
          columns={columns}
          rows={records}
          getRowId={(r) => r.id}
          loading={loading}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by ID, reg no., name, course..."
          filters={filterControls}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          onExportExcel={(cols) => handleExport("xlsx", cols)}
          onExportPdf={(cols) => handleExport("pdf", cols)}
          exportingFormat={exportingFormat}
          emptyMessage="No matching student records found."
        />
      </div>
    </AppShell>
  );
}
