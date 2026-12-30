"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, Download, Eye, Trash2, Upload, User as UserIcon } from "lucide-react";
import { apiFetch, ensureCsrfToken } from "@/lib/api";

export interface EmployeeDocItem {
  id: number;
  category: string;
  document_name: string;
  requirement: string;
  original_filename: string;
  content_type: string;
  file_size: number;
  verification_status: "Uploaded" | "Verified" | "Rejected";
  uploaded_at: string;
}

export const DOCUMENT_CATEGORIES = [
  { key: "profile_photo", label: "01. Profile Photograph", requirement: "Optional", accept: ".jpg,.jpeg,.png" },
  { key: "aadhaar_id", label: "02. Aadhaar / Government Photo ID", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "pan_card", label: "03. PAN Card", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "address_proof", label: "04. Address Proof", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "dob_proof", label: "05. Date of Birth Proof", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "ug_degree", label: "06. Undergraduate Degree Certificate", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "pg_degree", label: "07. Postgraduate Degree Certificate", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "additional_qual", label: "08. Additional Qualification Certificate", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "medical_reg", label: "09. Medical Council Registration", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "experience_cert", label: "10. Experience Certificate", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "relieving_order", label: "11. Relieving Order", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "appointment_order", label: "12. Appointment Order", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "promotion_order", label: "13. Promotion Order", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "nmc_docs", label: "14. NMC Supporting Documents", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "form_16", label: "15. Form 16", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
  { key: "other_docs", label: "16. Other Supporting Documents", requirement: "Optional", accept: ".jpg,.jpeg,.png,.pdf" },
];

interface DocumentUploadChecklistProps {
  employeeId?: number | null;
  draftId?: number | null;
  documents: EmployeeDocItem[];
  canVerify?: boolean;
  onRefresh: () => void;
  onEnsureDraft: () => Promise<number | null>;
}

export function DocumentUploadChecklist({
  employeeId,
  draftId,
  documents,
  canVerify = false,
  onRefresh,
  onEnsureDraft,
}: DocumentUploadChecklistProps) {
  const [uploadingCat, setUploadingCat] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const photoDoc = documents.find((d) => d.category === "profile_photo");

  const handleUpload = async (category: string, documentName: string, requirement: string, file: File) => {
    setUploadingCat(category);
    setErrorMsg(null);
    try {
      let targetDraftId = draftId;
      if (!employeeId && !targetDraftId) {
        targetDraftId = await onEnsureDraft();
      }
      if (!employeeId && !targetDraftId) {
        throw new Error("Save draft first before uploading documents.");
      }

      const fd = new FormData();
      if (employeeId) fd.append("employee", String(employeeId));
      else if (targetDraftId) fd.append("draft", String(targetDraftId));
      fd.append("category", category);
      fd.append("document_name", documentName);
      fd.append("requirement", requirement);
      fd.append("file", file);

      const csrf = await ensureCsrfToken();
      const res = await fetch("/api/v1/employees/documents/", {
        method: "POST",
        headers: csrf ? { "X-CSRFToken": csrf } : {},
        body: fd,
        credentials: "include",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Upload failed (${res.status})`);
      }
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingCat(null);
    }
  };

  const handleDelete = async (docId: number) => {
    try {
      await apiFetch(`/employees/documents/${docId}/`, { method: "DELETE" });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to remove document.");
    }
  };

  const handleVerify = async (docId: number, statusVal: "Verified" | "Rejected") => {
    try {
      await apiFetch(`/employees/documents/${docId}/verify/`, {
        method: "POST",
        body: JSON.stringify({ verification_status: statusVal }),
      });
      onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed.");
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Section A: Profile Photograph */}
      <div className="rounded-xl border border-slate-300 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="h-[135px] w-[105px] shrink-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
          {photoDoc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/v1/employees/documents/${photoDoc.id}/download/`}
              alt="Employee passport photograph"
              className="h-full w-full object-cover"
            />
          ) : (
            <UserIcon className="h-10 w-10 text-slate-400" />
          )}
        </div>
        <div className="space-y-2">
          <h4 className="text-sm font-bold">Profile Photograph (Passport Size 35×45mm)</h4>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Upload JPEG or PNG photograph (max 5 MB). Stored privately and rendered on Registration PDF.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept=".jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload("profile_photo", "01. Profile Photograph", "Optional", f);
              }}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={uploadingCat === "profile_photo"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingCat === "profile_photo" ? "Uploading..." : photoDoc ? "Replace Photo" : "Upload Photo"}
            </button>
            {photoDoc && (
              <button
                type="button"
                onClick={() => handleDelete(photoDoc.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section D: Document Checklist Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-300 dark:border-slate-700">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-100 dark:bg-slate-800">
            <tr>
              <th className="px-3 py-2 text-left">Sl. No.</th>
              <th className="px-3 py-2 text-left">Document Name</th>
              <th className="px-3 py-2 text-left">Requirement</th>
              <th className="px-3 py-2 text-left">File Name</th>
              <th className="px-3 py-2 text-left">Uploaded Date</th>
              <th className="px-3 py-2 text-left">Verification Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {DOCUMENT_CATEGORIES.map((cat, idx) => {
              const doc = documents.find((d) => d.category === cat.key);
              return (
                <tr key={cat.key} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="px-3 py-2">{String(idx + 1).padStart(2, "0")}</td>
                  <td className="px-3 py-2 font-semibold">{cat.label.replace(/^\d+\.\s*/, "")}</td>
                  <td className="px-3 py-2">{cat.requirement}</td>
                  <td className="px-3 py-2">{doc ? doc.original_filename : "—"}</td>
                  <td className="px-3 py-2">{doc ? doc.uploaded_at.slice(0, 10) : "—"}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        doc?.verification_status === "Verified"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : doc?.verification_status === "Rejected"
                          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                          : doc
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {doc ? doc.verification_status : "Missing"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <label className="cursor-pointer inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                        <Upload className="h-3 w-3" />
                        <span>{uploadingCat === cat.key ? "..." : doc ? "Replace" : "Upload"}</span>
                        <input
                          type="file"
                          accept={cat.accept}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUpload(cat.key, cat.label, cat.requirement, f);
                          }}
                        />
                      </label>
                      {doc && (
                        <>
                          <a
                            href={`/api/v1/employees/documents/${doc.id}/download/`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px]"
                            title="Preview / Download"
                          >
                            <Eye className="h-3 w-3" />
                          </a>
                          <a
                            href={`/api/v1/employees/documents/${doc.id}/download/`}
                            download={doc.original_filename}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px]"
                            title="Download"
                          >
                            <Download className="h-3 w-3" />
                          </a>
                          {canVerify && doc.verification_status !== "Verified" && (
                            <button
                              type="button"
                              onClick={() => handleVerify(doc.id, "Verified")}
                              className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white"
                              title="Verify document"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Verify
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            className="inline-flex items-center rounded border border-red-300 px-2 py-1 text-[11px] text-red-700 dark:text-red-300"
                            title="Remove"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
