"use client";

import React, { useEffect, useRef, useState } from "react";
import { Filter, X } from "lucide-react";
import type { TableDensity } from "@/components/table/VMCHDataTable";
import { ColumnOption, ColumnVisibilityMenu } from "./ColumnVisibilityMenu";
import { ExportFormat, ExportScope, ReportExportMenu } from "./ReportExportMenu";

interface UnifiedReportToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (val: string) => void;
  onDateToChange: (val: string) => void;
  activeFilterCount: number;
  onApplyFilters?: () => void;
  onClearFilters: () => void;
  filterContent?: React.ReactNode;
  columns: ColumnOption[];
  visibleKeys: string[];
  onVisibleKeysChange: (next: string[]) => void;
  onRestoreDefaultColumns: () => void;
  density?: TableDensity;
  onDensityChange?: (d: TableDensity) => void;
  onExport: (fmt: ExportFormat, scope: ExportScope) => Promise<void> | void;
  exporting?: ExportFormat | null;
  filteredCount: number;
  selectedCount: number;
  currentPageCount: number;
  canExportExcel?: boolean;
  canExportPdf?: boolean;
}

export function UnifiedReportToolbar({
  search,
  onSearchChange,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  activeFilterCount,
  onApplyFilters,
  onClearFilters,
  filterContent,
  columns,
  visibleKeys,
  onVisibleKeysChange,
  onRestoreDefaultColumns,
  density = "compact",
  onDensityChange,
  onExport,
  exporting = null,
  filteredCount,
  selectedCount,
  currentPageCount,
  canExportExcel = true,
  canExportPdf = true,
}: UnifiedReportToolbarProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const onDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) setFiltersOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

  const dateInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  return (
    <div
      data-testid="report-toolbar"
      className="px-0.5 py-0.5 flex flex-wrap items-center justify-between gap-1.5 shrink-0"
    >
      {/* LEFT: Search, From Date, To Date, Filters */}
      <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto lg:flex-1">
        <div className="relative w-full sm:w-52">
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search records..."
            aria-label="Search records"
            data-testid="report-search-input"
            className="w-full h-[30px] rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 pr-7 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#153e75]/30"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 text-xs">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            From
          </label>
          <input
            type="date"
            aria-label="From Date"
            value={dateFrom}
            onChange={(e) => onDateFromChange(e.target.value)}
            className={`h-[30px] rounded-[6px] border px-2 text-xs bg-white dark:bg-slate-950 ${
              dateInvalid ? "border-red-500" : "border-slate-300 dark:border-slate-700"
            }`}
          />
        </div>

        <div className="flex items-center gap-1 text-xs">
          <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            To
          </label>
          <input
            type="date"
            aria-label="To Date"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
            className={`h-[30px] rounded-[6px] border px-2 text-xs bg-white dark:bg-slate-950 ${
              dateInvalid ? "border-red-500" : "border-slate-300 dark:border-slate-700"
            }`}
          />
        </div>

        {filterContent && (
          <div ref={filterRef} className="relative">
            <button
              type="button"
              data-testid="report-filters-button"
              onClick={() => setFiltersOpen((o) => !o)}
              className={`h-[30px] inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 text-xs font-semibold transition ${
                activeFilterCount > 0
                  ? "border-[#153e75] bg-[#153e75]/10 text-[#153e75] dark:text-blue-400"
                  : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>{activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}</span>
            </button>

            {filtersOpen && (
              <div
                data-testid="report-filters-popover"
                className="absolute left-0 mt-1.5 z-40 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-bold">Filter Options</span>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="text-slate-400 hover:text-slate-700"
                    aria-label="Close filters"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">{filterContent}</div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onClearFilters();
                    }}
                    className="text-slate-600 dark:text-slate-300 hover:underline font-semibold"
                  >
                    Clear Filters
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-semibold"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyFilters?.();
                        setFiltersOpen(false);
                      }}
                      className="rounded bg-[#153e75] px-3 py-1 font-semibold text-white"
                    >
                      Apply Filters
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT: Column Visibility, Export */}
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end shrink-0">
        <ColumnVisibilityMenu
          columns={columns}
          visibleKeys={visibleKeys}
          onChange={onVisibleKeysChange}
          onRestoreDefaults={onRestoreDefaultColumns}
          density={density}
          onDensityChange={onDensityChange}
        />
        <ReportExportMenu
          onExport={onExport}
          exporting={exporting}
          filteredCount={filteredCount}
          selectedCount={selectedCount}
          currentPageCount={currentPageCount}
          canExportExcel={canExportExcel}
          canExportPdf={canExportPdf}
        />
      </div>
    </div>
  );
}
