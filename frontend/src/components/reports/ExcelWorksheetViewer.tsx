"use client";

import React, { useState } from "react";
import {
  Copy,
  Edit,
  Maximize2,
  Minimize2,
  Printer,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";

export interface WorksheetRow {
  employee_pk: number;
  employee_code: string;
  cells: (string | number)[];
  missing_fields: string[];
}

export interface WorksheetSheet {
  report_key: string;
  sheet_name: string;
  headings: string[];
  headers: string[];
  rows: WorksheetRow[];
  total_employees: number;
  incomplete_count: number;
  incomplete_employees: {
    employee_id: number;
    employee_code: string;
    full_name: string;
    missing_count: number;
    missing_fields: string[];
  }[];
  as_of_date: string;
  month_name: string;
  year: number;
  unit_label: string;
}

interface ExcelWorksheetViewerProps {
  sheets: WorksheetSheet[];
  activeKey: string;
  onTabChange: (key: string) => void;
  selectedEmployeeCount: number;
  onEditEmployee?: (empId: number) => void;
  onPrint?: () => void;
}

function colLetter(idx: number): string {
  let n = idx + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function ExcelWorksheetViewer({
  sheets,
  activeKey,
  onTabChange,
  selectedEmployeeCount,
  onEditEmployee,
  onPrint,
}: ExcelWorksheetViewerProps) {
  const { toast } = useToast();
  const [zoom, setZoom] = useState(100);
  const [fitWidth, setFitWidth] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pageBreakPreview, setPageBreakPreview] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);
  const [selectedRowPk, setSelectedRowPk] = useState<number | null>(null);

  const activeSheet = sheets.find((s) => s.report_key === activeKey) || sheets[0];
  if (!activeSheet) return null;

  const ncols = activeSheet.headers.length;
  const pageTarget =
    activeSheet.report_key === "unit_wise" ? 13 : activeSheet.report_key === "nmc_faculty" ? 7 : 28;

  const copySelected = async () => {
    const text = selectedRowPk
      ? activeSheet.rows
          .find((r) => r.employee_pk === selectedRowPk)
          ?.cells.join("\t") || ""
      : activeSheet.rows.map((r) => r.cells.join("\t")).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied worksheet cells to clipboard", type: "success" });
    } catch {
      toast({ title: "Clipboard permission unavailable", type: "info" });
    }
  };

  let excelRow = 1;

  return (
    <div
      className={`rounded-xl border border-slate-300 dark:border-slate-700 bg-white text-slate-900 shadow-sm flex flex-col ${
        fullscreen ? "fixed inset-3 z-50" : ""
      }`}
    >
      {/* Excel Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2 text-xs print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(75, z - 15))}
            className="rounded border border-slate-300 bg-white p-1.5 hover:bg-slate-50"
            title="Zoom Out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <select
            value={zoom}
            onChange={(e) => {
              setFitWidth(false);
              setZoom(Number(e.target.value));
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            {[75, 90, 100, 125, 150].map((z) => (
              <option key={z} value={z}>
                {z}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(150, z + 15))}
            className="rounded border border-slate-300 bg-white p-1.5 hover:bg-slate-50"
            title="Zoom In"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFitWidth((f) => !f)}
            className={`rounded border px-2.5 py-1 font-medium ${
              fitWidth ? "border-[#153e75] bg-[#153e75] text-white" : "border-slate-300 bg-white"
            }`}
          >
            Fit to Width
          </button>
          <button
            type="button"
            onClick={() => setPageBreakPreview((p) => !p)}
            className={`rounded border px-2.5 py-1 font-medium ${
              pageBreakPreview ? "border-[#153e75] bg-[#153e75] text-white" : "border-slate-300 bg-white"
            }`}
          >
            Page Break Preview
          </button>
          <button
            type="button"
            onClick={copySelected}
            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-50"
          >
            <Copy className="h-3 w-3" /> Copy
          </button>
          {selectedRowPk && onEditEmployee && (
            <button
              type="button"
              onClick={() => onEditEmployee(selectedRowPk)}
              className="inline-flex items-center gap-1 rounded border border-[#153e75] bg-blue-50 px-2.5 py-1 font-semibold text-[#153e75]"
            >
              <Edit className="h-3 w-3" /> Edit Employee Details
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Preview
            </button>
          )}
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            className="rounded border border-slate-300 bg-white p-1.5 hover:bg-slate-50"
            title="Toggle Fullscreen"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Scrollable Worksheet Grid */}
      <div className="overflow-auto flex-1 max-h-[640px] bg-white p-2">
        <div
          style={{
            transform: fitWidth ? "none" : `scale(${zoom / 100})`,
            transformOrigin: "top left",
            width: fitWidth ? "100%" : `${100 / (zoom / 100)}%`,
          }}
        >
          <table
            className="w-full border-collapse text-[11px]"
            style={{ fontFamily: '"Times New Roman", Times, serif' }}
          >
            {/* Excel Column Letters Header (hidden when printing) */}
            <thead className="sticky top-0 z-10 print:hidden">
              <tr className="bg-slate-100 text-slate-600 font-sans text-[10px]">
                <th className="w-9 border border-slate-300 bg-slate-200 py-1 text-center font-semibold">
                  #
                </th>
                {activeSheet.headers.map((_, cIdx) => (
                  <th
                    key={cIdx}
                    className={`border border-slate-300 py-1 text-center font-semibold ${
                      selectedCell?.col === cIdx ? "bg-blue-100 text-[#153e75]" : ""
                    }`}
                  >
                    {colLetter(cIdx)}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {/* Merged Institutional Headings */}
              {activeSheet.headings.map((hText, hIdx) => {
                const rNum = excelRow++;
                const align =
                  activeSheet.report_key === "nmc_faculty"
                    ? "text-center font-bold"
                    : activeSheet.report_key === "annexure_a"
                      ? "text-right font-bold"
                      : "text-left";
                const sizeCls =
                  activeSheet.report_key === "nmc_faculty" && hIdx === 1
                    ? "text-base"
                    : "text-sm";
                return (
                  <tr key={`h-${hIdx}`}>
                    <td className="border border-slate-300 bg-slate-100 text-center font-sans text-[10px] text-slate-500 print:hidden">
                      {rNum}
                    </td>
                    <td
                      colSpan={ncols}
                      className={`border border-black px-3 py-2 ${align} ${sizeCls}`}
                    >
                      {hText}
                    </td>
                  </tr>
                );
              })}

              {/* Report Table Column Headings */}
              {(() => {
                const rNum = excelRow++;
                return (
                  <tr className="bg-white sticky top-6 z-10">
                    <td className="border border-slate-300 bg-slate-100 text-center font-sans text-[10px] text-slate-500 print:hidden">
                      {rNum}
                    </td>
                    {activeSheet.headers.map((h, cIdx) => (
                      <th
                        key={cIdx}
                        className="border border-black px-2 py-2 text-center font-bold align-middle whitespace-pre-line bg-white"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                );
              })()}

              {/* Employee Data Rows */}
              {activeSheet.rows.length === 0 ? (
                <tr>
                  <td className="border border-slate-300 bg-slate-100 text-center font-sans text-[10px] text-slate-500 print:hidden">
                    {excelRow}
                  </td>
                  <td colSpan={ncols} className="border border-black py-8 text-center text-slate-500 font-sans">
                    No matching employees selected for this report.
                  </td>
                </tr>
              ) : (
                activeSheet.rows.map((r, rIdx) => {
                  const rNum = excelRow++;
                  const isRowSel = selectedRowPk === r.employee_pk;
                  const showPageBreak =
                    pageBreakPreview && rIdx > 0 && rIdx % pageTarget === 0;
                  return (
                    <tr
                      key={r.employee_pk}
                      onClick={() => setSelectedRowPk(r.employee_pk)}
                      className={`cursor-pointer transition-colors ${
                        isRowSel ? "bg-blue-50/80" : "hover:bg-slate-50"
                      } ${showPageBreak ? "border-t-2 border-t-dashed border-t-rose-500" : ""}`}
                    >
                      <td
                        className={`border border-slate-300 text-center font-sans text-[10px] print:hidden ${
                          isRowSel ? "bg-blue-200 font-bold text-[#153e75]" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {rNum}
                      </td>
                      {r.cells.map((val, cIdx) => {
                        const isCellSel = selectedCell?.row === rIdx && selectedCell?.col === cIdx;
                        return (
                          <td
                            key={cIdx}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRowPk(r.employee_pk);
                              setSelectedCell({ row: rIdx, col: cIdx });
                            }}
                            className={`border border-black px-2 py-1.5 align-middle ${
                              cIdx === 0 ? "text-center" : "text-left"
                            } ${isCellSel ? "ring-2 ring-inset ring-[#153e75]" : ""}`}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Worksheet Tabs & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-100 px-3 py-1.5 text-[11px] print:hidden">
        <div className="flex items-center gap-1">
          {[
            { key: "unit_wise", label: "Unit-wise" },
            { key: "nmc_faculty", label: "NMC Faculty" },
            { key: "annexure_a", label: "Annexure A" },
          ].map((t) => {
            const active = activeSheet.report_key === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => onTabChange(t.key)}
                className={`rounded-t border px-3 py-1 font-semibold transition-colors ${
                  active
                    ? "border-slate-300 bg-white text-[#153e75] shadow-2xs"
                    : "border-transparent bg-slate-200/70 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-4 font-sans text-slate-600">
          <span>Selected: <strong>{selectedEmployeeCount}</strong> employees</span>
          <span>Rows: <strong>{activeSheet.rows.length}</strong></span>
          <span>Columns: <strong>{ncols}</strong></span>
          <span>Zoom: <strong>{fitWidth ? "Fit" : `${zoom}%`}</strong></span>
        </div>
      </div>
    </div>
  );
}
