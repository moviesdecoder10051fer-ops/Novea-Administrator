"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { FileText, Printer, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError, downloadExportFile } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { Employee } from "@/types";

interface EmployeeReportResponse {
  records: Employee[];
  total_count: number;
  institution: {
    institution_name: string;
    short_name: string;
    address: string;
  };
  report_settings: {
    report_header: string;
    report_footer: string;
    signature_left_label: string;
    signature_center_label: string;
    signature_right_label: string;
  };
  generated_at: string;
}

function EmployeeReportInner() {
  const searchParams = useSearchParams();
  const initialEmpId = searchParams.get("employee_id");
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>(
    initialEmpId ? [Number(initialEmpId)] : []
  );
  const [data, setData] = useState<EmployeeReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<EmployeeReportResponse>("/reports/employees/");
      setData(res);
    } catch {
      toast({ title: "Failed to load employee records", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const filteredPool = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    if (!q) return data.records;
    return data.records.filter(
      (e) =>
        e.employee_id.toLowerCase().includes(q) ||
        e.full_name.toLowerCase().includes(q) ||
        e.department_name.toLowerCase().includes(q) ||
        e.designation_title.toLowerCase().includes(q)
    );
  }, [data, search]);

  const previewRecords = useMemo(() => {
    if (!data) return [];
    if (selectedIds.length === 0) return data.records;
    const set = new Set(selectedIds);
    return data.records.filter((e) => set.has(e.id));
  }, [data, selectedIds]);

  const toggleId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePdfDownload = async () => {
    try {
      await downloadExportFile(
        "/exports/employees/",
        {
          format: "pdf",
          scope: selectedIds.length > 0 ? "selected" : "all",
          selected_ids: selectedIds,
          report_title: "Employee Administration Report",
          orientation: "portrait",
          include_signatures: true,
        },
        "employee_report.pdf"
      );
      toast({ title: "Downloaded PDF report", type: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "PDF export failed";
      toast({ title: "Export Error", description: msg, type: "error" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Simple Search & Selection Bar (Hidden on Print) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Employee Report</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search and select employees (or leave unselected for all permitted records), preview below, then Print or Download PDF.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
            <button
              type="button"
              onClick={handlePdfDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-600 text-rose-700 dark:text-rose-400 px-3.5 py-2 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <FileText className="h-3.5 w-3.5" />
              Download PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee ID, name, department..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-[#153e75]"
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedIds(filteredPool.map((e) => e.id))}
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Select Filtered ({filteredPool.length})
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear Selection ({selectedIds.length})
            </button>
          )}
        </div>

        {/* Compact Selection List */}
        {!loading && filteredPool.length > 0 && (
          <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {filteredPool.slice(0, 100).map((emp) => {
              const checked = selectedIds.includes(emp.id);
              return (
                <label
                  key={emp.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    checked ? "bg-blue-50/60 dark:bg-blue-950/30" : ""
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(emp.id)}
                    />
                    <span className="font-mono font-semibold text-[#153e75] dark:text-blue-400">
                      {emp.employee_id}
                    </span>
                    <span className="truncate font-medium">{emp.full_name}</span>
                  </span>
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {emp.department_name} &bull; {emp.designation_title}
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* A4 Printable Report Preview */}
      <div className="print-sheet mx-auto max-w-[820px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-8 shadow-sm">
        {loading || !data ? (
          <div className="py-12 text-center text-sm text-slate-500">Loading employee report...</div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start justify-between border-b-2 border-[#153e75] pb-4">
              <div className="flex items-center gap-3">
                <Image src="/vmch-logo.svg" alt="VMCH Logo" width={48} height={48} unoptimized className="h-12 w-12 object-contain" />
                <div>
                  <h1 className="text-base font-bold text-[#153e75]">{data.institution.institution_name}</h1>
                  <p className="text-xs text-slate-600">{data.institution.address}</p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <p className="font-semibold text-slate-700">{data.report_settings.report_header}</p>
                <p>Report Date: {new Date(data.generated_at).toLocaleDateString()}</p>
                <p>Records: {previewRecords.length}</p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
                Employee Administration Report
              </h2>
              <p className="text-[11px] text-slate-500">
                {selectedIds.length > 0 ? "Selected Employee Records" : "All Permitted Employee Records"}
              </p>
            </div>

            {previewRecords.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No employee records selected.</p>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-[#153e75] text-white">
                    <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Employee ID</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Full Name</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Department</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Designation</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Joining Date</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Experience</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRecords.map((emp, idx) => (
                    <tr key={emp.id} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                      <td className="border border-slate-300 px-2 py-1.5">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono">{emp.employee_id}</td>
                      <td className="border border-slate-300 px-2 py-1.5 font-medium">{emp.full_name}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{emp.department_name}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{emp.designation_title}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{emp.date_of_joining}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{emp.calculated_experience?.display || "N/A"}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{emp.employment_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="pt-10 grid grid-cols-3 gap-6 text-center text-xs text-slate-700">
              <div>
                <div className="border-t border-slate-400 pt-1.5 mx-4">
                  {data.report_settings.signature_left_label}
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1.5 mx-4">
                  {data.report_settings.signature_center_label}
                </div>
              </div>
              <div>
                <div className="border-t border-slate-400 pt-1.5 mx-4">
                  {data.report_settings.signature_right_label}
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-2 flex justify-between text-[10px] text-slate-500">
              <span>{data.report_settings.report_footer}</span>
              <span>A4 Portrait &bull; Page 1</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function EmployeeReportPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading report...</div>}>
        <EmployeeReportInner />
      </Suspense>
    </AppShell>
  );
}
