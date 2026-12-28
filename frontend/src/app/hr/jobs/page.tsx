"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { Department, Designation } from "@/types";

interface JobOpening {
  id: number;
  title: string;
  code: string;
  department: number;
  department_name: string;
  designation: number;
  designation_title: string;
  employment_type: string;
  vacancies: number;
  is_published: boolean;
  applications_count: number;
}

export default function HRJobsPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<JobOpening[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [desigs, setDesigs] = useState<Designation[]>([]);
  const [baseUrl, setBaseUrl] = useState("https://vmch.vercel.app/apply");
  const [empPrefix, setEmpPrefix] = useState("EMP");
  const [retentionDays, setRetentionDays] = useState(365);
  const [applyEnabled, setApplyEnabled] = useState(true);

  const [newJob, setNewJob] = useState({
    title: "",
    code: "",
    department: "",
    designation: "",
    vacancies: "1",
    employment_type: "Permanent",
  });

  const load = useCallback(async () => {
    try {
      const [j, d, g, cfg] = await Promise.all([
        apiFetch<JobOpening[]>("/recruitment/jobs/"),
        apiFetch<Department[]>("/departments/?active_only=true"),
        apiFetch<Designation[]>("/designations/?active_only=true"),
        apiFetch<{ application_base_url: string; employee_id_prefix: string; applicant_retention_days: number; public_apply_enabled: boolean }>("/recruitment/settings/"),
      ]);
      setJobs(j);
      setDepts(d);
      setDesigs(g);
      setBaseUrl(cfg.application_base_url);
      setEmpPrefix(cfg.employee_id_prefix);
      setRetentionDays(cfg.applicant_retention_days);
      setApplyEnabled(cfg.public_apply_enabled);
    } catch (e) {
      toast({ title: "Failed to load recruitment data", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/recruitment/jobs/", {
        method: "POST",
        body: JSON.stringify({
          ...newJob,
          department: Number(newJob.department),
          designation: Number(newJob.designation),
          vacancies: Number(newJob.vacancies) || 1,
        }),
      });
      toast({ title: "Job opening created", type: "success" });
      setNewJob({ title: "", code: "", department: "", designation: "", vacancies: "1", employment_type: "Permanent" });
      load();
    } catch (err) {
      toast({ title: "Error creating job opening", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleSaveSettings = async () => {
    try {
      await apiFetch("/recruitment/settings/", {
        method: "PATCH",
        body: JSON.stringify({
          application_base_url: baseUrl,
          employee_id_prefix: empPrefix,
          applicant_retention_days: retentionDays,
          public_apply_enabled: applyEnabled,
        }),
      });
      toast({ title: "Recruitment settings saved", type: "success" });
    } catch (err) {
      toast({ title: "Permission denied or invalid settings", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Recruitment &amp; Public /apply Settings</h2>
          <div className="grid sm:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Public Application URL</label>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Employee ID Prefix</label>
              <input value={empPrefix} onChange={(e) => setEmpPrefix(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Retention (Days)</label>
              <input type="number" value={retentionDays} onChange={(e) => setRetentionDays(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={applyEnabled} onChange={(e) => setApplyEnabled(e.target.checked)} />
              Enable Public Online Applications (/apply)
            </label>
            <button type="button" onClick={handleSaveSettings} className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5" /> Save Settings
            </button>
          </div>
        </div>

        <form onSubmit={handleCreateJob} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Create Job Opening</h3>
          <div className="grid sm:grid-cols-5 gap-2.5 text-xs">
            <input required placeholder="Code (e.g. FAC-2026-01)" value={newJob.code} onChange={(e) => setNewJob({ ...newJob, code: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
            <input required placeholder="Job Title" value={newJob.title} onChange={(e) => setNewJob({ ...newJob, title: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
            <select required value={newJob.department} onChange={(e) => setNewJob({ ...newJob, department: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
              <option value="">Department</option>
              {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select required value={newJob.designation} onChange={(e) => setNewJob({ ...newJob, designation: e.target.value })} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
              <option value="">Designation</option>
              {desigs.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-2 font-semibold text-white">
              <Plus className="h-3.5 w-3.5" /> Add Opening
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5">Department</th>
                <th className="px-4 py-2.5">Designation</th>
                <th className="px-4 py-2.5">Applications</th>
                <th className="px-4 py-2.5">Published</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-4 py-2.5 font-mono">{j.code}</td>
                  <td className="px-4 py-2.5 font-semibold">{j.title}</td>
                  <td className="px-4 py-2.5">{j.department_name}</td>
                  <td className="px-4 py-2.5">{j.designation_title}</td>
                  <td className="px-4 py-2.5">{j.applications_count}</td>
                  <td className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/recruitment/jobs/${j.id}/`, {
                          method: "PATCH",
                          body: JSON.stringify({ is_published: !j.is_published }),
                        });
                        load();
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        j.is_published ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {j.is_published ? "Published" : "Closed"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
