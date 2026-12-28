"use client";

import React, { useEffect, useState } from "react";
import { Building2, Code2, Info, Mail, MapPin, Phone, Target } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";
import type { InstitutionSettings } from "@/types";

export default function AboutUsPage() {
  const [inst, setInst] = useState<InstitutionSettings | null>(null);

  useEffect(() => {
    apiFetch<{ institution: InstitutionSettings }>("/settings/")
      .then((res) => setInst(res.institution))
      .catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f] dark:bg-blue-600 text-white">
              <Building2 className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {inst?.institution_name || "Vanguard Medical College & Hospital (Placeholder)"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Internal Administration & Automation System &bull; Version {inst?.app_version || "1.0.0-phase1"}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Info className="h-4 w-4 text-blue-600" />
                Institution Overview
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {inst?.about_description || "Loading institution description..."}
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Target className="h-4 w-4 text-emerald-600" />
                Application Purpose
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {inst?.app_purpose || "Enter data once. Reuse it everywhere."}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 text-xs">
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Address</p>
                <p className="text-slate-500 dark:text-slate-400">{inst?.address || "-"}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Phone className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Support Contact</p>
                <p className="text-slate-500 dark:text-slate-400">{inst?.support_contact || "-"}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Code2 className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Developer Information</p>
                <p className="text-slate-500 dark:text-slate-400">{inst?.developer_info || "-"}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Mail className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">Official Email</p>
                <p className="text-slate-500 dark:text-slate-400">{inst?.email || "-"}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
