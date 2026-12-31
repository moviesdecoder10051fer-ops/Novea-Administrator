"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { TableStatusBadge } from "@/components/table/TableStatusBadge";
import { formatDisplayDate } from "@/components/table/tableColumnUtils";
import { ExportFormat, ExportScope } from "@/components/reports/ReportExportMenu";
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

interface ApplicationPaginatedResponse {
  results?: ApplicationRow[];
  total_records?: number;
  filtered_count?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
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
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [applicationSource, setApplicationSource] = useState("");
  const [experienceType, setExperienceType] = useState("");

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
      const qs = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (search.trim()) qs.set("search", search.trim());
      if (dateFrom) qs.set("date_from", dateFrom);
      if (dateTo) qs.set("date_to", dateTo);
      if (departmentId) qs.set("department", departmentId);
      if (designationId) qs.set("designation", designationId);
      if (statusFilter) qs.set("status", statusFilter);
      if (applicationSource) qs.set("application_source", applicationSource);
      if (experienceType) qs.set("experience_type", experienceType);
      const data = await apiFetch<ApplicationPaginatedResponse | ApplicationRow[]>(
        `/recruitment/applications/?${qs.toString()}`
      );
      if (Array.isArray(data)) {
        setRecords(data);
        setTotalRecords(data.length);
        setFilteredCount(data.length);
        setTotalPages(1);
      } else {
        const rows = data.results || [];
        setRecords(rows);
        setTotalRecords(data.total_records ?? rows.length);
        setFilteredCount(data.filtered_count ?? rows.length);
        setTotalPages(data.total_pages ?? 1);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load HR report.");
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo, departmentId, designationId, statusFilter, applicationSource, experienceType, page, pageSize]);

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
        render: (r) => <TableStatusBadge status={r.status} />,
      },
      { key: "contact_number", label: "Mobile No.", accessor: (r) => r.applicant_contact || "" },
      { key: "email", label: "Email", defaultVisible: false, accessor: (r) => r.applicant_email || "" },
      {
        key: "publications_count",
        label: "Publications",
        align: "right",
        defaultVisible: false,
        accessor: (r) => r.publications_count ?? "",
      },
      {
        key: "submitted_at",
        label: "Submitted Date",
        align: "center",
        accessor: (r) => formatDisplayDate(r.submitted_at ? r.submitted_at.slice(0, 10) : ""),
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

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (departmentId) count++;
    if (designationId) count++;
    if (statusFilter) count++;
    if (applicationSource) count++;
    if (experienceType) count++;
    return count;
  }, [departmentId, designationId, statusFilter, applicationSource, experienceType]);

  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setDepartmentId("");
    setDesignationId("");
    setStatusFilter("");
    setApplicationSource("");
    setExperienceType("");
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
        "/recruitment/reports/export/",
        {
          format: fmt,
          scope,
          selected_ids: scope === "selected" ? selectedIds : [],
          columns: visibleColumnKeys,
          search: search.trim() || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          department: departmentId || undefined,
          designation: designationId || undefined,
          status: statusFilter || undefined,
          application_source: applicationSource || undefined,
          experience_type: experienceType || undefined,
          page,
          page_size: pageSize,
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
    <div className="space-y-2.5">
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
          Designation
        </label>
        <select
          value={designationId}
          onChange={(e) => {
            setDesignationId(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Designation"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Designations</option>
          {designations.map((d) => (
            <option key={d.id} value={String(d.id)}>
              {d.title}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
          Application Status
        </label>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Application Status"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Statuses</option>
          {APPLICATION_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Source
          </label>
          <select
            value={applicationSource}
            onChange={(e) => {
              setApplicationSource(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Application Source"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Sources</option>
            <option value="public_portal">Public Portal</option>
            <option value="qr_code">QR Code</option>
            <option value="referral">Referral</option>
            <option value="internal_hr">Internal HR</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Experience
          </label>
          <select
            value={experienceType}
            onChange={(e) => {
              setExperienceType(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Experience Type"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All</option>
            <option value="experienced">Experienced</option>
            <option value="fresher">Fresher</option>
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
          tableKey="hr_report"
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
          emptyMessage="No matching HR applications found."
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
