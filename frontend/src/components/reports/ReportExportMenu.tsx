"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, FileType2, Loader2 } from "lucide-react";

export type ExportFormat = "xlsx" | "pdf" | "csv" | "docx";
export type ExportScope = "filtered" | "selected" | "current_page";

interface ReportExportMenuProps {
  onExport: (format: ExportFormat, scope: ExportScope) => Promise<void> | void;
  exporting?: ExportFormat | null;
  filteredCount: number;
  selectedCount: number;
  currentPageCount: number;
  canExportExcel?: boolean;
  canExportPdf?: boolean;
}

export function ReportExportMenu({
  onExport,
  exporting = null,
  filteredCount,
  selectedCount,
  currentPageCount,
  canExportExcel = true,
  canExportPdf = true,
}: ReportExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<ExportScope>("filtered");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const effScope: ExportScope = selectedCount === 0 && scope === "selected" ? "filtered" : scope;

  const trigger = async (fmt: ExportFormat) => {
    setOpen(false);
    await onExport(fmt, effScope);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="export-menu-button"
        disabled={Boolean(exporting) || (!canExportExcel && !canExportPdf)}
        onClick={() => setOpen((o) => !o)}
        className="h-[30px] inline-flex items-center gap-1.5 rounded-[6px] bg-[#153e75] hover:bg-[#0f2d56] px-2.5 text-xs font-semibold text-white disabled:opacity-50 transition"
      >
        {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
        <span>Export</span>
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          data-testid="export-menu-popover"
          className="absolute right-0 mt-1.5 z-40 w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden"
        >
          {selectedCount > 0 && (
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 space-y-1 text-[11px] bg-slate-50 dark:bg-slate-800/50">
              <p className="font-semibold text-slate-600 dark:text-slate-300">Export Scope</p>
              {(
                [
                  ["filtered", `All filtered records (${filteredCount})`],
                  ["selected", `Selected records (${selectedCount})`],
                  ["current_page", `Current page (${currentPageCount})`],
                ] as const
              ).map(([key, lbl]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="exportScope"
                    checked={effScope === key}
                    onChange={() => setScope(key)}
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          )}

          <div className="py-1 text-xs">
            {canExportExcel && (
              <button
                type="button"
                data-testid="export-excel-option"
                onClick={() => trigger("xlsx")}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Export Excel (.xlsx)</span>
              </button>
            )}
            {canExportPdf && (
              <button
                type="button"
                data-testid="export-pdf-option"
                onClick={() => trigger("pdf")}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileText className="w-4 h-4 text-red-700" />
                <span>Export PDF (.pdf)</span>
              </button>
            )}
            {canExportExcel && (
              <>
                <button
                  type="button"
                  data-testid="export-csv-option"
                  onClick={() => trigger("csv")}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileType2 className="w-4 h-4 text-blue-700" />
                  <span>Export CSV (.csv)</span>
                </button>
                <button
                  type="button"
                  data-testid="export-docx-option"
                  onClick={() => trigger("docx")}
                  className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileText className="w-4 h-4 text-indigo-700" />
                  <span>Export Word (.docx)</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
