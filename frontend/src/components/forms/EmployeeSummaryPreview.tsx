"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, Edit3, Eye, FileText, Printer, RefreshCw } from "lucide-react";
import { ensureCsrfToken } from "@/lib/api";
import { EmployeeDocItem } from "./DocumentUploadChecklist";

interface EmployeeSummaryPreviewProps {
  payload: Record<string, unknown>;
  draftId?: number | null;
  employeeId?: number | null;
  isEditMode: boolean;
  isHrConversion?: boolean;
  documents: EmployeeDocItem[];
  missingMandatory: string[];
  requiredCompleted: number;
  requiredTotal: number;
  optionalCompleted: number;
  reviewedConfirmed: boolean;
  onReviewedConfirmedChange: (checked: boolean) => void;
  onJumpToStep: (step: number) => void;
  onFinalize: () => Promise<void>;
  finalizing: boolean;
}

export function EmployeeSummaryPreview({
  payload,
  draftId,
  employeeId,
  isEditMode,
  isHrConversion = false,
  documents,
  missingMandatory,
  requiredCompleted,
  requiredTotal,
  optionalCompleted,
  reviewedConfirmed,
  onReviewedConfirmedChange,
  onJumpToStep,
  onFinalize,
  finalizing,
}: EmployeeSummaryPreviewProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const generatePdfBlobUrl = useCallback(
    async (useDraftPayload = false) => {
      setLoadingPdf(true);
      setPdfError(null);
      try {
        const csrf = await ensureCsrfToken();
        const res = await fetch("/api/v1/employees/registration-pdf/", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "X-CSRFToken": csrf } : {}),
          },
          credentials: "include",
          body: JSON.stringify({
            mode: "declaration",
            form_id: "faculty_sr_tutor",
            payload,
            draft_id: draftId || undefined,
            employee_id: employeeId || undefined,
            use_draft_payload: useDraftPayload,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to generate PDF (${res.status})`);
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        return url;
      } catch (err) {
        setPdfError(err instanceof Error ? err.message : "PDF generation failed.");
        return null;
      } finally {
        setLoadingPdf(false);
      }
    },
    [payload, draftId, employeeId]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      generatePdfBlobUrl(!employeeId);
    }, 0);
    return () => {
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  const handleDownload = async () => {
    const url = await generatePdfBlobUrl(!employeeId);
    if (!url) return;
    const empCode =
      ((payload.employment as Record<string, unknown> | undefined)?.employee_id as string) ||
      (employeeId ? `EMP-${employeeId}` : "DRAFT");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${empCode}_Faculty_SR_Tutor_Declaration.pdf`;
    a.click();
  };

  const handlePrint = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.focus();
      iframeRef.current.contentWindow.print();
    } else if (pdfUrl) {
      window.open(pdfUrl, "_blank");
    }
  };

  const verifiedCount = documents.filter((d) => d.verification_status === "Verified").length;

  return (
    <div className="space-y-5">
      {/* Verification Summary & Edit Shortcuts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h4 className="text-sm font-bold">Verification Summary</h4>
          <ul className="text-xs space-y-1.5 text-slate-700 dark:text-slate-200">
            <li className="flex justify-between">
              <span>Required fields completed:</span>
              <strong>
                {requiredCompleted} / {requiredTotal}
              </strong>
            </li>
            <li className="flex justify-between">
              <span>Optional fields completed:</span>
              <strong>{optionalCompleted}</strong>
            </li>
            <li className="flex justify-between">
              <span>Documents uploaded:</span>
              <strong>{documents.length}</strong>
            </li>
            <li className="flex justify-between">
              <span>Documents verified:</span>
              <strong>{verifiedCount}</strong>
            </li>
          </ul>
          {missingMandatory.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-xs text-amber-800 dark:text-amber-300">
              <strong>Missing mandatory fields:</strong> {missingMandatory.join(", ")}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h4 className="text-sm font-bold">Edit Shortcuts</h4>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Jump back to any section to update details, then return to regenerate the PDF.
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              { label: "Edit Personal Details", step: 1 },
              { label: "Edit Qualifications", step: 2 },
              { label: "Edit Employment", step: 3 },
              { label: "Edit Documents", step: 4 },
            ].map((s) => (
              <button
                key={s.step}
                type="button"
                onClick={() => onJumpToStep(s.step)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h4 className="text-sm font-bold">Attachments &amp; PDF Actions</h4>
          <div className="max-h-24 overflow-y-auto space-y-1 text-xs">
            {documents.length === 0 ? (
              <p className="text-slate-500">No attachments uploaded.</p>
            ) : (
              documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{d.original_filename}</span>
                  <a
                    href={`/api/v1/employees/documents/${d.id}/download/`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#153e75] dark:text-blue-400 font-semibold shrink-0"
                  >
                    <Eye className="h-3 w-3" /> Preview
                  </a>
                </div>
              ))
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => generatePdfBlobUrl(!employeeId)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          </div>
        </div>
      </div>

      {/* Original Faculty / SR / Tutor / Demonstrator Declaration A4 PDF Preview */}
      <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-[#153e75]" />
            Original Declaration Preview — Faculty / SR / Tutor / Demonstrator Declaration Form
          </span>
          <span className="text-[11px] text-slate-500">A4 WeasyPrint PDF</span>
        </div>
        {pdfError && <p className="text-xs text-red-600">{pdfError}</p>}
        {loadingPdf ? (
          <div className="h-[520px] flex items-center justify-center text-xs text-slate-500">
            Generating Faculty / SR / Tutor Declaration A4 PDF...
          </div>
        ) : pdfUrl ? (
          <iframe
            ref={iframeRef}
            src={pdfUrl}
            title="Faculty SR Tutor Declaration A4 PDF Preview"
            className="w-full h-[640px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white"
          />
        ) : null}
      </div>

      {/* Final Confirmation */}
      <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={reviewedConfirmed}
            onChange={(e) => onReviewedConfirmedChange(e.target.checked)}
            className="h-4 w-4 rounded border-slate-400"
          />
          <span>I confirm that the employee information and supporting documents have been reviewed.</span>
        </label>

        <button
          type="button"
          disabled={!reviewedConfirmed || missingMandatory.length > 0 || finalizing}
          onClick={onFinalize}
          data-testid="finalize-employee-btn"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white"
        >
          <CheckCircle2 className="h-4 w-4" />
          {finalizing
            ? "Saving..."
            : isHrConversion
            ? "Convert to Employee"
            : isEditMode
            ? "Update Employee"
            : "Save Employee"}
        </button>
      </div>
    </div>
  );
}
