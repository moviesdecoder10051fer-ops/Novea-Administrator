"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, Download, FileText, Printer } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError, downloadExportFile } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { Department, Designation, Employee } from "@/types";

interface EmployeeReportResponse {
  records: Employee[];
  total_count: number;
  summary: {
    active: number;
    inactive: number;
    by_department: Array<{ department__name: string; count: number }>;
  };
  institution: {
    institution_name: string;
    short_name: string;
    address: string;
    logo_url: string | null;
  };
  report_settings: {
    report_header: string;
    report_footer: string;
    signature_left_label: string;
    signature_center_label: string;
    signature_right_label: string;
    default_paper_size: string;
    default_orientation: "portrait" | "landscape";
  };
  generated_at: string;
}

function EmployeeReportInner() {
  const searchParams = useSearchParams();
  const initialEmpId = searchParams.get("employee_id") || "";
  const { toast } = useToast();

  const [reportType, setReportType] = useState(initialEmpId ? "individual" : "summary");
  const [employeeId, setEmployeeId] = useState(initialEmpId);
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [joiningFrom, setJoiningFrom] = useState("");
  const [joiningTo, setJoiningTo] = useState("");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [customTitle, setCustomTitle] = useState("Employee Administrative Report");
  const [includeSignatures, setIncludeSignatures] = useState(true);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [data, setData] = useState<EmployeeReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Department[]>("/departments/").then(setDepartments).catch(() => {});
    apiFetch<Designation[]>("/designations/").then(setDesignations).catch(() => {});
  }, []);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set("report_type", reportType);
      if (employeeId) p.set("employee_id", employeeId);
      if (department) p.set("department", department);
      if (designation) p.set("designation", designation);
      if (statusFilter) p.set("employment_status", statusFilter);
      if (joiningFrom) p.set("joining_from", joiningFrom);
      if (joiningTo) p.set("joining_to", joiningTo);
      const res = await apiFetch<EmployeeReportResponse>(`/reports/employees/?${p.toString()}`);
      setData(res);
    } catch {
      toast({ title: "Failed to generate report preview", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [reportType, employeeId, department, designation, statusFilter, joiningFrom, joiningTo, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPreview();
    }, 0);
    return () => clearTimeout(t);
  }, [loadPreview]);

  const handleDownload = async (format: "pdf" | "xlsx" | "csv") => {
    try {
      await downloadExportFile(
        "/exports/employees/",
        {
          format,
          scope: "filtered",
          employee_id: employeeId || undefined,
          department: department || undefined,
          designation: designation || undefined,
          employment_status: statusFilter || undefined,
          joining_from: joiningFrom || undefined,
          joining_to: joiningTo || undefined,
          orientation,
          report_title: customTitle,
          include_signatures: includeSignatures,
        },
        `employee_report.${format}`
      );
      toast({ title: `Downloaded ${format.toUpperCase()} report`, type: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Download failed";
      toast({ title: "Export Error", description: msg, type: "error" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls (Hidden when printing) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Employee Report Builder</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure filters, A4 orientation, and export to PDF, Excel, CSV, or print directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Preview
            </button>
            <button
              type="button"
              onClick={() => handleDownload("pdf")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-2 text-xs font-semibold text-white"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF (A4)
            </button>
            <button
              type="button"
              onClick={() => handleDownload("xlsx")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => handleDownload("csv")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value);
                if (e.target.value !== "individual") setEmployeeId("");
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="summary">Employee Summary</option>
              <option value="department">Department-wise Report</option>
              <option value="joining">Joining Report</option>
              <option value="status">Active / Inactive Report</option>
              <option value="individual">Individual Employee Report</option>
              <option value="custom">Custom Filtered Report</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Report Title</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Designation</label>
            <select
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Designations</option>
              {designations.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Employment Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Joining From</label>
            <input
              type="date"
              value={joiningFrom}
              onChange={(e) => setJoiningFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Joining To</label>
            <input
              type="date"
              value={joiningTo}
              onChange={(e) => setJoiningTo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="block font-semibold mb-1">A4 Orientation</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSignatures}
                onChange={(e) => setIncludeSignatures(e.target.checked)}
              />
              <span>Signatures</span>
            </label>
          </div>
        </div>
      </div>

      {/* Printable A4 Sheet Preview */}
      <div
        className={`print-sheet mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-8 shadow-sm ${
          orientation === "landscape" ? "max-w-[1100px]" : "max-w-[820px]"
        }`}
      >
        {loading || !data ? (
          <div className="py-12 text-center text-sm text-slate-500">Generating report preview...</div>
        ) : (
          <div className="space-y-5">
            {/* Institution Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#1e3a5f] text-white">
                  <Building2 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-slate-900">{data.institution.institution_name}</h1>
                  <p className="text-xs text-slate-600">{data.institution.address}</p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <p className="font-semibold text-slate-700">{data.report_settings.report_header}</p>
                <p>Generated: {new Date(data.generated_at).toLocaleString()}</p>
                <p>Records: {data.total_count}</p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">{customTitle}</h2>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
              <div>Total Matched: <strong>{data.total_count}</strong></div>
              <div>Active: <strong>{data.summary.active}</strong></div>
              <div>Inactive / Other: <strong>{data.summary.inactive}</strong></div>
            </div>

            {/* Table */}
            {data.records.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No records match the selected filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#1e3a5f] text-white">
                      <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Emp ID</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Full Name</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Department</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Designation</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Joining</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.map((emp, idx) => (
                      <tr key={emp.id} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                        <td className="border border-slate-300 px-2 py-1.5">{idx + 1}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono">{emp.employee_id}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-medium">{emp.full_name}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{emp.department_name}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{emp.designation_title}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{emp.date_of_joining}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{emp.employment_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Signature Area */}
            {includeSignatures && (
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
            )}

            <div className="border-t border-slate-200 pt-2 flex justify-between text-[10px] text-slate-500">
              <span>{data.report_settings.report_footer}</span>
              <span>A4 {orientation.toUpperCase()} &bull; Page 1</span>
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
