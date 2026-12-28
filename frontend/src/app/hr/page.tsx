"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, CalendarCheck, CheckCircle2, ClipboardCheck, UserCheck, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError } from "@/lib/api";

interface HRDashboardData {
  total_openings: number;
  total_applications: number;
  pending_review_count: number;
  shortlisted_count: number;
  interview_scheduled_count: number;
  interview_completed_count: number;
  interview_count: number;
  selected_count: number;
  rejected_count: number;
  waitlisted_count: number;
  offer_issued_count: number;
  joining_pending_count: number;
  onboarding_count: number;
  converted_count: number;
  recent_applications: {
    id: number;
    reference_number: string;
    applicant_name: string;
    department_name: string;
    designation_title: string;
    status: string;
    submitted_at: string;
  }[];
  upcoming_interviews: {
    id: number;
    reference_number: string;
    applicant_name: string;
    scheduled_at: string;
    mode: string;
  }[];
}

export default function HRDashboardPage() {
  const [data, setData] = useState<HRDashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<HRDashboardData>("/recruitment/dashboard/")
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Access denied or failed to load HR dashboard."));
  }, []);

  if (error) {
    return (
      <AppShell>
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-6 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      </AppShell>
    );
  }

  const kpis = [
    { label: "Total Applications", value: data?.total_applications ?? 0, icon: Users, href: "/hr/applications" },
    { label: "Pending Review", value: data?.pending_review_count ?? 0, icon: Briefcase, href: "/hr/applications?status=Submitted,Under Review" },
    { label: "Shortlisted", value: data?.shortlisted_count ?? 0, icon: UserCheck, href: "/hr/applications?status=Shortlisted" },
    { label: "Interview Scheduled", value: data?.interview_scheduled_count ?? 0, icon: CalendarCheck, href: "/hr/applications?status=Interview Scheduled" },
    { label: "Interview Completed", value: data?.interview_completed_count ?? 0, icon: CalendarCheck, href: "/hr/applications?status=Interview Completed" },
    { label: "Selected", value: data?.selected_count ?? 0, icon: CheckCircle2, href: "/hr/applications?status=Selected" },
    { label: "Rejected", value: data?.rejected_count ?? 0, icon: Users, href: "/hr/applications?status=Rejected" },
    { label: "Waiting List", value: data?.waitlisted_count ?? 0, icon: Users, href: "/hr/applications?status=Waitlisted" },
    { label: "Offer Issued", value: data?.offer_issued_count ?? 0, icon: ClipboardCheck, href: "/hr/applications?status=Offer Issued" },
    { label: "Joining Pending", value: data?.joining_pending_count ?? 0, icon: ClipboardCheck, href: "/hr/applications?status=Offer Accepted,Document Verification,Joining Confirmed" },
    { label: "Converted to Employee", value: data?.converted_count ?? 0, icon: CheckCircle2, href: "/hr/applications?status=Converted to Employee" },
  ];

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">HR Recruitment Overview</h2>
            <p className="text-xs text-slate-500">Applications remain separate from official Employee records until confirmed conversion.</p>
          </div>
          <Link
            href="/apply"
            target="_blank"
            className="rounded-lg bg-[#153e75] dark:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
          >
            Open Public /apply Portal
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <Link
                key={k.label}
                href={k.href}
                className="rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-[#153e75] bg-white dark:bg-slate-900 p-4 hover:shadow-sm transition-shadow"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500">{k.label}</span>
                  <Icon className="h-4 w-4 text-[#153e75] dark:text-blue-400" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">{k.value}</p>
              </Link>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Recent Applications</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(data?.recent_applications || []).length === 0 ? (
                <p className="py-6 text-center text-slate-500">No applications submitted yet.</p>
              ) : (
                data?.recent_applications.map((a) => (
                  <Link key={a.id} href={`/hr/applications?id=${a.id}`} className="flex items-center justify-between py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded">
                    <div>
                      <p className="font-semibold">{a.applicant_name} <span className="font-mono text-[11px] text-slate-400">({a.reference_number})</span></p>
                      <p className="text-[11px] text-slate-500">{a.department_name} &bull; {a.designation_title}</p>
                    </div>
                    <span className="rounded-full bg-blue-50 dark:bg-blue-950 text-[#153e75] dark:text-blue-300 px-2.5 py-0.5 text-[11px] font-semibold">
                      {a.status}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Upcoming Interviews</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(data?.upcoming_interviews || []).length === 0 ? (
                <p className="py-6 text-center text-slate-500">No upcoming interviews scheduled.</p>
              ) : (
                data?.upcoming_interviews.map((iv) => (
                  <div key={iv.id} className="flex items-center justify-between py-2.5 px-2">
                    <div>
                      <p className="font-semibold">{iv.applicant_name} ({iv.reference_number})</p>
                      <p className="text-[11px] text-slate-500">{iv.mode}</p>
                    </div>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {new Date(iv.scheduled_at).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
