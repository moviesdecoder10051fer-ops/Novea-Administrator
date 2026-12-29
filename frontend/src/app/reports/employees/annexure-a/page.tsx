"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportWorkspace } from "@/components/reports/FacultyReportWorkspace";

export default function AnnexureAReportPage() {
  return (
    <AppShell>
      <FacultyReportWorkspace defaultReportKey="annexure_a" />
    </AppShell>
  );
}
