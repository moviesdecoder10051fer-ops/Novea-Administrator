"use client";

import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportSimplePage } from "@/components/reports/FacultyReportSimplePage";

export default function NmcFacultyReportPage() {
  return (
    <AppShell>
      <FacultyReportSimplePage
        reportKey="nmc_faculty"
        tableKey="nmc_faculty_report"
        title="NMC Full-Time Faculty Report"
        subtitle="Filter full-time teaching faculty records as per NMC, select columns, and export Excel or PDF."
      />
    </AppShell>
  );
}
