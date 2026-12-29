"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { SimpleReportColumn, SimpleReportTable } from "@/components/reports/SimpleReportTable";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { Department, Designation } from "@/types";

interface ApplicationRow {
  id: number;
  reference_number: string;
  status: string;
  applicant_name: string;
  applicant_email: string;
  applicant_contact: string;
  department_name: string;
  designation_title: string;
  job_title: string | null;
  publications_count: number | null;
  submitted_at: string;
  converted_employee_code: string | null;
}

const APPLICATION_STATUSES = [
  "Submitted",
  "Under Review",
  "Shortlisted",
  "Interview Scheduled",
  "Interview Completed",
  "Selected",
  "Waitlisted",
  "Rejected",
  "Offer Issued",
  "Offer Accepted",
  "Document Verification",
  "Joining Confirmed",
  "Converted to Employee",
  "Withdrawn",
];

export default function HRReportPage() {
  const [records, setRecords] = useState<ApplicationRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "pdf" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ results: Department[] } | Department[]>("/departments/")
      .then((d) => setDepartments(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{ results: Designation[] } | Designation[]>("/designations/")
      .then((d) => setDesignations(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ page_size: "500" });
      if (search.trim()) qs.set("search", search.trim());
      if (departmentId) qs.set("department", departmentId);
      if (designationId) qs.set("designation", designationId);
      if (statusFilter) qs.set("status", statusFilter);
      const data = await apiFetch<{ results?: ApplicationRow[] } | ApplicationRow[]>(
        `/recruitment/applications/?${qs.toString()}`
      );
      setRecords(Array.isArray(data) ? data : data.results || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load HR report.");
    } finally {
      setLoading(false);
    }
  }, [search, departmentId, designationId, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadRecords();
    }, 180);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const columns = useMemo<SimpleReportColumn<ApplicationRow>[]>(
    () => [
      { key: "reference_number", label: "Reference No.", accessor: (r) => r.reference_number },
      { key: "applicant_name", label: "Applicant Name", accessor: (r) => r.applicant_name },
      { key: "job_opening_title", label: "Job Opening", accessor: (r) => r.job_title || "General Application" },
      { key: "department_name", label: "Department", accessor: (r) => r.department_name || "" },
      { key: "designation_title", label: "Designation", accessor: (r) => r.designation_title || "" },
      {
        key: "status",
        label: "Status",
        align: "center",
        accessor: (r) => r.status,
        render: (r) => (
          <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            {r.status}
          </span>
        ),
      },
      { key: "contact_number", label: "Contact Number", accessor: (r) => r.applicant_contact || "" },
      { key: "email", label: "Email", defaultVisible: false, accessor: (r) => r.applicant_email || "" },
      {
        key: "publications_count",
        label: "Publications",
        align: "center",
        defaultVisible: false,
        accessor: (r) => (r.publications_count ?? ""),
      },
      {
        key: "submitted_at",
        label: "Submitted At",
        align: "center",
        accessor: (r) => (r.submitted_at ? r.submitted_at.slice(0, 10) : ""),
      },
      {
        key: "converted_employee_id",
        label: "Converted Employee ID",
        defaultVisible: false,
        accessor: (r) => r.converted_employee_code || "",
      },
    ],
    []
  );

  const hasActiveFilters = Boolean(search || departmentId || designationId || statusFilter);

  const clearFilters = () => {
    setSearch("");
    setDepartmentId("");
    setDesignationId("");
    setStatusFilter("");
    setSelectedIds([]);
  };

  const handleExport = async (fmt: "xlsx" | "pdf", visibleColumnKeys: string[]) => {
    setExportingFormat(fmt);
    setErrorMsg(null);
    try {
      await downloadExportFile(
        "/recruitment/reports/export/",
        {
          format: fmt,
          scope: selectedIds.length > 0 ? "selected" : "filtered",
          selected_ids: selectedIds,
          columns: visibleColumnKeys,
          search: search.trim() || undefined,
          department: departmentId || undefined,
          designation: designationId || undefined,
          status: statusFilter || undefined,
          report_title: "HR Recruitment Applications Report",
          orientation: "landscape",
        },
        `hr_applications_report.${fmt}`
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
        value={designationId}
        onChange={(e) => {
          setDesignationId(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Designation"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Designations</option>
        {designations.map((d) => (
          <option key={d.id} value={String(d.id)}>
            {d.title}
          </option>
        ))}
      </select>

      <select
        value={statusFilter}
        onChange={(e) => {
          setStatusFilter(e.target.value);
          setSelectedIds([]);
        }}
        aria-label="Filter by Application Status"
        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
      >
        <option value="">All Statuses</option>
        {APPLICATION_STATUSES.map((st) => (
          <option key={st} value={st}>
            {st}
          </option>
        ))}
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
          tableKey="hr_report"
          title="HR Report"
          subtitle="Filter recruitment applications, customize visible columns, and export Excel or PDF."
          columns={columns}
          rows={records}
          getRowId={(r) => r.id}
          loading={loading}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by ref no., applicant, job..."
          filters={filterControls}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          onExportExcel={(cols) => handleExport("xlsx", cols)}
          onExportPdf={(cols) => handleExport("pdf", cols)}
          exportingFormat={exportingFormat}
          emptyMessage="No matching recruitment applications found."
        />
      </div>
    </AppShell>
  );
}
