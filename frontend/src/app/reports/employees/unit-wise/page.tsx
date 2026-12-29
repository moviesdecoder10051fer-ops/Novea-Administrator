"use client";

import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { FacultyReportWorkspace } from "@/components/reports/FacultyReportWorkspace";

export default function UnitWiseReportPage() {
  return (
    <AppShell>
      <FacultyReportWorkspace defaultReportKey="unit_wise" />
    </AppShell>
  );
}
