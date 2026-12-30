"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, Download, ExternalLink, Plus, Printer, QrCode, Save, X } from "lucide-react";
import QRCode from "qrcode";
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
  const [qrModal, setQrModal] = useState<{
    title: string;
    department: string;
    url: string;
    dataUrl: string;
    filename: string;
  } | null>(null);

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

  const productionBaseUrl = (baseUrl || "https://vmch.vercel.app/apply").replace(/\/+$/, "");

  const openQrFor = async (opts: { title: string; department: string; jobCode?: string }) => {
    const url = opts.jobCode
      ? `${productionBaseUrl}?job=${encodeURIComponent(opts.jobCode)}&source=qr`
      : `${productionBaseUrl}?source=qr`;
    const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });
    setQrModal({
      title: opts.title,
      department: opts.department,
      url,
      dataUrl,
      filename: opts.jobCode ? `VMCH_QR_${opts.jobCode}.png` : "VMCH_Recruitment_General_QR.png",
    });
  };

  const copyLink = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast({ title: "Application link copied", description: url, type: "success" });
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Recruitment &amp; Public /apply Settings</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => copyLink(productionBaseUrl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" /> Copy General Link
              </button>
              <button
                type="button"
                data-testid="general-qr-btn"
                onClick={() => openQrFor({ title: "General Recruitment Application", department: "All Departments" })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <QrCode className="h-3.5 w-3.5" /> General QR Code
              </button>
              <a
                href="/apply"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Preview Application
              </a>
            </div>
          </div>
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
                <th className="px-4 py-2.5">Link &amp; QR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {jobs.map((j) => {
                const jobUrl = `${productionBaseUrl}?job=${encodeURIComponent(j.code)}`;
                return (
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
                    <td className="px-4 py-2.5 space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => copyLink(jobUrl)}
                        className="inline-flex items-center gap-1 text-[#153e75] dark:text-blue-400 font-semibold"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                      <button
                        type="button"
                        data-testid={`job-qr-${j.code}`}
                        onClick={() => openQrFor({ title: j.title, department: j.department_name, jobCode: j.code })}
                        className="inline-flex items-center gap-1 text-[#153e75] dark:text-blue-400 font-semibold"
                      >
                        <QrCode className="h-3 w-3" /> QR
                      </button>
                      <a
                        href={`/apply?job=${encodeURIComponent(j.code)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold"
                      >
                        <ExternalLink className="h-3 w-3" /> Preview
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {qrModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between print:hidden">
                <h3 className="text-sm font-bold">Printable Recruitment QR Card</h3>
                <button type="button" onClick={() => setQrModal(null)} aria-label="Close QR modal">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="rounded-lg border-2 border-[#153e75] p-5 text-center space-y-2 bg-white text-slate-900">
                <p className="text-base font-extrabold tracking-wide text-[#153e75]">VMCH</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">Recruitment Application</p>
                <p className="text-sm font-bold">{qrModal.title}</p>
                <p className="text-xs text-slate-600">{qrModal.department}</p>
                <div className="flex justify-center py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrModal.dataUrl} alt="Recruitment Application QR Code" className="w-48 h-48 border border-slate-200 rounded" />
                </div>
                <p className="text-[11px] font-mono break-all text-slate-700">{qrModal.url}</p>
                <p className="text-xs font-bold text-[#153e75]">Scan to Apply</p>
                <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-200">NOVEA – Developed by Martin</p>
              </div>
              <div className="flex justify-end gap-2 print:hidden">
                <a
                  href={qrModal.dataUrl}
                  download={qrModal.filename}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" /> Download QR Code
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" /> Print QR Code
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
