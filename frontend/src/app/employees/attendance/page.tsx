"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Plus, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Employee, PaginatedResponse } from "@/types";

interface AttendanceRow {
  id: number;
  employee: number;
  employee_code: string;
  employee_name: string;
  department_name: string;
  unit_name: string;
  month: number | null;
  year: number;
  eligible_working_days: number;
  present_days: number;
  approved_leave_days: number;
  absent_days: number;
  attendance_percentage: number | null;
  display_summary: string;
  verification_status: string;
  verified_by_username: string;
}

export default function AttendanceManagementPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [yearFilter, setYearFilter] = useState(String(new Date().getFullYear()));

  const [empId, setEmpId] = useState("");
  const [yr, setYr] = useState(String(new Date().getFullYear()));
  const [mo, setMo] = useState("");
  const [eligDays, setEligDays] = useState("240");
  const [presDays, setPresDays] = useState("228");
  const [leaveDays, setLeaveDays] = useState("8");
  const [absentDays] = useState("4");

  const canManage = user?.role === "admin" || Boolean(user?.can_manage_attendance);
  const canVerify = user?.role === "admin" || Boolean(user?.can_verify_attendance);

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams();
      if (yearFilter) p.set("year", yearFilter);
      const [att, emps] = await Promise.all([
        apiFetch<AttendanceRow[]>(`/employees/attendance/?${p.toString()}`),
        apiFetch<PaginatedResponse<Employee>>("/employees/?page=1&page_size=200"),
      ]);
      setRows(att);
      setEmployees(emps.results);
    } catch {}
  }, [yearFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/employees/attendance/", {
        method: "POST",
        body: JSON.stringify({
          employee: Number(empId),
          year: Number(yr),
          month: mo ? Number(mo) : null,
          eligible_working_days: Number(eligDays),
          present_days: Number(presDays),
          approved_leave_days: Number(leaveDays),
          absent_days: Number(absentDays),
        }),
      });
      toast({ title: "Attendance saved", type: "success" });
      load();
    } catch (err) {
      toast({ title: "Attendance error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleImport = async (file: File) => {
    try {
      const token = await ensureCsrfToken();
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/employees/attendance/import/", {
        method: "POST",
        credentials: "include",
        headers: token ? { "X-CSRFToken": token } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new ApiError(data.detail || "Import failed", res.status, data);
      toast({ title: `Imported ${data.imported} attendance records (${data.error_count} errors)`, type: "success" });
      load();
    } catch (err) {
      toast({ title: "Import failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  return (
    <AppShell>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Employee Attendance Management</h2>
            <p className="text-slate-500">Verified attendance feeds directly into the Unit-wise Faculty &amp; SR Report.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="/api/v1/employees/attendance/template/?file_format=xlsx" className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold">
              <Download className="h-3.5 w-3.5" /> Template (.xlsx)
            </a>
            <a href="/api/v1/employees/attendance/export/" className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 font-semibold">
              <Download className="h-3.5 w-3.5" /> Export (.xlsx)
            </a>
            {canManage && (
              <label className="inline-flex items-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> Bulk Import
                <input type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleImport(e.target.files[0])} />
              </label>
            )}
          </div>
        </div>

        {canManage && (
          <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Record Attendance</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              <select required value={empId} onChange={(e) => setEmpId(e.target.value)} className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
                <option value="">Select Employee *</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.employee_id} — {e.full_name}</option>)}
              </select>
              <input required type="number" placeholder="Year" value={yr} onChange={(e) => setYr(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
              <input type="number" min={1} max={12} placeholder="Month (blank=Annual)" value={mo} onChange={(e) => setMo(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
              <input required type="number" min={1} placeholder="Eligible Days" value={eligDays} onChange={(e) => setEligDays(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
              <input required type="number" min={0} placeholder="Present Days" value={presDays} onChange={(e) => setPresDays(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
              <input type="number" min={0} placeholder="Leave Days" value={leaveDays} onChange={(e) => setLeaveDays(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
              <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-2 font-semibold text-white">
                <Plus className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </form>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold">Attendance Records ({rows.length})</span>
            <input type="number" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} placeholder="Filter Year" className="w-28 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1" />
          </div>
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Dept / Unit</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5">Eligible</th>
                <th className="px-4 py-2.5">Present</th>
                <th className="px-4 py-2.5">Report Output</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-500">No attendance records for {yearFilter}.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-semibold">{r.employee_name} <span className="font-mono text-slate-400">({r.employee_code})</span></td>
                    <td className="px-4 py-2.5">{r.department_name} {r.unit_name ? `/ ${r.unit_name}` : ""}</td>
                    <td className="px-4 py-2.5">{r.month ? `${r.month}/${r.year}` : `Annual ${r.year}`}</td>
                    <td className="px-4 py-2.5">{r.eligible_working_days}</td>
                    <td className="px-4 py-2.5">{r.present_days}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.display_summary}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.verification_status === "Verified" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                        {r.verification_status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {canVerify && r.verification_status !== "Verified" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/employees/attendance/${r.id}/verify/`, {
                              method: "POST",
                              body: JSON.stringify({ verification_status: "Verified" }),
                            });
                            toast({ title: "Attendance verified", type: "success" });
                            load();
                          }}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Verify
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
