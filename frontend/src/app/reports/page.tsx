"use client";

import Link from "next/link";
import { Briefcase, FileBarChart, GraduationCap, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

const REPORT_LINKS = [
  { title: "Employee Report", href: "/reports/employees", icon: Users },
  { title: "Student Report", href: "/reports/students", icon: GraduationCap },
  { title: "Unit-wise Faculty Report", href: "/reports/employees/unit-wise", icon: FileBarChart },
  { title: "NMC Full-Time Faculty Report", href: "/reports/employees/nmc-faculty", icon: FileBarChart },
  { title: "Annexure A", href: "/reports/employees/annexure-a", icon: FileBarChart },
  { title: "HR Report", href: "/reports/hr", icon: Briefcase },
];

export default function ReportsIndexPage() {
  return (
    <AppShell>
      <div className="space-y-4">
        <div className="rounded-xl bg-[#153e75] dark:bg-slate-900 border border-[#153e75] dark:border-slate-800 px-5 py-3.5 text-white">
          <h1 className="text-base font-bold tracking-tight">Reports</h1>
          <p className="text-xs text-blue-100/90 dark:text-slate-400">
            Select a report to filter records, customize visible columns, and export Excel or PDF.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {REPORT_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-[#153e75] dark:hover:border-blue-500 transition-colors shadow-xs"
              >
                <div className="h-9 w-9 rounded-lg bg-[#153e75]/10 dark:bg-blue-950/60 text-[#153e75] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.title}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
