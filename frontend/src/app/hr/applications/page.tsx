"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Download, FileText, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";

interface AppSummary {
  id: number;
  reference_number: string;
  status: string;
  applicant_name: string;
  applicant_email: string;
  applicant_contact: string;
  department_name: string;
  designation_title: string;
  converted_employee: number | null;
  converted_employee_code: string | null;
  submitted_at: string;
}

interface AppDetail {
  id: number;
  reference_number: string;
  status: string;
  allowed_next_statuses: string[];
  applicant: { full_name: string; date_of_birth: string; calculated_age: number | null; email: string; contact_number: string; present_address: string };
  department_name: string;
  designation_title: string;
  academic_summary: string;
  restricted_hr_notes: string;
  can_view_hr_notes: boolean;
  qualifications: { id: number; degree_type: string; subject: string; year: number | null; college: string; university: string; reg_no: string }[];
  experiences: { id: number; role_key: string; department: string; institution: string; from_date: string | null; to_date: string | null; is_ongoing: boolean }[];
  documents: { id: number; doc_type: string; title: string; original_filename: string; verified: boolean | null }[];
  offer: { status: string; offer_letter_ref: string } | null;
  converted_employee_id: number | null;
  converted_employee_code: string | null;
}

function HRApplicationsInner() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") || "";
  const initialId = searchParams.get("id");
  const { toast } = useToast();

  const [list, setList] = useState<AppSummary[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [selectedId, setSelectedId] = useState<number | null>(initialId ? Number(initialId) : null);
  const [detail, setDetail] = useState<AppDetail | null>(null);
  const [hrNote, setHrNote] = useState("");
  const [transitionNote, setTransitionNote] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setStatusFilter(initialStatus), 0);
    return () => clearTimeout(t);
  }, [initialStatus]);

  const loadList = useCallback(async () => {
    try {
      const p = new URLSearchParams();
      if (search) p.set("search", search);
      if (statusFilter) p.set("status", statusFilter);
      const res = await apiFetch<AppSummary[]>(`/recruitment/applications/?${p.toString()}`);
      setList(res);
    } catch (e) {
      toast({ title: "Cannot load applications", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  }, [search, statusFilter, toast]);

  const loadDetail = useCallback(async (id: number) => {
    try {
      const d = await apiFetch<AppDetail>(`/recruitment/applications/${id}/`);
      setDetail(d);
      setHrNote(d.restricted_hr_notes || "");
    } catch {
      setDetail(null);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadList();
    }, 150);
    return () => clearTimeout(t);
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      const t = setTimeout(() => {
        void loadDetail(selectedId);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [selectedId, loadDetail]);

  const handleTransition = async (nextStatus: string) => {
    if (!detail) return;
    try {
      await apiFetch(`/recruitment/applications/${detail.id}/status/`, {
        method: "POST",
        body: JSON.stringify({ status: nextStatus, note: transitionNote }),
      });
      toast({ title: `Status updated to ${nextStatus}`, type: "success" });
      setTransitionNote("");
      loadList();
      loadDetail(detail.id);
    } catch (e) {
      toast({ title: "Transition failed", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  };

  const handleOffer = async (action: "issue" | "accept") => {
    if (!detail) return;
    try {
      await apiFetch(`/recruitment/applications/${detail.id}/offer/`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      toast({ title: action === "issue" ? "Offer issued" : "Offer accepted", type: "success" });
      loadList();
      loadDetail(detail.id);
    } catch (e) {
      toast({ title: "Offer action failed", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, APP ref..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
          >
            <option value="">All Statuses</option>
            {[
              "Submitted", "Under Review", "Shortlisted", "Interview Scheduled",
              "Interview Completed", "Selected", "Waitlisted", "Rejected",
              "Offer Issued", "Offer Accepted", "Document Verification",
              "Joining Confirmed", "Converted to Employee", "Withdrawn",
            ].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          {list.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500">No applications found.</p>
          ) : (
            list.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedId(a.id)}
                className={`w-full text-left px-3 py-2.5 text-xs ${
                  selectedId === a.id ? "bg-[#153e75] text-white" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{a.applicant_name}</span>
                  <span className="text-[10px] font-bold">{a.status}</span>
                </div>
                <p className={`text-[11px] truncate ${selectedId === a.id ? "text-blue-100" : "text-slate-500"}`}>
                  {a.reference_number} &bull; {a.department_name} &bull; {a.designation_title}
                </p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs">
        {!detail ? (
          <p className="py-12 text-center text-slate-500">Select an application on the left to review details, verify documents, or update status.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold">{detail.applicant.full_name}</h3>
                <p className="text-slate-500">
                  {detail.reference_number} &bull; {detail.department_name} &bull; {detail.designation_title}
                </p>
                <p className="text-[11px] text-slate-500">
                  Age: {detail.applicant.calculated_age ?? "—"} &bull; {detail.applicant.email} &bull; {detail.applicant.contact_number}
                </p>
              </div>
              <span className="rounded-full bg-blue-100 text-[#153e75] dark:bg-blue-950 dark:text-blue-300 px-3 py-1 font-bold">
                {detail.status}
              </span>
            </div>

            {detail.converted_employee_code && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 flex items-center justify-between">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" /> Converted to Employee: {detail.converted_employee_code}
                </span>
                <Link href={`/employees/declarations?employee_id=${detail.converted_employee_id}`} className="font-semibold text-[#153e75] hover:underline">
                  Open Declarations
                </Link>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <p className="font-bold mb-1">Qualifications ({detail.qualifications.length})</p>
                {detail.qualifications.map((q) => (
                  <p key={q.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    {q.degree_type.toUpperCase()} {q.subject} ({q.year || "—"}) — {q.college}
                  </p>
                ))}
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <p className="font-bold mb-1">Experience ({detail.experiences.length})</p>
                {detail.experiences.map((ex) => (
                  <p key={ex.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    {ex.role_key} @ {ex.institution} ({ex.from_date || "?"} to {ex.is_ongoing ? "Ongoing" : ex.to_date || "?"})
                  </p>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <p className="font-bold">Uploaded Documents (Private Storage)</p>
              {detail.documents.length === 0 ? (
                <p className="text-slate-500">No documents uploaded.</p>
              ) : (
                detail.documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      {doc.title} ({doc.original_filename})
                    </span>
                    <a
                      href={`/api/v1/recruitment/documents/${doc.id}/download/`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#153e75] dark:text-blue-400 font-semibold hover:underline"
                    >
                      <Download className="h-3 w-3" /> View
                    </a>
                  </div>
                ))
              )}
            </div>

            {detail.can_view_hr_notes && (
              <div className="space-y-1.5">
                <label className="block font-bold">Restricted HR Notes</label>
                <textarea rows={2} value={hrNote} onChange={(e) => setHrNote(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/recruitment/applications/${detail.id}/`, {
                      method: "PATCH",
                      body: JSON.stringify({ restricted_hr_notes: hrNote }),
                    });
                    toast({ title: "HR notes saved", type: "success" });
                  }}
                  className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1 font-semibold"
                >
                  Save Notes
                </button>
              </div>
            )}

            {/* Status Transitions & Offer */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
              <p className="font-bold">Workflow Actions</p>
              <input
                placeholder="Optional transition note..."
                value={transitionNote}
                onChange={(e) => setTransitionNote(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
              />
              <div className="flex flex-wrap gap-2">
                {detail.allowed_next_statuses
                  .filter((s) => s !== "Converted to Employee")
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleTransition(s)}
                      className="rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Move to {s}
                    </button>
                  ))}
                {detail.status === "Selected" && (
                  <button type="button" onClick={() => handleOffer("issue")} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">
                    Issue Offer Letter
                  </button>
                )}
                {detail.status === "Offer Issued" && (
                  <button type="button" onClick={() => handleOffer("accept")} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">
                    Mark Offer Accepted
                  </button>
                )}
                {(detail.status === "Offer Accepted" || detail.status === "Document Verification" || detail.status === "Joining Confirmed") && (
                  <Link href={`/hr/onboarding?id=${detail.id}`} className="rounded-lg border border-[#153e75] px-3 py-1.5 font-semibold text-[#153e75] dark:text-blue-400">
                    Open Onboarding &amp; Convert
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function HRApplicationsPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading applications...</div>}>
        <HRApplicationsInner />
      </Suspense>
    </AppShell>
  );
}
