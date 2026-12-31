"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { Department, DepartmentUnit, Designation, User } from "@/types";
import { TableStatusBadge } from "@/components/table/TableStatusBadge";
import { formatDisplayDate } from "@/components/table/tableColumnUtils";
import { ExportFormat, ExportScope } from "./ReportExportMenu";
import { SimpleReportColumn, SimpleReportTable } from "./SimpleReportTable";

const SCREEN_HEADER_LABELS: Record<string, string> = {
  sr_no: "Sl. No.",
  sl_no: "Sl. No.",
  faculty_name: "Faculty Name",
  name: "Name",
  aebas_id: "AEBAS ID",
  reg_no: "Medical Council Reg. No.",
  qualification: "Qualification",
  department: "Department",
  designation: "Designation",
  nature_of_employment: "Employment Nature",
  teaching_experience: "Teaching Experience",
  joining_date: "Joining Date",
  relieved_retired_working: "Employment Status",
  relieving_retirement_date: "Relieving / Retirement Date",
  attendance: "Attendance",
  phone_no: "Mobile No.",
  email: "Email",
  signature: "Signature",
  current_pos_joining_date: "Joining Date — Current Position",
  present_college_joining_date: "Joining Date — Present College",
  nmc_teq_status: "NMC TEQ Eligibility",
};

const DATE_COLUMN_KEYS = new Set([
  "joining_date",
  "relieving_retirement_date",
  "current_pos_joining_date",
  "present_college_joining_date",
]);

const STATUS_COLUMN_KEYS = new Set(["relieved_retired_working", "nmc_teq_status"]);

type FacultyReportKey = "unit_wise" | "nmc_faculty" | "annexure_a";

interface FacultyReportRow {
  employee_pk: number;
  employee_code: string;
  department_name?: string;
  unit_name?: string;
  designation_title?: string;
  employment_status?: string;
  cells: (string | number)[];
}

interface FacultyReportSheet {
  report_key: FacultyReportKey;
  all_columns: { key: string; label: string; default_visible: boolean }[];
  rows: FacultyReportRow[];
  total_employees: number;
  total_records?: number;
  filtered_count?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
}

interface FacultyPreviewResponse {
  sheets: FacultyReportSheet[];
}

interface FacultyReportSimplePageProps {
  reportKey: FacultyReportKey;
  tableKey: string;
  title?: string;
  subtitle?: string;
}

const MONTHS = [
  { value: "", label: "All Months" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export function FacultyReportSimplePage({
  reportKey,
  tableKey,
}: FacultyReportSimplePageProps) {
  const currentYear = new Date().getFullYear();
  const [user, setUser] = useState<User | null>(null);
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
  const [nmcTeqStatus, setNmcTeqStatus] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(String(currentYear));

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);

  const [sheet, setSheet] = useState<FacultyReportSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ user: User }>("/auth/me/").then((d) => setUser(d.user)).catch(() => {});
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

  const filteredUnits = useMemo(() => {
    if (!departmentId) return units;
    return units.filter((u) => String(u.department) === departmentId);
  }, [units, departmentId]);

  const activeFilters = useMemo(() => {
    const f: Record<string, string> = {};
    if (search.trim()) f.search = search.trim();
    if (dateFrom) f.date_from = dateFrom;
    if (dateTo) f.date_to = dateTo;
    if (departmentId) f.department = departmentId;
    if (unitId) {
      f.unit = unitId;
      const uObj = units.find((u) => String(u.id) === unitId);
      if (uObj) f.unit_name = uObj.unit_name;
    }
    if (designationId) f.designation = designationId;
    if (employmentStatus) f.employment_status = employmentStatus;
    if (nmcTeqStatus) f.nmc_teq_status = nmcTeqStatus;
    if (month) f.month = month;
    if (year) f.year = year;
    return f;
  }, [search, dateFrom, dateTo, departmentId, unitId, units, designationId, employmentStatus, nmcTeqStatus, month, year]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<FacultyPreviewResponse>("/reports/faculty/preview/", {
        method: "POST",
        body: JSON.stringify({
          report_key: reportKey,
          filters: activeFilters,
          search: search.trim(),
          date_from: dateFrom,
          date_to: dateTo,
          page,
          page_size: pageSize,
        }),
      });
      setSheet(data.sheets[0] || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load report records.");
    } finally {
      setLoading(false);
    }
  }, [reportKey, activeFilters, search, dateFrom, dateTo, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadReport();
    }, 180);
    return () => clearTimeout(t);
  }, [loadReport]);

  const columns = useMemo<SimpleReportColumn<FacultyReportRow>[]>(() => {
    const schemaCols = sheet?.all_columns || [];
    return schemaCols.map((col, idx) => {
      const screenLabel =
        reportKey === "unit_wise" && col.key === "name"
          ? "Faculty Name"
          : SCREEN_HEADER_LABELS[col.key] || col.label;
      return {
        key: col.key,
        label: screenLabel,
        fullLabel: col.label,
        defaultVisible: col.default_visible !== false,
        allowBlank: col.key === "signature",
        accessor: (row) => {
          const val = row.cells[idx] ?? "";
          return DATE_COLUMN_KEYS.has(col.key) ? formatDisplayDate(val) : val;
        },
        render: STATUS_COLUMN_KEYS.has(col.key)
          ? (row) => <TableStatusBadge status={String(row.cells[idx] ?? "")} />
          : undefined,
      };
    });
  }, [sheet, reportKey]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (departmentId) count++;
    if (unitId) count++;
    if (designationId) count++;
    if (employmentStatus) count++;
    if (nmcTeqStatus) count++;
    if (month) count++;
    return count;
  }, [departmentId, unitId, designationId, employmentStatus, nmcTeqStatus, month]);

  const clearFilters = () => {
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setDepartmentId("");
    setUnitId("");
    setDesignationId("");
    setEmploymentStatus("");
    setNmcTeqStatus("");
    setMonth("");
    setYear(String(currentYear));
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
      const fileMap: Record<FacultyReportKey, string> = {
        unit_wise: `VMCH_Unit_Wise_Faculty_${year}.${fmt}`,
        nmc_faculty: `VMCH_NMC_Faculty_${year}.${fmt}`,
        annexure_a: `VMCH_Annexure_A_${year}.${fmt}`,
      };
      await downloadExportFile(
        "/reports/faculty/export/",
        {
          report_key: reportKey,
          format: fmt,
          scope,
          filters: activeFilters,
          search: search.trim(),
          date_from: dateFrom,
          date_to: dateTo,
          selected_ids: scope === "selected" ? selectedIds : [],
          visible_columns: visibleColumnKeys,
          page,
          page_size: pageSize,
        },
        fileMap[reportKey]
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExportingFormat(null);
    }
  };

  const canExportExcel = user ? user.role === "admin" || user.can_export_faculty_reports !== false : true;
  const canExportPdf = user ? user.role === "admin" || user.can_print_faculty_reports !== false : true;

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

      {reportKey === "unit_wise" && (
        <>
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
              {filteredUnits.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.unit_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Employment Status
            </label>
            <select
              value={employmentStatus}
              onChange={(e) => {
                setEmploymentStatus(e.target.value);
                setSelectedIds([]);
                setPage(1);
              }}
              aria-label="Filter by Employment Status"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="">All Statuses</option>
              <option value="Active">Working / Active</option>
              <option value="Relieved">Relieved</option>
              <option value="Retired">Retired</option>
            </select>
          </div>
        </>
      )}

      {(reportKey === "nmc_faculty" || reportKey === "annexure_a") && (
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
      )}

      {reportKey === "annexure_a" && (
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            NMC TEQ Status
          </label>
          <select
            value={nmcTeqStatus}
            onChange={(e) => {
              setNmcTeqStatus(e.target.value);
              setSelectedIds([]);
              setPage(1);
            }}
            aria-label="Filter by NMC TEQ Status"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All TEQ Statuses</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Not Fulfilled">Not Fulfilled</option>
            <option value="Pending Verification">Pending Verification</option>
          </select>
        </div>
      )}

      {(reportKey === "unit_wise" || reportKey === "nmc_faculty") && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Month
            </label>
            <select
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPage(1);
              }}
              aria-label="Reporting Month"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              {MONTHS.map((m) => (
                <option key={m.value || "all"} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              Year
            </label>
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setPage(1);
              }}
              aria-label="Reporting Year"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
            >
              {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs text-red-700 dark:text-red-300 shrink-0">
          {errorMsg}
        </div>
      )}
      <SimpleReportTable
        tableKey={tableKey}
        columns={columns}
        rows={sheet?.rows || []}
        getRowId={(r) => r.employee_pk}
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
        onRefresh={loadReport}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        onExport={handleExport}
        exportingFormat={exportingFormat}
        canExportExcel={canExportExcel}
        canExportPdf={canExportPdf}
        emptyMessage="No matching faculty records found for the selected filters."
        serverPagination={{
          page: sheet?.page || page,
          pageSize: sheet?.page_size || pageSize,
          totalPages: sheet?.total_pages || 1,
          filteredCount: sheet?.filtered_count ?? sheet?.total_employees ?? 0,
          totalRecords: sheet?.total_records ?? sheet?.total_employees ?? 0,
          onPageChange: (nextPage) => setPage(nextPage),
          onPageSizeChange: (nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          },
        }}
      />
    </div>
  );
}
