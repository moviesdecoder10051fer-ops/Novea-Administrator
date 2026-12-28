"use client";

import React, { useEffect, useState } from "react";
import { Lock, ShieldAlert, ZapOff } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch } from "@/lib/api";

interface AutoTriggerData {
  module_enabled: boolean;
  status_label: string;
  description: string;
  planned_triggers: Array<{
    key: string;
    name: string;
    description: string;
    enabled: boolean;
  }>;
}

export default function AutoTriggerPage() {
  const [config, setConfig] = useState<AutoTriggerData | null>(null);

  useEffect(() => {
    apiFetch<AutoTriggerData>("/auto-trigger/").then(setConfig).catch(() => {});
  }, []);

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-5 flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300">
            <ZapOff className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Auto Trigger Automation Module
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 dark:bg-amber-900 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                <Lock className="h-3 w-3" />
                Coming Soon &bull; Disabled in Phase 1
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {config?.description ||
                "Automated employee onboarding and trigger workflows are scheduled for Phase 2. All background jobs, external notifications, and automatic database mutations are intentionally disabled in Phase 1."}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 opacity-80">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-semibold">Future Automation Workflows (Read-Only Preview)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Controls are locked until Phase 2 institutional approval is granted.
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono font-semibold text-slate-600 dark:text-slate-400">
              STATUS: {config?.status_label || "DISABLED_PHASE_1"}
            </span>
          </div>

          <div className="space-y-3">
            {(config?.planned_triggers || []).map((trig) => (
              <div
                key={trig.key}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{trig.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{trig.description}</p>
                </div>
                <label className="inline-flex items-center gap-2 cursor-not-allowed">
                  <input
                    type="checkbox"
                    checked={false}
                    disabled
                    aria-label={trig.name}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span className="text-xs font-medium text-slate-400">Disabled</span>
                </label>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-400">
            <ShieldAlert className="h-4 w-4 shrink-0 text-slate-500" />
            <span>
              Backend API mutations for Auto Trigger are enforced as <strong>403 Forbidden</strong> during Phase 1.
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
