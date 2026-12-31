"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ExportFormat, ExportScope } from "@/components/reports/ReportExportMenu";
import { SimpleReportColumn, SimpleReportTable } from "@/components/reports/SimpleReportTable";
import { TableStatusBadge } from "@/components/table/TableStatusBadge";
import { formatDisplayDate } from "@/components/table/tableColumnUtils";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { AcademicYear, Course, Department, PGStudent } from "@/types";

interface StudentReportResponse {
  records: PGStudent[];
  available_batches?: string[];
  total_count: number;
  total_records?: number;
  filtered_count?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
}

export default function StudentReportPage() {
  const [records, setRecords] = useState<PGStudent[]>([]);
  const [availableBatches, setAvailableBatches] = useState<string[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedBatches, setSelectedBatches] = useState<string[]>([]);
  const [studyYearFilter, setStudyYearFilter] = useState("");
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
      if (selectedBatches.length > 0) qs.set("batches", selectedBatches.join(","));
      if (studyYearFilter) qs.set("study_year", studyYearFilter);
      if (academicYearId) qs.set("academic_year", academicYearId);
      if (courseId) qs.set("course", courseId);
      if (departmentId) qs.set("department", departmentId);
      if (studentStatus) qs.set("student_status", studentStatus);
      const data = await apiFetch<StudentReportResponse>(`/reports/students/?${qs.toString()}`);
      setRecords(data.records || []);
      if (data.available_batches) setAvailableBatches(data.available_batches);
      setTotalRecords(data.total_records ?? data.total_count ?? 0);
      setFilteredCount(data.filtered_count ?? data.total_count ?? 0);
      setTotalPages(data.total_pages ?? 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load student report.");
    } finally {
      setLoading(false);
    }
  }, [
    search,
    dateFrom,
    dateTo,
    selectedBatches,
    studyYearFilter,
    academicYearId,
    courseId,
    departmentId,
    studentStatus,
    page,
    pageSize,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadRecords();
    }, 180);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const columns = useMemo<SimpleReportColumn<PGStudent>[]>(
    () => [
      {
        key: "sl_no",
        label: "Sl. No.",
        align: "center",
        sortable: false,
        accessor: (_r, idx) => (page - 1) * pageSize + idx + 1,
      },
      { key: "student_id", label: "Student ID", accessor: (r) => r.student_id },
      { key: "registration_number", label: "Registration No.", accessor: (r) => r.registration_number || "" },
      { key: "full_name", label: "Full Name", accessor: (r) => r.full_name },
      {
        key: "batch",
        label: "Batch",
        align: "center",
        accessor: (r) => r.calculated_batch?.batch || r.batch_label || "",
      },
      {
        key: "current_study_year",
        label: "Current Study Year",
        align: "center",
        accessor: (r) => r.calculated_progression?.study_year_label || "",
      },
      { key: "course_name", label: "Course", accessor: (r) => r.course_name || "" },
      { key: "department_name", label: "Department", accessor: (r) => r.department_name || "" },
      {
        key: "date_of_joining",
        label: "Joining Date",
        align: "center",
        accessor: (r) => formatDisplayDate(r.date_of_joining),
      },
      {
        key: "student_status",
        label: "Status",
        align: "center",
        accessor: (r) => r.student_status,
        render: (r) => <TableStatusBadge status={r.student_status} />,
      },
      {
        key: "academic_year_label",
        label: "Admission Academic Year",
        defaultVisible: false,
        accessor: (r) => r.academic_year_label || "",
      },
      {
        key: "current_academic_year",
        label: "Current Academic Year",
        defaultVisible: false,
        accessor: (r) => r.calculated_progression?.current_academic_period || "",
      },
      {
        key: "course_duration",
        label: "Course Duration",
        defaultVisible: false,
        accessor: (r) => r.calculated_batch?.duration_display || "",
      },
      {
        key: "expected_completion_date",
        label: "Expected Completion Date",
        defaultVisible: false,
        accessor: (r) => formatDisplayDate(r.calculated_batch?.expected_completion_date),
      },
      { key: "admission_number", label: "Admission No.", defaultVisible: false, accessor: (r) => r.admission_number || "" },
      { key: "specialization", label: "Specialization", defaultVisible: false, accessor: (r) => r.specialization || "" },
      { key: "admission_status", label: "Admission Status", defaultVisible: false, accessor: (r) => r.admission_status || "" },
      { key: "contact_number", label: "Mobile Number", defaultVisible: false, accessor: (r) => r.contact_number || "" },
      { key: "email", label: "Email", defaultVisible: false, accessor: (r) => r.email || "" },
      { key: "gender", label: "Gender", defaultVisible: false, accessor: (r) => r.gender || "" },
      { key: "remarks", label: "Remarks", defaultVisible: false, accessor: (r) => r.remarks || "" },
    ],
    [page, pageSize]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedBatches.length > 0) count++;
    if (studyYearFilter) count++;
    if (academicYearId) count++;
    if (courseId) count++;
    if (departmentId) count++;
    if (studentStatus) count++;
    return count;
  }, [selectedBatches, studyYearFilter, academicYearId, courseId, departmentId, studentStatus]);

  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setSelectedBatches([]);
    setStudyYearFilter("");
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
      const exportCols = visibleColumnKeys.filter((k) => k !== "sl_no");
      await downloadExportFile(
        "/exports/students/",
        {
          format: fmt,
          scope,
          selected_ids: scope === "selected" ? selectedIds : [],
          columns: exportCols,
          search: search.trim() || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          batches: selectedBatches.length > 0 ? selectedBatches.join(",") : undefined,
          study_year: studyYearFilter || undefined,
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

  const toggleBatch = (b: string) => {
    setSelectedBatches((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
    setSelectedIds([]);
    setPage(1);
  };

  const filterControls = (
    <div className="space-y-2.5 sm:col-span-2">
      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Batch ({selectedBatches.length > 0 ? `${selectedBatches.length} selected` : "All Batches"})
        </label>
        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 p-1.5">
          {availableBatches.length === 0 ? (
            <span className="text-[11px] text-slate-400">No batches</span>
          ) : (
            availableBatches.map((b) => {
              const active = selectedBatches.includes(b);
              return (
                <button
                  key={b}
                  type="button"
                  data-testid={`batch-filter-${b}`}
                  onClick={() => toggleBatch(b)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors ${
                    active
                      ? "bg-[#153e75] text-white border-[#153e75]"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700"
                  }`}
                >
                  {b}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Current Study Year
          </label>
          <select
            value={studyYearFilter}
            onChange={(e) => {
              setStudyYearFilter(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Current Study Year"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Study Years</option>
            {["Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Completed"].map((sy) => (
              <option key={sy} value={sy}>
                {sy}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Admission Academic Year
          </label>
          <select
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Academic Year"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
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
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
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
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-2">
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
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Completed">Completed</option>
            <option value="Discontinued">Discontinued</option>
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <AppShell>
      <div className="space-y-4">
        {errorMsg && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs text-red-700 dark:text-red-300 shrink-0">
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
          onReset={clearFilters}
          onRefresh={loadRecords}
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
