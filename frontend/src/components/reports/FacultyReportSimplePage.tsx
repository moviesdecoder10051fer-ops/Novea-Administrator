"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, downloadExportFile } from "@/lib/api";
import { Department, DepartmentUnit, Designation, User } from "@/types";
import { SimpleReportColumn, SimpleReportTable } from "./SimpleReportTable";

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
}

interface FacultyPreviewResponse {
  sheets: FacultyReportSheet[];
}

interface FacultyReportSimplePageProps {
  reportKey: FacultyReportKey;
  tableKey: string;
  title: string;
  subtitle: string;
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
  title,
  subtitle,
}: FacultyReportSimplePageProps) {
  const currentYear = new Date().getFullYear();
  const [user, setUser] = useState<User | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [designationId, setDesignationId] = useState("");
  const [employmentStatus, setEmploymentStatus] = useState("");
  const [nmcTeqStatus, setNmcTeqStatus] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(String(currentYear));

  const [sheet, setSheet] = useState<FacultyReportSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<(number | string)[]>([]);
  const [exportingFormat, setExportingFormat] = useState<"xlsx" | "pdf" | null>(null);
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
  }, [search, departmentId, unitId, units, designationId, employmentStatus, nmcTeqStatus, month, year]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<FacultyPreviewResponse>("/reports/faculty/preview/", {
        method: "POST",
        body: JSON.stringify({
          report_key: reportKey,
          filters: activeFilters,
        }),
      });
      setSheet(data.sheets[0] || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load report records.");
    } finally {
      setLoading(false);
    }
  }, [reportKey, activeFilters]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadReport();
    }, 180);
    return () => clearTimeout(t);
  }, [loadReport]);

  const columns = useMemo<SimpleReportColumn<FacultyReportRow>[]>(() => {
    const schemaCols = sheet?.all_columns || [];
    return schemaCols.map((col, idx) => ({
      key: col.key,
      label: col.label,
      defaultVisible: col.default_visible !== false,
      align:
        col.key === "sr_no" || col.key === "sl_no" || col.key === "teaching_experience"
          ? "center"
          : "left",
      accessor: (row) => row.cells[idx] ?? "",
    }));
  }, [sheet]);

  const hasActiveFilters = Boolean(
    search || departmentId || unitId || designationId || employmentStatus || nmcTeqStatus || month
  );

  const clearFilters = () => {
    setSearch("");
    setDepartmentId("");
    setUnitId("");
    setDesignationId("");
    setEmploymentStatus("");
    setNmcTeqStatus("");
    setMonth("");
    setYear(String(currentYear));
    setSelectedIds([]);
  };

  const handleExport = async (fmt: "xlsx" | "pdf", visibleColumnKeys: string[]) => {
    setExportingFormat(fmt);
    setErrorMsg(null);
    try {
      const ext = fmt === "pdf" ? "pdf" : "xlsx";
      const fileMap: Record<FacultyReportKey, string> = {
        unit_wise: `VMCH_Unit_Wise_Faculty_${year}.${ext}`,
        nmc_faculty: `VMCH_NMC_Faculty_${year}.${ext}`,
        annexure_a: `VMCH_Annexure_A_${year}.${ext}`,
      };
      await downloadExportFile(
        "/reports/faculty/export/",
        {
          report_key: reportKey,
          format: fmt,
          filters: activeFilters,
          selected_ids: selectedIds,
          visible_columns: visibleColumnKeys,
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
    <>
      <select
        value={departmentId}
        onChange={(e) => {
          setDepartmentId(e.target.value);
          setUnitId("");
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

      {reportKey === "unit_wise" && (
        <>
          <select
            value={unitId}
            onChange={(e) => {
              setUnitId(e.target.value);
              setSelectedIds([]);
            }}
            aria-label="Filter by Unit"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Units</option>
            {filteredUnits.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.unit_name}
              </option>
            ))}
          </select>

          <select
            value={employmentStatus}
            onChange={(e) => {
              setEmploymentStatus(e.target.value);
              setSelectedIds([]);
            }}
            aria-label="Filter by Employment Status"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="Active">Working / Active</option>
            <option value="Relieved">Relieved</option>
            <option value="Retired">Retired</option>
          </select>
        </>
      )}

      {(reportKey === "nmc_faculty" || reportKey === "annexure_a") && (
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
      )}

      {reportKey === "annexure_a" && (
        <select
          value={nmcTeqStatus}
          onChange={(e) => {
            setNmcTeqStatus(e.target.value);
            setSelectedIds([]);
          }}
          aria-label="Filter by NMC TEQ Status"
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="">All TEQ Statuses</option>
          <option value="Fulfilled">Fulfilled</option>
          <option value="Not Fulfilled">Not Fulfilled</option>
          <option value="Pending Verification">Pending Verification</option>
        </select>
      )}

      {(reportKey === "unit_wise" || reportKey === "nmc_faculty") && (
        <>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Reporting Month"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            {MONTHS.map((m) => (
              <option key={m.value || "all"} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            aria-label="Reporting Year"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr}
              </option>
            ))}
          </select>
        </>
      )}
    </>
  );

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}
      <SimpleReportTable
        tableKey={tableKey}
        title={title}
        subtitle={subtitle}
        columns={columns}
        rows={sheet?.rows || []}
        getRowId={(r) => r.employee_pk}
        loading={loading}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, ID, department..."
        filters={filterControls}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        onExportExcel={(cols) => handleExport("xlsx", cols)}
        onExportPdf={(cols) => handleExport("pdf", cols)}
        exportingFormat={exportingFormat}
        canExportExcel={canExportExcel}
        canExportPdf={canExportPdf}
        emptyMessage="No matching faculty records found for the selected filters."
      />
    </div>
  );
}
