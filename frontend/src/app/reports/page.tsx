"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Clock,
  Download,
  Eye,
  FileBarChart,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  Search,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

const EMPLOYEE_REPORTS = [
  {
    num: "01",
    title: "General Employee Report",
    desc: "Customizable institutional employee summary, A4 print preview, and PDF export.",
    href: "/reports/employees",
    blankUrl: "/api/v1/reports/faculty/blank-template/?report_key=all_three",
    icon: Users,
  },
  {
    num: "02",
    title: "Unit-wise Faculty and Senior Resident Details",
    desc: "10-column A4 landscape unit register with designation seniority, attendance, and signature space.",
    href: "/reports/employees/unit-wise",
    blankUrl: "/api/v1/reports/faculty/blank-template/?report_key=unit_wise",
    icon: FileSpreadsheet,
  },
  {
    num: "03",
    title: "Full-Time Faculty List as per NMC",
    desc: "9-column NMC submission sheet with dynamic month/year, AEBAS ID, registration, and teaching years.",
    href: "/reports/employees/nmc-faculty",
    blankUrl: "/api/v1/reports/faculty/blank-template/?report_key=nmc_faculty",
    icon: FileBarChart,
  },
  {
    num: "04",
    title: "Annexure A - NMC TEQ",
    desc: "8-column NMC TEQ compliance sheet separating current position joining date from college joining date.",
    href: "/reports/employees/annexure-a",
    blankUrl: "/api/v1/reports/faculty/blank-template/?report_key=annexure_a",
    icon: FileCheck2,
  },
];

const OTHER_CATEGORIES = [
  {
    title: "Student Reports",
    desc: "Academic year progression, course-wise, and joining reports for students.",
    href: "/reports/students",
    icon: GraduationCap,
  },
  {
    title: "HR Reports",
    desc: "Recruitment pipeline breakdown by department, designation, and application status.",
    href: "/reports/hr",
    icon: Briefcase,
  },
  {
    title: "Declaration Reports",
    desc: "Faculty, Faculty/SR/Tutor, and Residency SR A4 declaration forms and combined PDFs.",
    href: "/reports/declarations",
    icon: FileCheck2,
  },
  {
    title: "Report History",
    desc: "Audit trail of generated institutional reports with filters and regeneration.",
    href: "/reports/history",
    icon: Clock,
  },
];

export default function ReportsDashboardPage() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const filteredEmp = useMemo(
    () =>
      EMPLOYEE_REPORTS.filter(
        (r) => !q || r.title.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)
      ),
    [q]
  );

  const filteredOther = useMemo(
    () =>
      OTHER_CATEGORIES.filter(
        (r) => !q || r.title.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)
      ),
    [q]
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#153e75] dark:text-blue-400">REPORTS</h1>
            <p className="text-xs text-slate-500">
              Generate, preview, export and print institutional reports.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reports..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* 1. Employee Reports */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            1. Employee Reports
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredEmp.map((r) => {
              const Icon = r.icon;
              return (
                <div
                  key={r.num}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950 text-[#153e75] dark:text-blue-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-[#153e75] dark:text-blue-400">Report {r.num}</p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{r.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">{r.desc}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <Link
                      href={r.href}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Generate Report
                    </Link>
                    <Link
                      href={r.href}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview Format
                    </Link>
                    <a
                      href={r.blankUrl}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" /> Blank Template
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2-5. Student, HR, Declaration, History */}
        <section className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Other Institutional Report Categories
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredOther.map((c) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.title}
                  href={c.href}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-center gap-2 text-[#153e75] dark:text-blue-400">
                    <Icon className="h-4 w-4" />
                    <h3 className="text-sm font-bold">{c.title}</h3>
                  </div>
                  <p className="text-xs text-slate-500">{c.desc}</p>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
