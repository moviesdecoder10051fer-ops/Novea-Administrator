"use client";

import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportSimplePage } from "@/components/reports/FacultyReportSimplePage";

export default function UnitWiseFacultyReportPage() {
  return (
    <AppShell>
      <FacultyReportSimplePage
        reportKey="unit_wise"
        tableKey="unit_wise_faculty_report"
        title="Unit-wise Faculty & Senior Resident Report"
        subtitle="Filter unit-wise faculty and senior resident records, select columns, and export Excel or PDF."
      />
    </AppShell>
  );
}
