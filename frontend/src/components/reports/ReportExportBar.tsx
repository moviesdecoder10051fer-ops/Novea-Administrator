"use client";

import React from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";

interface ReportExportBarProps {
  totalRecords: number;
  selectedCount: number;
  visibleColumnCount: number;
  exportingFormat?: "xlsx" | "pdf" | null;
  canExportExcel?: boolean;
  canExportPdf?: boolean;
  onExportExcel: () => void;
  onExportPdf: () => void;
}

export function ReportExportBar({
  totalRecords,
  selectedCount,
  visibleColumnCount,
  exportingFormat = null,
  canExportExcel = true,
  canExportPdf = true,
  onExportExcel,
  onExportPdf,
}: ReportExportBarProps) {
  const isDisabled = totalRecords === 0 || exportingFormat !== null;

  return (
    <div
      data-testid="report-export-bar"
      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800"
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {selectedCount > 0 ? (
          <span>
            Ready to export <strong className="text-slate-800 dark:text-slate-200">{selectedCount}</strong> selected{" "}
            {selectedCount === 1 ? "record" : "records"}
          </span>
        ) : (
          <span>
            Ready to export <strong className="text-slate-800 dark:text-slate-200">{totalRecords}</strong>{" "}
            {totalRecords === 1 ? "record" : "records"}
          </span>
        )}{" "}
        <span className="text-slate-400 dark:text-slate-500">·</span>{" "}
        <span>{visibleColumnCount} visible {visibleColumnCount === 1 ? "column" : "columns"}</span>
      </p>

      <div className="flex items-center justify-end gap-2.5">
        {canExportExcel && (
          <button
            type="button"
            disabled={isDisabled}
            onClick={onExportExcel}
            data-testid="export-excel-button"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
          >
            {exportingFormat === "xlsx" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            <span>{exportingFormat === "xlsx" ? "Exporting..." : "Export Excel"}</span>
          </button>
        )}

        {canExportPdf && (
          <button
            type="button"
            disabled={isDisabled}
            onClick={onExportPdf}
            data-testid="export-pdf-button"
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
          >
            {exportingFormat === "pdf" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            <span>{exportingFormat === "pdf" ? "Exporting..." : "Export PDF"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
