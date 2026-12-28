"use client";

import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface HRReportData {
  total_applications: number;
  total_openings: number;
  converted_count: number;
  by_department: { preferred_department__name: string; total: number }[];
  by_designation: { preferred_designation__title: string; total: number }[];
  by_status: { status: string; total: number }[];
}

export default function HRReportsPage() {
  const [data, setData] = useState<HRReportData | null>(null);

  useEffect(() => {
    apiFetch<HRReportData>("/recruitment/reports/").then(setData).catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between print:hidden">
          <h2 className="text-lg font-bold">Recruitment Pipeline Report</h2>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
          <div className="grid grid-cols-3 gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div><span className="text-slate-500">Total Openings</span><p className="text-xl font-bold">{data?.total_openings ?? 0}</p></div>
            <div><span className="text-slate-500">Total Applications</span><p className="text-xl font-bold">{data?.total_applications ?? 0}</p></div>
            <div><span className="text-slate-500">Converted to Employees</span><p className="text-xl font-bold">{data?.converted_count ?? 0}</p></div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <h3 className="font-bold text-[#153e75] dark:text-blue-400 mb-2">By Status</h3>
              <ul className="space-y-1">
                {(data?.by_status || []).map((r) => (
                  <li key={r.status} className="flex justify-between"><span>{r.status}</span><strong>{r.total}</strong></li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-[#153e75] dark:text-blue-400 mb-2">By Department</h3>
              <ul className="space-y-1">
                {(data?.by_department || []).map((r) => (
                  <li key={r.preferred_department__name} className="flex justify-between"><span>{r.preferred_department__name}</span><strong>{r.total}</strong></li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-[#153e75] dark:text-blue-400 mb-2">By Designation</h3>
              <ul className="space-y-1">
                {(data?.by_designation || []).map((r) => (
                  <li key={r.preferred_designation__title} className="flex justify-between"><span>{r.preferred_designation__title}</span><strong>{r.total}</strong></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
