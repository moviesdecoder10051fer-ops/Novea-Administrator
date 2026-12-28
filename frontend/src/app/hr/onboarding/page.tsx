"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, ClipboardCheck, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";

interface AppSummary {
  id: number;
  reference_number: string;
  applicant_name: string;
  status: string;
  department_name: string;
  designation_title: string;
  converted_employee: number | null;
  converted_employee_code: string | null;
}

interface ConversionPreview {
  reference_number: string;
  status: string;
  can_convert: boolean;
  missing_requirements: string[];
  final_department: { id: number; name: string };
  final_designation: { id: number; title: string };
  joining_date: string;
  proposed_employee_id: string;
  duplicate_matches: { id: number; employee_id: string; full_name: string }[];
}

function HROnboardingInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("id");
  const { toast } = useToast();

  const [apps, setApps] = useState<AppSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialId ? Number(initialId) : null);
  const [docsVerified, setDocsVerified] = useState(false);
  const [joiningConfirmed, setJoiningConfirmed] = useState(false);
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().slice(0, 10));
  const [aebasId, setAebasId] = useState("");
  const [hprId, setHprId] = useState("");
  const [abhaId, setAbhaId] = useState("");
  const [pan, setPan] = useState("");
  const [aadhaar, setAadhaar] = useState("");
  const [preview, setPreview] = useState<ConversionPreview | null>(null);
  const [convertedResult, setConvertedResult] = useState<{ employee_id: number; employee_code: string; full_name: string } | null>(null);

  const loadList = useCallback(async () => {
    try {
      const all = await apiFetch<AppSummary[]>("/recruitment/applications/");
      setApps(
        all.filter((a) =>
          ["Offer Accepted", "Document Verification", "Joining Confirmed", "Converted to Employee"].includes(a.status)
        )
      );
    } catch {}
  }, []);

  const loadSelected = useCallback(async (id: number) => {
    try {
      const [ob, pv] = await Promise.all([
        apiFetch<{ docs_verified: boolean; joining_confirmed: boolean; joining_date: string | null }>(`/recruitment/applications/${id}/onboarding/`),
        apiFetch<ConversionPreview>(`/recruitment/applications/${id}/conversion-preview/`).catch(() => null),
      ]);
      setDocsVerified(ob.docs_verified);
      setJoiningConfirmed(ob.joining_confirmed);
      if (ob.joining_date) setJoiningDate(ob.joining_date);
      setPreview(pv);
    } catch (e) {
      toast({ title: "Cannot load onboarding record", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadList();
    }, 0);
    return () => clearTimeout(t);
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      const t = setTimeout(() => {
        void loadSelected(selectedId);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [selectedId, loadSelected]);

  const handleSaveOnboarding = async () => {
    if (!selectedId) return;
    try {
      const body: Record<string, unknown> = {
        docs_verified: docsVerified,
        joining_confirmed: joiningConfirmed,
        joining_date: joiningDate,
      };
      if (aebasId) body.aebas_id = aebasId;
      if (hprId) body.hpr_id = hprId;
      if (abhaId) body.abha_id = abhaId;
      if (pan) body.pan = pan;
      if (aadhaar) body.aadhaar = aadhaar;

      await apiFetch(`/recruitment/applications/${selectedId}/onboarding/`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      toast({ title: "Onboarding updated", type: "success" });
      loadList();
      loadSelected(selectedId);
    } catch (e) {
      toast({ title: "Save failed", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  };

  const handleConvert = async () => {
    if (!selectedId) return;
    try {
      const res = await apiFetch<{ employee_id: number; employee_code: string; full_name: string }>(
        `/recruitment/applications/${selectedId}/convert/`,
        { method: "POST", body: JSON.stringify({ joining_date: joiningDate }) }
      );
      setConvertedResult(res);
      toast({ title: "Converted to Employee", description: `Employee ID: ${res.employee_code}`, type: "success" });
      loadList();
      loadSelected(selectedId);
    } catch (e) {
      toast({ title: "Conversion failed", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-4 text-xs">
      <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Onboarding Candidates</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          {apps.length === 0 ? (
            <p className="p-4 text-center text-slate-500">No candidates in onboarding yet.</p>
          ) : (
            apps.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedId(a.id)}
                className={`w-full text-left px-3 py-2.5 ${selectedId === a.id ? "bg-[#153e75] text-white" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"}`}
              >
                <p className="font-semibold">{a.applicant_name} ({a.reference_number})</p>
                <p className={`text-[11px] ${selectedId === a.id ? "text-blue-100" : "text-slate-500"}`}>{a.status}</p>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        {!selectedId ? (
          <p className="py-12 text-center text-slate-500">Select an onboarding candidate to verify documents, record encrypted IDs, and convert to Employee.</p>
        ) : (
          <>
            <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400 flex items-center gap-1.5">
              <ClipboardCheck className="h-4 w-4" /> Onboarding Verification &amp; Sensitive IDs (Encrypted)
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <input placeholder="AEBAS ID" value={aebasId} onChange={(e) => setAebasId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
              <input placeholder="HPR ID" value={hprId} onChange={(e) => setHprId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
              <input placeholder="ABHA ID" value={abhaId} onChange={(e) => setAbhaId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
              <input placeholder="PAN" value={pan} onChange={(e) => setPan(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
              <input placeholder="Aadhaar" value={aadhaar} onChange={(e) => setAadhaar(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono" />
              <input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2" />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={docsVerified} onChange={(e) => setDocsVerified(e.target.checked)} />
                Documents Verified
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={joiningConfirmed} onChange={(e) => setJoiningConfirmed(e.target.checked)} />
                Joining Confirmed
              </label>
              <button type="button" onClick={handleSaveOnboarding} className="rounded-lg bg-[#153e75] dark:bg-blue-600 px-4 py-2 font-semibold text-white">
                Save Onboarding
              </button>
            </div>

            {preview && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-2">
                <p className="font-bold text-[#153e75] dark:text-blue-400">Conversion Review</p>
                <p><strong>Proposed Employee ID:</strong> <span className="font-mono">{preview.proposed_employee_id}</span></p>
                <p><strong>Department / Designation:</strong> {preview.final_department.name} &bull; {preview.final_designation.title}</p>
                {preview.missing_requirements.length > 0 && (
                  <p className="text-rose-600"><strong>Missing:</strong> {preview.missing_requirements.join(" ")}</p>
                )}
                {preview.duplicate_matches.length > 0 && (
                  <p className="text-amber-700"><strong>Possible Duplicate Employees:</strong> {preview.duplicate_matches.map((d) => `${d.employee_id} (${d.full_name})`).join(", ")}</p>
                )}
                <button
                  type="button"
                  disabled={!preview.can_convert}
                  onClick={handleConvert}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
                >
                  <UserPlus className="h-3.5 w-3.5" /> Convert to Employee
                </button>
              </div>
            )}

            {convertedResult && (
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center justify-between">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" /> Created Employee {convertedResult.employee_code} ({convertedResult.full_name})
                </span>
                <div className="flex gap-3">
                  <Link href={`/employees/entry?id=${convertedResult.employee_id}`} className="font-semibold text-[#153e75] hover:underline">
                    View / Edit Employee
                  </Link>
                  <Link href={`/employees/declarations?employee_id=${convertedResult.employee_id}`} className="font-semibold text-[#153e75] hover:underline">
                    Open Declarations
                  </Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function HROnboardingPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading onboarding...</div>}>
        <HROnboardingInner />
      </Suspense>
    </AppShell>
  );
}
