"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ExportFormat, ExportScope } from "@/components/reports/ReportExportMenu";
import { SimpleReportColumn, SimpleReportTable } from "@/components/reports/SimpleReportTable";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { AcademicYear, Course, Department, PGStudent } from "@/types";

interface StudentReportResponse {
  records: PGStudent[];
  total_count: number;
  total_records?: number;
  filtered_count?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
}

export default function StudentReportPage() {
  const [records, setRecords] = useState<PGStudent[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [studentStatus, setStudentStatus] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [totalRecords, setTotalRecords] = useState(0);
  const [filteredCount, setFilteredCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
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
      const qs = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (search.trim()) qs.set("search", search.trim());
      if (dateFrom) qs.set("date_from", dateFrom);
      if (dateTo) qs.set("date_to", dateTo);
      if (academicYearId) qs.set("academic_year", academicYearId);
      if (courseId) qs.set("course", courseId);
      if (departmentId) qs.set("department", departmentId);
      if (studentStatus) qs.set("student_status", studentStatus);
      const data = await apiFetch<StudentReportResponse>(`/reports/students/?${qs.toString()}`);
      setRecords(data.records || []);
      setTotalRecords(data.total_records ?? data.total_count ?? 0);
      setFilteredCount(data.filtered_count ?? data.total_count ?? 0);
      setTotalPages(data.total_pages ?? 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load student report.");
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo, academicYearId, courseId, departmentId, studentStatus, page, pageSize]);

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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (academicYearId) count++;
    if (courseId) count++;
    if (departmentId) count++;
    if (studentStatus) count++;
    return count;
  }, [academicYearId, courseId, departmentId, studentStatus]);

  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setAcademicYearId("");
    setCourseId("");
    setDepartmentId("");
    setStudentStatus("");
    setSelectedIds([]);
    setPage(1);
  };

  const handleExport = async (
    fmt: ExportFormat,
    scope: ExportScope,
    visibleColumnKeys: string[]
  ) => {
    setExportingFormat(fmt);
    setErrorMsg(null);
    try {
      await downloadExportFile(
        "/exports/students/",
        {
          format: fmt,
          scope,
          selected_ids: scope === "selected" ? selectedIds : [],
          columns: visibleColumnKeys,
          search: search.trim() || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          academic_year: academicYearId || undefined,
          course: courseId || undefined,
          department: departmentId || undefined,
          student_status: studentStatus || undefined,
          page,
          page_size: pageSize,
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
    <div className="space-y-2.5">
      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Academic Year
        </label>
        <select
          value={academicYearId}
          onChange={(e) => {
            setAcademicYearId(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Academic Year"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Academic Years</option>
          {academicYears.map((ay) => (
            <option key={ay.id} value={String(ay.id)}>
              {ay.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Course
        </label>
        <select
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Course"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Department
        </label>
        <select
          value={departmentId}
          onChange={(e) => {
            setDepartmentId(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Department"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={String(d.id)}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Student Status
        </label>
        <select
          value={studentStatus}
          onChange={(e) => {
            setStudentStatus(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Student Status"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Completed">Completed</option>
          <option value="Discontinued">Discontinued</option>
        </select>
      </div>
    </div>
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
          columns={columns}
          rows={records}
          getRowId={(r) => r.id}
          loading={loading}
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search records..."
          dateFrom={dateFrom}
          onDateFromChange={(val) => {
            setDateFrom(val);
            setPage(1);
          }}
          dateTo={dateTo}
          onDateToChange={(val) => {
            setDateTo(val);
            setPage(1);
          }}
          filters={filterControls}
          activeFilterCount={activeFilterCount}
          onClearFilters={clearFilters}
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          onExport={handleExport}
          exportingFormat={exportingFormat}
          emptyMessage="No matching student records found."
          serverPagination={{
            page,
            pageSize,
            totalPages,
            filteredCount,
            totalRecords,
            onPageChange: (nextPage) => setPage(nextPage),
            onPageSizeChange: (nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            },
          }}
        />
      </div>
    </AppShell>
  );
}
