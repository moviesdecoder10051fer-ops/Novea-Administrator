"use client";

import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { ApiError, ensureCsrfToken } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";

interface ImportFieldMeta {
  key: string;
  label: string;
  required: boolean;
}

interface PreviewRow {
  row_num: number;
  status: "valid" | "invalid" | "duplicate";
  errors: string[];
  duplicate_match: string | null;
  data: Record<string, unknown>;
}

interface PreviewResponse {
  module: string;
  filename: string;
  headers: string[];
  mapping: Record<string, string>;
  fields: ImportFieldMeta[];
  total_rows: number;
  valid_count: number;
  invalid_count: number;
  duplicate_count: number;
  rows: PreviewRow[];
}

interface CommitError {
  row_num: number;
  identifier: string;
  reason: string;
}

interface CommitResponse {
  cancelled: boolean;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  failed_count: number;
  errors: CommitError[];
  detail?: string;
}

interface ImportModalProps {
  open: boolean;
  module: "employees" | "students";
  onClose: () => void;
  onSuccess: () => void;
}

export function ImportModal({ open, module, onClose, onSuccess }: ImportModalProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update" | "cancel">("skip");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitResult, setCommitResult] = useState<CommitResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const titleLabel = module === "employees" ? "Import Employees" : "Import Students";

  const resetState = () => {
    setSelectedFile(null);
    setPreview(null);
    setMapping({});
    setDuplicateMode("skip");
    setCommitResult(null);
    setErrorMsg(null);
    setLoadingPreview(false);
    setCommitting(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const downloadTemplate = async (fmt: "xlsx" | "csv", mode: "sample" | "blank" = "sample") => {
    try {
      const res = await fetch(`/api/v1/imports/${module}/template/?file_format=${fmt}&mode=${mode}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to download template");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const baseName = module === "employees" ? "Employee_Import_Template" : "Student_Import_Template";
      a.download = `${baseName}.${fmt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast({ title: `Template downloaded (${fmt.toUpperCase()})`, type: "success" });
    } catch {
      toast({ title: "Template download failed", type: "error" });
    }
  };

  const runPreview = async (file: File, customMapping?: Record<string, string>) => {
    setErrorMsg(null);
    setCommitResult(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
      setErrorMsg("Unsupported file type. Please upload an .xlsx or .csv file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("File exceeds the 5 MB maximum limit.");
      return;
    }

    setSelectedFile(file);
    setLoadingPreview(true);
    try {
      const token = await ensureCsrfToken();
      const formData = new FormData();
      formData.append("file", file);
      if (customMapping) {
        formData.append("mapping", JSON.stringify(customMapping));
      }

      const res = await fetch(`/api/v1/imports/${module}/preview/`, {
        method: "POST",
        headers: token ? { "X-CSRFToken": token } : {},
        credentials: "include",
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new ApiError(payload.detail || "Preview failed", res.status, payload);
      }

      setPreview(payload as PreviewResponse);
      setMapping(payload.mapping || {});
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to parse uploaded file.";
      setErrorMsg(msg);
      setPreview(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleMappingChange = (srcHeader: string, targetKey: string) => {
    const next = { ...mapping, [srcHeader]: targetKey };
    setMapping(next);
    if (selectedFile) {
      runPreview(selectedFile, next);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch(`/api/v1/imports/${module}/commit/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-CSRFToken": token } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          duplicate_mode: duplicateMode,
          rows: preview.rows,
        }),
      });
      const data = (await res.json()) as CommitResponse;
      if (!res.ok) {
        throw new ApiError(data.detail || "Import failed", res.status, data);
      }
      setCommitResult(data);
      if (data.cancelled) {
        toast({ title: "Import cancelled", description: data.detail, type: "info" });
      } else {
        toast({
          title: "Import completed",
          description: `Created: ${data.created_count}, Updated: ${data.updated_count}, Skipped: ${data.skipped_count}`,
          type: "success",
        });
        onSuccess();
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Import failed.";
      setErrorMsg(msg);
    } finally {
      setCommitting(false);
    }
  };

  const downloadErrorReport = async () => {
    if (!preview) return;
    const allErrors: CommitError[] = [
      ...preview.rows
        .filter((r) => r.status === "invalid")
        .map((r) => ({
          row_num: r.row_num,
          identifier: String(
            r.data.employee_id || r.data.registration_number || r.data.email || `Row ${r.row_num}`
          ),
          reason: r.errors.join("; "),
        })),
      ...(commitResult?.errors || []),
    ];

    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/v1/imports/error-report/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "X-CSRFToken": token } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ errors: allErrors }),
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${module}_import_errors.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast({ title: "Failed to download error report", type: "error" });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-label={titleLabel}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative z-10 w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-[#153e75] dark:text-blue-400" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{titleLabel}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Upload .xlsx or .csv (max 5 MB / 2,000 rows). Macros are never executed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                aria-label="Close import dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Step 1: Template & Dropzone */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
                <div>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">Need a formatted template?</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Download the institutional template with required columns and leading-zero protection.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTemplate("xlsx")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Excel Template
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTemplate("csv")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV Template
                  </button>
                </div>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) runPreview(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  dragging
                    ? "border-[#153e75] bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30"
                    : "border-slate-300 dark:border-slate-700 hover:border-[#153e75] dark:hover:border-blue-500"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) runPreview(f);
                  }}
                />
                {loadingPreview ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-6 w-6 animate-spin text-[#153e75] dark:text-blue-400" />
                    <p className="font-semibold">Validating file and checking duplicates...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <Upload className="h-6 w-6 text-slate-400" />
                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                      {selectedFile ? `Selected: ${selectedFile.name}` : "Drag & drop .xlsx or .csv here, or click to browse"}
                    </p>
                    <p className="text-[11px] text-slate-500">Maximum file size: 5 MB &bull; Maximum rows: 2,000</p>
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-rose-700 dark:text-rose-300 font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Preview & Column Mapping */}
              {preview && (
                <div className="space-y-4">
                  {/* Summary Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <span className="text-slate-500">Total Rows</span>
                      <p className="text-base font-bold">{preview.total_rows}</p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30 p-2.5">
                      <span className="text-emerald-700 dark:text-emerald-400">Valid New</span>
                      <p className="text-base font-bold text-emerald-700 dark:text-emerald-300">{preview.valid_count}</p>
                    </div>
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/30 p-2.5">
                      <span className="text-amber-700 dark:text-amber-400">Duplicates</span>
                      <p className="text-base font-bold text-amber-700 dark:text-amber-300">{preview.duplicate_count}</p>
                    </div>
                    <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30 p-2.5">
                      <span className="text-rose-700 dark:text-rose-400">Invalid Rows</span>
                      <p className="text-base font-bold text-rose-700 dark:text-rose-300">{preview.invalid_count}</p>
                    </div>
                  </div>

                  {/* Column Mapping */}
                  <details className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                    <summary className="cursor-pointer font-semibold text-slate-800 dark:text-slate-200">
                      Column Mapping ({preview.headers.length} columns detected)
                    </summary>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {preview.headers.map((hdr) => (
                        <div key={hdr} className="flex items-center gap-2">
                          <span className="truncate w-28 font-mono text-[11px] text-slate-600 dark:text-slate-400" title={hdr}>
                            {hdr}
                          </span>
                          <select
                            value={mapping[hdr] || ""}
                            onChange={(e) => handleMappingChange(hdr, e.target.value)}
                            className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-[11px]"
                          >
                            <option value="">-- Ignore --</option>
                            {preview.fields.map((f) => (
                              <option key={f.key} value={f.key}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </details>

                  {/* Duplicate Handling */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                    <p className="font-semibold">Duplicate Record Handling Mode</p>
                    <div className="flex flex-wrap gap-4">
                      {[
                        { val: "skip", label: "Skip duplicates (recommended)" },
                        { val: "update", label: "Update matching records" },
                        { val: "cancel", label: "Cancel import if duplicates found" },
                      ].map((opt) => (
                        <label key={opt.val} className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="duplicateMode"
                            value={opt.val}
                            checked={duplicateMode === opt.val}
                            onChange={() => setDuplicateMode(opt.val as typeof duplicateMode)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="max-h-56 overflow-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                          <tr>
                            <th className="px-3 py-2">Row</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2">Name</th>
                            <th className="px-3 py-2">Email</th>
                            <th className="px-3 py-2">Validation / Duplicate Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {preview.rows.slice(0, 100).map((r) => (
                            <tr
                              key={r.row_num}
                              className={
                                r.status === "invalid"
                                  ? "bg-rose-50/70 dark:bg-rose-950/30"
                                  : r.status === "duplicate"
                                  ? "bg-amber-50/70 dark:bg-amber-950/30"
                                  : ""
                              }
                            >
                              <td className="px-3 py-2 font-mono">{r.row_num}</td>
                              <td className="px-3 py-2">
                                {r.status === "valid" && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                                  </span>
                                )}
                                {r.status === "duplicate" && (
                                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                                    <AlertTriangle className="h-3.5 w-3.5" /> Duplicate
                                  </span>
                                )}
                                {r.status === "invalid" && (
                                  <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold">
                                    <XCircle className="h-3.5 w-3.5" /> Invalid
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2">{String(r.data.full_name || "-")}</td>
                              <td className="px-3 py-2">{String(r.data.email || "-")}</td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                                {r.errors.length > 0
                                  ? r.errors.join("; ")
                                  : r.duplicate_match
                                  ? `Matches existing (${r.duplicate_match})`
                                  : "Ready to import"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Commit Result Summary */}
              {commitResult && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-2">
                  <p className="font-bold text-sm text-emerald-800 dark:text-emerald-300">
                    {commitResult.cancelled ? "Import Cancelled" : "Import Summary"}
                  </p>
                  <div className="flex flex-wrap gap-4">
                    <span>Created: <strong>{commitResult.created_count}</strong></span>
                    <span>Updated: <strong>{commitResult.updated_count}</strong></span>
                    <span>Skipped: <strong>{commitResult.skipped_count}</strong></span>
                    <span>Failed: <strong>{commitResult.failed_count}</strong></span>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs">
              <div>
                {preview && (preview.invalid_count > 0 || (commitResult?.failed_count ?? 0) > 0) && (
                  <button
                    type="button"
                    onClick={downloadErrorReport}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 px-3 py-1.5 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Error Report
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Close
                </button>
                {preview && !commitResult && (
                  <button
                    type="button"
                    disabled={committing || (preview.valid_count === 0 && preview.duplicate_count === 0)}
                    onClick={handleCommit}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    {committing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {committing ? "Importing..." : "Confirm & Import"}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
