"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ExportFormat, ExportScope } from "@/components/reports/ReportExportMenu";
import { SimpleReportColumn, SimpleReportTable } from "@/components/reports/SimpleReportTable";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { Department, DepartmentUnit, Designation, Employee } from "@/types";

interface EmployeeReportResponse {
  records: Employee[];
  total_count: number;
  total_records?: number;
  filtered_count?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
}

export default function EmployeeReportPage() {
  const [records, setRecords] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [employmentStatus, setEmploymentStatus] = useState("");
  const [employmentType, setEmploymentType] = useState("");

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
    apiFetch<{ results: DepartmentUnit[] } | DepartmentUnit[]>("/units/")
      .then((d) => setUnits(Array.isArray(d) ? d : d.results || []))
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
      if (unitId) qs.set("unit", unitId);
      if (designationId) qs.set("designation", designationId);
      if (employmentStatus) qs.set("employment_status", employmentStatus);
      if (employmentType) qs.set("employment_type", employmentType);
      const data = await apiFetch<EmployeeReportResponse>(`/reports/employees/?${qs.toString()}`);
      setRecords(data.records || []);
      setTotalRecords(data.total_records ?? data.total_count ?? 0);
      setFilteredCount(data.filtered_count ?? data.total_count ?? 0);
      setTotalPages(data.total_pages ?? 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load employee report.");
    } finally {
      setLoading(false);
    }
  }, [search, dateFrom, dateTo, departmentId, unitId, designationId, employmentStatus, employmentType, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadRecords();
    }, 180);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const columns = useMemo<SimpleReportColumn<Employee>[]>(
    () => [
      { key: "employee_id", label: "Employee ID", accessor: (r) => r.employee_id },
      { key: "full_name", label: "Full Name", accessor: (r) => r.full_name },
      { key: "department_name", label: "Department", accessor: (r) => r.department_name || "" },
      { key: "unit_name", label: "Unit", accessor: (r) => r.unit_name || "" },
      { key: "designation_title", label: "Designation", accessor: (r) => r.designation_title || "" },
      { key: "employee_category", label: "Category", defaultVisible: false, accessor: (r) => r.employee_category },
      { key: "employment_type", label: "Employment Type", defaultVisible: false, accessor: (r) => r.employment_type },
      {
        key: "employment_status",
        label: "Status",
        align: "center",
        accessor: (r) => r.employment_status,
        render: (r) => (
          <span
            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              r.employment_status === "Active"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {r.employment_status}
          </span>
        ),
      },
      { key: "date_of_joining", label: "Date of Joining", align: "center", accessor: (r) => r.date_of_joining || "" },
      {
        key: "calculated_experience",
        label: "Experience",
        accessor: (r) => r.calculated_experience?.display || "",
      },
      { key: "contact_number", label: "Contact Number", accessor: (r) => r.contact_number || "" },
      { key: "email", label: "Email", defaultVisible: false, accessor: (r) => r.email || "" },
      { key: "qualification", label: "Qualification", defaultVisible: false, accessor: (r) => r.qualification || "" },
      { key: "gender", label: "Gender", defaultVisible: false, accessor: (r) => r.gender || "" },
      { key: "date_of_birth", label: "Date of Birth", defaultVisible: false, accessor: (r) => r.date_of_birth || "" },
      { key: "remarks", label: "Remarks", defaultVisible: false, accessor: (r) => r.remarks || "" },
    ],
    []
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (departmentId) count++;
    if (unitId) count++;
    if (designationId) count++;
    if (employmentStatus) count++;
    if (employmentType) count++;
    return count;
  }, [departmentId, unitId, designationId, employmentStatus, employmentType]);

  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setDepartmentId("");
    setUnitId("");
    setDesignationId("");
    setEmploymentStatus("");
    setEmploymentType("");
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
        "/exports/employees/",
        {
          format: fmt,
          scope,
          selected_ids: scope === "selected" ? selectedIds : [],
          columns: visibleColumnKeys,
          search: search.trim() || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          department: departmentId || undefined,
          unit: unitId || undefined,
          designation: designationId || undefined,
          employment_status: employmentStatus || undefined,
          employment_type: employmentType || undefined,
          page,
          page_size: pageSize,
          report_title: "Employee Master Report",
          orientation: "landscape",
        },
        `employee_report.${fmt}`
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
            setUnitId("");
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
          Unit
        </label>
        <select
          value={unitId}
          onChange={(e) => {
            setUnitId(e.target.value);
            setSelectedIds([]);
            setPage(1);
          }}
          aria-label="Filter by Unit"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All Units</option>
          {units
            .filter((u) => !departmentId || String(u.department) === departmentId)
            .map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.unit_name}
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

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Status
          </label>
          <select
            value={employmentStatus}
            onChange={(e) => {
              setEmploymentStatus(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Status"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="On Leave">On Leave</option>
            <option value="Relieved">Relieved</option>
            <option value="Retired">Retired</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            Employment Type
          </label>
          <select
            value={employmentType}
            onChange={(e) => {
              setEmploymentType(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by Employment Type"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Types</option>
            <option value="Regular">Regular</option>
            <option value="Contract">Contract</option>
            <option value="Visiting">Visiting</option>
            <option value="Probation">Probation</option>
          </select>
        </div>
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
          tableKey="employee_report"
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
          emptyMessage="No matching employee records found."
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
