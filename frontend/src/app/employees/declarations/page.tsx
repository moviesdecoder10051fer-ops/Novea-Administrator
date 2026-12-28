"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit,
  FileCheck2,
  Loader2,
  Printer,
  Search,
  User as UserIcon,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Employee, PaginatedResponse } from "@/types";

interface CompletenessResult {
  employee_id: number;
  employee_code: string;
  full_name: string;
  department_name: string;
  designation_title: string;
  suggested_form: "faculty" | "faculty_sr_tutor" | "resident_sr";
  form_id: string;
  template: {
    form_id: string;
    version: string;
    title: string;
    is_approved: boolean;
    notes: string;
  };
  completeness: {
    is_complete: boolean;
    percentage: number;
    filled_required: number;
    total_required: number;
    missing_required: Array<{ key: string; label: string }>;
    missing_optional: Array<{ key: string; label: string }>;
    vmch_service: string;
    total_teaching_experience: string;
  };
  has_photo: boolean;
}

const FORM_OPTIONS = [
  { id: "faculty", label: "Faculty Declaration Form" },
  { id: "faculty_sr_tutor", label: "Faculty / SR / Tutor Declaration Form" },
  { id: "resident_sr", label: "Residency / SR Declaration Form" },
  { id: "all_combined", label: "All Three Forms Combined (In Order)" },
] as const;

function DeclarationsInner() {
  const searchParams = useSearchParams();
  const initialEmpId = searchParams.get("employee_id");
  const { user } = useAuth();
  const { toast } = useToast();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const canAccess =
    user?.role === "admin" || (user?.role === "operator" && Boolean(user?.can_view_sensitive_declarations));

  const [search, setSearch] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(
    initialEmpId ? Number(initialEmpId) : null
  );
  const [formId, setFormId] = useState<string>("faculty");
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [financialYear, setFinancialYear] = useState("2026-27");
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftMode, setDraftMode] = useState(true);

  const [comp, setComp] = useState<CompletenessResult | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [loadingComp, setLoadingComp] = useState(false);

  useEffect(() => {
    if (!canAccess) return;
    const t = setTimeout(() => {
      const p = new URLSearchParams({ page_size: "30" });
      if (search.trim()) p.set("search", search.trim());
      apiFetch<PaginatedResponse<Employee>>(`/employees/?${p.toString()}`)
        .then((res) => setEmployees(res.results))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [search, canAccess]);

  const loadCompleteness = useCallback(
    async (empId: number, activeForm: string) => {
      setLoadingComp(true);
      try {
        const effForm = activeForm === "all_combined" ? "faculty" : activeForm;
        const p = new URLSearchParams({
          form_id: effForm,
          academic_year: academicYear,
          financial_year: financialYear,
          as_of_date: asOfDate,
        });
        const res = await apiFetch<CompletenessResult>(
          `/declarations/employees/${empId}/completeness/?${p.toString()}`
        );
        setComp(res);

        if (res.has_photo) {
          const imgRes = await fetch(`/api/v1/declarations/employees/${empId}/photo/`, {
            credentials: "include",
          });
          if (imgRes.ok) {
            const blob = await imgRes.blob();
            const u = URL.createObjectURL(blob);
            setPhotoUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return u;
            });
          }
        } else {
          setPhotoUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return null;
          });
        }
      } catch (err) {
        toast({
          title: "Cannot load declaration completeness",
          description: err instanceof ApiError ? err.message : undefined,
          type: "error",
        });
      } finally {
        setLoadingComp(false);
      }
    },
    [academicYear, financialYear, asOfDate, toast]
  );

  useEffect(() => {
    if (selectedEmpId && canAccess) {
      const t = setTimeout(() => {
        void loadCompleteness(selectedEmpId, formId);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [selectedEmpId, formId, canAccess, loadCompleteness]);

  const handleSelectEmployee = async (emp: Employee) => {
    setSelectedEmpId(emp.id);
    setPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    // Auto-suggest form based on designation
    try {
      const res = await apiFetch<CompletenessResult>(`/declarations/employees/${emp.id}/completeness/`);
      setFormId(res.suggested_form);
    } catch {
      // keep current
    }
  };

  const renderPdf = async (download = false) => {
    if (!selectedEmpId) return;
    setRendering(true);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/v1/declarations/render/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-CSRFToken": token } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          employee_id: selectedEmpId,
          form_id: formId,
          academic_year: academicYear,
          financial_year: financialYear,
          as_of_date: asOfDate,
          draft_mode: draftMode,
          inline: !download,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new ApiError(err.detail || "Render failed", res.status, err);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (download) {
        const disp = res.headers.get("Content-Disposition") || "";
        const m = disp.match(/filename="?([^"]+)"?/i);
        const a = document.createElement("a");
        a.href = url;
        a.download = m?.[1] || `declaration_${formId}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast({ title: "Declaration PDF downloaded", type: "success" });
      } else {
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        toast({ title: "A4 PDF preview generated", type: "success" });
      }
    } catch (err) {
      toast({
        title: "Declaration Render Error",
        description: err instanceof ApiError ? err.message : "Failed to generate PDF",
        type: "error",
      });
    } finally {
      setRendering(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="max-w-2xl mx-auto rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-6 text-sm text-amber-800 dark:text-amber-300">
        You do not have permission to access Employee Declarations or sensitive identity records. Contact an Administrator to request explicit declaration permission.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Employee Search & Selection */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">
            1. Select Employee
          </h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, department..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {employees.map((emp) => {
              const active = emp.id === selectedEmpId;
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => handleSelectEmployee(emp)}
                  className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                    active
                      ? "bg-[#153e75] text-white dark:bg-blue-600"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <p className="font-semibold truncate">{emp.full_name}</p>
                  <p className={`text-[11px] truncate ${active ? "text-blue-100" : "text-slate-500 dark:text-slate-400"}`}>
                    {emp.employee_id} &bull; {emp.department_name} &bull; {emp.designation_title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Declaration Form Config, Completeness, & Actions */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedEmpId ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500">
              Select an employee on the left to inspect declaration completeness and generate A4 forms.
            </div>
          ) : (
            <>
              {/* Selected Employee Banner + Form Controls */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                      {photoUrl ? (
                        <Image src={photoUrl} alt="Employee" width={48} height={56} unoptimized className="h-full w-full object-cover" />
                      ) : (
                        <UserIcon className="h-6 w-6 text-slate-400" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold">{comp?.full_name || "Loading..."}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {comp?.employee_code} &bull; {comp?.department_name} &bull; {comp?.designation_title}
                      </p>
                      {comp && (
                        <p className="text-[11px] text-[#153e75] dark:text-blue-400 font-medium mt-0.5">
                          VMCH Service: {comp.completeness.vmch_service} &bull; Total Teaching: {comp.completeness.total_teaching_experience}
                        </p>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/employees/entry?id=${selectedEmpId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Edit Employee
                  </Link>
                </div>

                {/* Form Selection & Period */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">
                      Declaration Form {comp ? `(Suggested: ${comp.suggested_form})` : ""}
                    </label>
                    <select
                      value={formId}
                      onChange={(e) => setFormId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    >
                      {FORM_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Academic Year</label>
                    <input
                      type="text"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Financial Year</label>
                    <input
                      type="text"
                      value={financialYear}
                      onChange={(e) => setFinancialYear(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">As-Of Date</label>
                    <input
                      type="date"
                      value={asOfDate}
                      onChange={(e) => setAsOfDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end justify-between flex-wrap gap-3">
                    <label className="inline-flex items-center gap-2 cursor-pointer pb-1.5">
                      <input
                        type="checkbox"
                        checked={draftMode}
                        onChange={(e) => setDraftMode(e.target.checked)}
                      />
                      <span className="font-semibold">
                        Draft PDF Mode {comp && !comp.template.is_approved ? "(Template Draft Only)" : ""}
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={rendering}
                        onClick={() => renderPdf(false)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-60"
                      >
                        {rendering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />}
                        Generate A4 Preview
                      </button>
                      <button
                        type="button"
                        disabled={!pdfUrl}
                        onClick={() => iframeRef.current?.contentWindow?.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold disabled:opacity-40"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print PDF
                      </button>
                      <button
                        type="button"
                        disabled={rendering}
                        onClick={() => renderPdf(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-600 text-rose-700 dark:text-rose-400 px-3 py-2 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                    </div>
                  </div>
                </div>

                {/* Completeness Summary */}
                {!loadingComp && comp && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold flex items-center gap-1.5">
                        {comp.completeness.is_complete ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-600" />
                        )}
                        Completeness: {comp.completeness.percentage}% ({comp.completeness.filled_required}/{comp.completeness.total_required} required)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Template: {comp.template.version} ({comp.template.is_approved ? "Approved" : "Draft"})
                      </span>
                    </div>
                    {comp.completeness.missing_required.length > 0 && (
                      <p className="text-[11px] text-rose-700 dark:text-rose-400">
                        <strong>Missing Required:</strong>{" "}
                        {comp.completeness.missing_required.map((m) => m.label).join(", ")}
                      </p>
                    )}
                    {comp.completeness.missing_optional.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        <strong>Optional / Unrecorded:</strong>{" "}
                        {comp.completeness.missing_optional.map((m) => m.label).join(", ")}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* A4 PDF Preview Iframe */}
              {pdfUrl && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                  <iframe
                    ref={iframeRef}
                    src={pdfUrl}
                    title="Employee Declaration A4 PDF Preview"
                    className="w-full h-[760px] border-0"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function EmployeeDeclarationsPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading declarations...</div>}>
        <DeclarationsInner />
      </Suspense>
    </AppShell>
  );
}
