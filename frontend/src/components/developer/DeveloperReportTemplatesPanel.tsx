"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Plus, RotateCcw, Save } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { Department, DepartmentUnit } from "@/types";

interface TemplateCfg {
  report_key: string;
  institution_heading: string;
  report_heading: string;
  is_active: boolean;
  font_size: number;
  row_height: number;
  margin_mm: number;
  default_period: string;
  version: number;
}

export function DeveloperUnitsAndTemplatesPanel() {
  const { toast } = useToast();
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [templates, setTemplates] = useState<TemplateCfg[]>([]);

  const [uCode, setUCode] = useState("");
  const [uName, setUName] = useState("");
  const [uDept, setUDept] = useState("");
  const [uHead, setUHead] = useState("");

  const load = useCallback(async () => {
    try {
      const [u, d, t] = await Promise.all([
        apiFetch<DepartmentUnit[]>("/units/"),
        apiFetch<Department[]>("/departments/?active_only=true"),
        apiFetch<TemplateCfg[]>("/reports/faculty/templates/"),
      ]);
      setUnits(u);
      setDepts(d);
      setTemplates(t);
    } catch {}
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const addUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/units/", {
        method: "POST",
        body: JSON.stringify({
          unit_code: uCode,
          unit_name: uName,
          department: Number(uDept),
          unit_head: uHead,
          is_active: true,
        }),
      });
      toast({ title: "Department Unit created", type: "success" });
      setUCode("");
      setUName("");
      setUHead("");
      load();
    } catch (err) {
      toast({ title: "Unit creation failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const saveTpl = async (tpl: TemplateCfg, restore = false) => {
    try {
      await apiFetch("/reports/faculty/templates/", {
        method: "PATCH",
        body: JSON.stringify(restore ? { report_key: tpl.report_key, restore_defaults: true } : tpl),
      });
      toast({ title: restore ? "Restored default layout" : "Saved report template", type: "success" });
      load();
    } catch (err) {
      toast({ title: "Update failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Department Units */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Department Unit Master</h3>
        <form onSubmit={addUnit} className="grid sm:grid-cols-5 gap-2">
          <input required placeholder="Unit Code (e.g. MED-U1)" value={uCode} onChange={(e) => setUCode(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
          <input required placeholder="Unit Name (e.g. Unit I)" value={uName} onChange={(e) => setUName(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
          <select required value={uDept} onChange={(e) => setUDept(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
            <option value="">Department *</option>
            {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <input placeholder="Unit Head" value={uHead} onChange={(e) => setUHead(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
          <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-2 font-semibold text-white">
            <Plus className="h-3.5 w-3.5" /> Add Unit
          </button>
        </form>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Unit Name</th>
                <th className="px-3 py-2">Department</th>
                <th className="px-3 py-2">Unit Head</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {units.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-center text-slate-400">No units configured yet.</td></tr>
              ) : (
                units.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-mono">{u.unit_code}</td>
                    <td className="px-3 py-2 font-semibold">{u.unit_name}</td>
                    <td className="px-3 py-2">{u.department_name}</td>
                    <td className="px-3 py-2">{u.unit_head || "—"}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/units/${u.id}/`, { method: "PATCH", body: JSON.stringify({ is_active: !u.is_active }) });
                          load();
                        }}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Report Template Configurations */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Institutional Report Templates</h3>
          <a href="/api/v1/reports/faculty/blank-template/?report_key=all_three" className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-semibold">
            <Download className="h-3.5 w-3.5" /> Download Blank Templates
          </a>
        </div>
        {templates.map((t, idx) => (
          <div key={t.report_key} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold uppercase text-[#153e75] dark:text-blue-400">{t.report_key} (v{t.version})</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => saveTpl(t, true)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold">
                  <RotateCcw className="h-3 w-3" /> Restore Default
                </button>
                <button type="button" onClick={() => saveTpl(t, false)} className="inline-flex items-center gap-1 rounded bg-[#153e75] px-2.5 py-1 font-semibold text-white">
                  <Save className="h-3 w-3" /> Save
                </button>
              </div>
            </div>
            <div className="grid sm:grid-cols-4 gap-2">
              <input
                placeholder="Institution Heading"
                value={t.institution_heading}
                onChange={(e) => {
                  const next = [...templates];
                  next[idx] = { ...t, institution_heading: e.target.value };
                  setTemplates(next);
                }}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              />
              <input
                placeholder="Report Heading"
                value={t.report_heading}
                onChange={(e) => {
                  const next = [...templates];
                  next[idx] = { ...t, report_heading: e.target.value };
                  setTemplates(next);
                }}
                className="sm:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  title="Font Size"
                  value={t.font_size}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...t, font_size: Number(e.target.value) };
                    setTemplates(next);
                  }}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                />
                <input
                  type="number"
                  title="Row Height"
                  value={t.row_height}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...t, row_height: Number(e.target.value) };
                    setTemplates(next);
                  }}
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
