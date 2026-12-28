"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";

interface InterviewRow {
  id: number;
  application: number;
  reference_number: string;
  applicant_name: string;
  scheduled_at: string;
  mode: string;
  location_or_link: string;
  panel_members: string;
  status: string;
  evaluations: { id: number; evaluator_name: string; technical_score: number; communication_score: number; teaching_score: number; overall_recommendation: string; remarks: string }[];
}

interface ShortlistedApp {
  id: number;
  reference_number: string;
  applicant_name: string;
  status: string;
}

export default function HRInterviewsPage() {
  const { toast } = useToast();
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);
  const [candidates, setCandidates] = useState<ShortlistedApp[]>([]);
  const [appId, setAppId] = useState("");
  const [schedAt, setSchedAt] = useState("");
  const [mode, setMode] = useState("In-Person");
  const [panel, setPanel] = useState("");
  const [location, setLocation] = useState("");

  const [evalTarget, setEvalTarget] = useState<number | null>(null);
  const [techScore, setTechScore] = useState(8);
  const [commScore, setCommScore] = useState(8);
  const [teachScore, setTeachScore] = useState(8);
  const [rec, setRec] = useState("Hire");
  const [remarks, setRemarks] = useState("");

  const load = useCallback(async () => {
    try {
      const [ivs, apps] = await Promise.all([
        apiFetch<InterviewRow[]>("/recruitment/interviews/"),
        apiFetch<ShortlistedApp[]>("/recruitment/applications/?status=Shortlisted"),
      ]);
      setInterviews(ivs);
      setCandidates(apps);
    } catch (e) {
      toast({ title: "Cannot load interviews", description: e instanceof ApiError ? e.message : undefined, type: "error" });
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/recruitment/applications/${appId}/interviews/`, {
        method: "POST",
        body: JSON.stringify({
          scheduled_at: schedAt,
          mode,
          location_or_link: location,
          panel_members: panel,
        }),
      });
      toast({ title: "Interview scheduled", type: "success" });
      setAppId("");
      setSchedAt("");
      load();
    } catch (err) {
      toast({ title: "Failed to schedule", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleEvaluate = async (ivId: number) => {
    try {
      await apiFetch(`/recruitment/interviews/${ivId}/evaluate/`, {
        method: "POST",
        body: JSON.stringify({
          technical_score: techScore,
          communication_score: commScore,
          teaching_score: teachScore,
          overall_recommendation: rec,
          remarks,
        }),
      });
      toast({ title: "Evaluation recorded", type: "success" });
      setEvalTarget(null);
      load();
    } catch (err) {
      toast({ title: "Evaluation error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  return (
    <AppShell>
      <div className="space-y-4 text-xs">
        <form onSubmit={handleSchedule} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Schedule Interview (Shortlisted Candidates)</h2>
          <div className="grid sm:grid-cols-5 gap-2.5">
            <select required value={appId} onChange={(e) => setAppId(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
              <option value="">Select Shortlisted Candidate</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.applicant_name} ({c.reference_number})</option>)}
            </select>
            <input required type="datetime-local" value={schedAt} onChange={(e) => setSchedAt(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
              <option value="In-Person">In-Person</option>
              <option value="Online">Online</option>
            </select>
            <input placeholder="Panel Members" value={panel} onChange={(e) => setPanel(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-2 font-semibold text-white">
              <CalendarCheck className="h-3.5 w-3.5" /> Schedule
            </button>
          </div>
          <input placeholder="Location / Meeting Link" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {interviews.length === 0 ? (
            <p className="p-6 text-center text-slate-500">No interviews scheduled yet.</p>
          ) : (
            interviews.map((iv) => (
              <div key={iv.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{iv.applicant_name} ({iv.reference_number})</p>
                    <p className="text-slate-500">{new Date(iv.scheduled_at).toLocaleString()} &bull; {iv.mode} &bull; Panel: {iv.panel_members || "—"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 font-semibold">{iv.status}</span>
                    <button type="button" onClick={() => setEvalTarget(evalTarget === iv.id ? null : iv.id)} className="rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white">
                      Record Evaluation
                    </button>
                  </div>
                </div>
                {iv.evaluations.map((ev) => (
                  <p key={ev.id} className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {ev.evaluator_name}: {ev.overall_recommendation} (Tech {ev.technical_score}/10, Comm {ev.communication_score}/10, Teaching {ev.teaching_score}/10)
                  </p>
                ))}
                {evalTarget === iv.id && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 grid sm:grid-cols-5 gap-2">
                    <input type="number" min={0} max={10} value={techScore} onChange={(e) => setTechScore(Number(e.target.value))} placeholder="Tech (0-10)" className="rounded border px-2 py-1.5 bg-white dark:bg-slate-950" />
                    <input type="number" min={0} max={10} value={commScore} onChange={(e) => setCommScore(Number(e.target.value))} placeholder="Comm (0-10)" className="rounded border px-2 py-1.5 bg-white dark:bg-slate-950" />
                    <input type="number" min={0} max={10} value={teachScore} onChange={(e) => setTeachScore(Number(e.target.value))} placeholder="Teach (0-10)" className="rounded border px-2 py-1.5 bg-white dark:bg-slate-950" />
                    <select value={rec} onChange={(e) => setRec(e.target.value)} className="rounded border px-2 py-1.5 bg-white dark:bg-slate-950">
                      <option value="Strong Hire">Strong Hire</option>
                      <option value="Hire">Hire</option>
                      <option value="Waitlist">Waitlist</option>
                      <option value="Reject">Reject</option>
                    </select>
                    <button type="button" onClick={() => handleEvaluate(iv.id)} className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white">
                      Save Evaluation
                    </button>
                    <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Evaluation remarks..." className="sm:col-span-5 rounded border px-2 py-1.5 bg-white dark:bg-slate-950" />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
