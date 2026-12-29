"use client";

import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportSimplePage } from "@/components/reports/FacultyReportSimplePage";

export default function AnnexureAReportPage() {
  return (
    <AppShell>
      <FacultyReportSimplePage
        reportKey="annexure_a"
        tableKey="annexure_a_report"
        title="Annexure A — NMC TEQ Report"
        subtitle="Filter faculty TEQ eligibility records, select columns, and export Excel or PDF."
      />
    </AppShell>
  );
}
