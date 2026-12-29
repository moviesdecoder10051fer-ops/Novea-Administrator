"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import { ExcelWorksheetViewer, type WorksheetSheet } from "./ExcelWorksheetViewer";
import type { Department, DepartmentUnit, Designation, Employee, PaginatedResponse } from "@/types";

interface FacultyReportWorkspaceProps {
  defaultReportKey: "unit_wise" | "nmc_faculty" | "annexure_a";
}

export function FacultyReportWorkspace({ defaultReportKey }: FacultyReportWorkspaceProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const [reportKey, setReportKey] = useState<"unit_wise" | "nmc_faculty" | "annexure_a">(defaultReportKey);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  // Section 1: Filters
  const [deptId, setDeptId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [desigId, setDesigId] = useState("");
  const [empStatus, setEmpStatus] = useState("");
  const [empType, setEmpType] = useState("");
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10));
  const [nmcTeqStatus, setNmcTeqStatus] = useState("");

  // Section 2: Employee Selection (persists across pagination)
  const [empSearch, setEmpSearch] = useState("");
  const [empRows, setEmpRows] = useState<Employee[]>([]);
  const [empTotal, setEmpTotal] = useState(0);
  const [empPage, setEmpPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Section 4: Live Worksheet Preview
  const [sheets, setSheets] = useState<WorksheetSheet[]>([]);
  const [activeTab, setActiveTab] = useState<string>(defaultReportKey);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);

  const canExport = user?.role === "admin" || Boolean(user?.can_export_faculty_reports);
  const canPrint = user?.role === "admin" || Boolean(user?.can_print_faculty_reports);

  useEffect(() => {
    Promise.all([
      apiFetch<Department[]>("/departments/?active_only=true"),
      apiFetch<Designation[]>("/designations/?active_only=true"),
    ])
      .then(([d, g]) => {
        setDepartments(d);
        setDesignations(g);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const p = new URLSearchParams({ active_only: "true" });
    if (deptId) p.set("department", deptId);
    apiFetch<DepartmentUnit[]>(`/units/?${p.toString()}`)
      .then(setUnits)
      .catch(() => setUnits([]));
  }, [deptId]);

  const loadEmployees = useCallback(async () => {
    const p = new URLSearchParams({
      page: String(empPage),
      page_size: "10",
    });
    if (empSearch.trim()) p.set("search", empSearch.trim());
    if (deptId) p.set("department", deptId);
    if (desigId) p.set("designation", desigId);
    if (empStatus) p.set("employment_status", empStatus);
    try {
      const res = await apiFetch<PaginatedResponse<Employee>>(`/employees/?${p.toString()}`);
      setEmpRows(res.results);
      setEmpTotal(res.count);
    } catch {}
  }, [empPage, empSearch, deptId, desigId, empStatus]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadEmployees();
    }, 150);
    return () => clearTimeout(t);
  }, [loadEmployees]);

  const buildFilterPayload = useCallback(() => {
    const selDept = departments.find((d) => String(d.id) === deptId);
    const selUnit = units.find((u) => String(u.id) === unitId);
    return {
      department: deptId || undefined,
      department_name: selDept?.name || "",
      unit: unitId || undefined,
      unit_name: selUnit?.unit_name || "",
      designation: desigId || undefined,
      employment_status: empStatus || undefined,
      employment_type: empType || undefined,
      month,
      year,
      as_of_date: asOfDate,
      nmc_teq_status: nmcTeqStatus || undefined,
    };
  }, [departments, units, deptId, unitId, desigId, empStatus, empType, month, year, asOfDate, nmcTeqStatus]);

  const generatePreview = useCallback(
    async (targetKey: string = reportKey, recordHistory = false) => {
      setLoadingPreview(true);
      try {
        const res = await apiFetch<{ sheets: WorksheetSheet[] }>("/reports/faculty/preview/", {
          method: "POST",
          body: JSON.stringify({
            report_key: targetKey,
            filters: buildFilterPayload(),
            selected_ids: selectedIds,
            record_history: recordHistory,
          }),
        });
        setSheets(res.sheets);
        if (targetKey !== "all_three") setActiveTab(targetKey);
      } catch (e) {
        toast({ title: "Report preview failed", description: e instanceof ApiError ? e.message : undefined, type: "error" });
      } finally {
        setLoadingPreview(false);
      }
    },
    [reportKey, buildFilterPayload, selectedIds, toast]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void generatePreview(reportKey, false);
    }, 100);
    return () => clearTimeout(t);
  }, [reportKey, generatePreview]);

  const handleDownload = async (format: "xlsx" | "pdf", keyOverride?: string) => {
    setExporting(true);
    try {
      const token = await ensureCsrfToken();
      const targetKey = keyOverride || reportKey;
      const res = await fetch(`/api/v1/reports/faculty/export/?file_format=${format}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-CSRFToken": token } : {}),
        },
        body: JSON.stringify({
          report_key: targetKey,
          format,
          filters: buildFilterPayload(),
          selected_ids: selectedIds,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new ApiError(err.detail || "Export failed", res.status, err);
      }
      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const match = /filename="([^"]+)"/.exec(disp);
      const fname = match ? match[1] : `VMCH_Report.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fname;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: `Downloaded ${fname}`, type: "success" });
    } catch (e) {
      toast({ title: "Export error", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    } finally {
      setExporting(false);
    }
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectCurrentPage = () => {
    const pageIds = empRows.map((e) => e.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  const selectAllFiltered = async () => {
    const p = new URLSearchParams({ page: "1", page_size: "1000" });
    if (empSearch.trim()) p.set("search", empSearch.trim());
    if (deptId) p.set("department", deptId);
    if (desigId) p.set("designation", desigId);
    if (empStatus) p.set("employment_status", empStatus);
    const res = await apiFetch<PaginatedResponse<Employee>>(`/employees/?${p.toString()}`);
    setSelectedIds(res.results.map((e) => e.id));
    toast({ title: `Selected ${res.results.length} filtered employees`, type: "info" });
  };

  const activeSheet = useMemo(
    () => sheets.find((s) => s.report_key === activeTab) || sheets[0],
    [sheets, activeTab]
  );

  return (
    <div className="space-y-4">
      {/* SECTION 1: REPORT SELECTION & FILTERS */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 print:hidden">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#153e75] dark:text-blue-400">
          1. Report Selection &amp; Filters
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          <div className="col-span-2 sm:col-span-1">
            <label className="block font-semibold mb-1">Report Format</label>
            <select
              value={reportKey}
              onChange={(e) => {
                const v = e.target.value as "unit_wise" | "nmc_faculty" | "annexure_a";
                setReportKey(v);
                setActiveTab(v);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="unit_wise">Unit-wise Faculty &amp; SR</option>
              <option value="nmc_faculty">Full-Time Faculty (NMC)</option>
              <option value="annexure_a">Annexure A - NMC TEQ</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Department</label>
            <select
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setUnitId("");
                setEmpPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Unit</label>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Units</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>{u.unit_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Designation</label>
            <select
              value={desigId}
              onChange={(e) => {
                setDesigId(e.target.value);
                setEmpPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Designations</option>
              {designations.map((g) => (
                <option key={g.id} value={g.id}>{g.title}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Month / Year</label>
            <div className="flex gap-1">
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-2"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2026, m - 1, 1).toLocaleString("en-US", { month: "short" })}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">As-of Date</label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: EMPLOYEE SELECTION */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#153e75] dark:text-blue-400">
            2. Employee Selection ({selectedIds.length} selected &bull; {empTotal} matching)
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={empSearch}
                onChange={(e) => {
                  setEmpSearch(e.target.value);
                  setEmpPage(1);
                }}
                placeholder="Search name or ID..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-1.5"
              />
            </div>
            <button type="button" onClick={selectCurrentPage} className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold">
              Select Page
            </button>
            <button type="button" onClick={selectAllFiltered} className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold">
              Select All Filtered
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold">
              Clear
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="w-9 px-3 py-2">Sel</th>
                <th className="px-3 py-2">Employee ID</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Unit</th>
                <th className="px-3 py-2">Designation</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {empRows.map((e) => {
                const checked = selectedIds.includes(e.id);
                return (
                  <tr
                    key={e.id}
                    onClick={() => toggleOne(e.id)}
                    className={`cursor-pointer transition-colors ${
                      checked ? "bg-blue-50/70 dark:bg-blue-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <td className="px-3 py-2">
                      <input type="checkbox" checked={checked} onChange={() => toggleOne(e.id)} onClick={(ev) => ev.stopPropagation()} />
                    </td>
                    <td className="px-3 py-2 font-mono">{e.employee_id}</td>
                    <td className="px-3 py-2 font-semibold">{e.full_name}</td>
                    <td className="px-3 py-2">{e.department_name}</td>
                    <td className="px-3 py-2">{e.unit_name || "—"}</td>
                    <td className="px-3 py-2">{e.designation_title}</td>
                    <td className="px-3 py-2">{e.employment_status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Page {empPage} of {Math.max(1, Math.ceil(empTotal / 10))}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={empPage <= 1}
              onClick={() => setEmpPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={empPage * 10 >= empTotal}
              onClick={() => setEmpPage((p) => p + 1)}
              className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 3: STICKY REPORT ACTIONS */}
      <section className="sticky top-2 z-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={loadingPreview}
            onClick={() => generatePreview(reportKey, true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {loadingPreview ? "Generating..." : "Generate Report"}
          </button>
          <button
            type="button"
            onClick={() => generatePreview("all_three", false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#153e75] px-3 py-2 font-semibold text-[#153e75] dark:text-blue-400"
          >
            Excel Preview (All 3 Sheets)
          </button>
          {canExport && (
            <>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleDownload("xlsx")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-2 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <Download className="h-3.5 w-3.5" /> Download Excel
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleDownload("xlsx", "all_three")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-2 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <Download className="h-3.5 w-3.5" /> All 3 Reports (.xlsx)
              </button>
            </>
          )}
          {canPrint && (
            <>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleDownload("pdf")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-600 text-rose-700 dark:text-rose-400 px-3 py-2 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <FileText className="h-3.5 w-3.5" /> Download PDF
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <a
            href={`/api/v1/reports/faculty/blank-template/?report_key=${reportKey}`}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Download Blank Template
          </a>
          <button
            type="button"
            onClick={() => {
              setDeptId("");
              setUnitId("");
              setDesigId("");
              setEmpStatus("");
              setEmpType("");
              setNmcTeqStatus("");
              setSelectedIds([]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </section>

      {/* SECTION 4: COMPLETENESS WARNING & LIVE EXCEL WORKSHEET PREVIEW */}
      {activeSheet && activeSheet.incomplete_count > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs space-y-1.5 print:hidden">
          <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            {activeSheet.incomplete_count} employee(s) have missing report details (draft values kept blank — never fabricated).
          </p>
          <div className="flex flex-wrap gap-2">
            {activeSheet.incomplete_employees.slice(0, 5).map((inc) => (
              <div key={inc.employee_id} className="inline-flex items-center gap-2 rounded border border-amber-200 bg-white dark:bg-slate-900 px-2.5 py-1">
                <span>
                  <strong>{inc.full_name}</strong>: missing {inc.missing_fields.join(", ")}
                </span>
                <button
                  type="button"
                  onClick={() => router.push(`/employees/entry?id=${inc.employee_id}`)}
                  className="font-semibold text-[#153e75] hover:underline"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds((p) => p.filter((x) => x !== inc.employee_id))}
                  className="font-semibold text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {sheets.length > 0 && (
        <ExcelWorksheetViewer
          sheets={sheets}
          activeKey={activeTab}
          onTabChange={(k) => {
            setActiveTab(k);
            if (!sheets.some((s) => s.report_key === k)) {
              void generatePreview("all_three", false);
            }
          }}
          selectedEmployeeCount={selectedIds.length || activeSheet?.total_employees || 0}
          onEditEmployee={(id) => router.push(`/employees/entry?id=${id}`)}
          onPrint={() => window.print()}
        />
      )}
    </div>
  );
}
