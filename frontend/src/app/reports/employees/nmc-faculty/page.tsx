"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportWorkspace } from "@/components/reports/FacultyReportWorkspace";

export default function NMCFacultyReportPage() {
  return (
    <AppShell>
      <FacultyReportWorkspace defaultReportKey="nmc_faculty" />
    </AppShell>
  );
}
