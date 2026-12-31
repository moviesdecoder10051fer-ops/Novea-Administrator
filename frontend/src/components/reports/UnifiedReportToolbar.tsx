"use client";

import React, { useEffect, useRef, useState } from "react";
import { Filter, Printer, RefreshCw, RotateCcw, Search, X } from "lucide-react";
import type { TableDensity } from "@/components/table/VMCHDataTable";
import { ColumnOption, ColumnVisibilityMenu } from "./ColumnVisibilityMenu";
import { ExportFormat, ExportScope, ReportExportMenu } from "./ReportExportMenu";

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface UnifiedReportToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  dateFrom: string;
  dateTo: string;
  onDateFromChange?: (val: string) => void;
  onDateToChange?: (val: string) => void;
  showDateRange?: boolean;
  activeFilterCount: number;
  activeChips?: ActiveFilterChip[];
  onApplyFilters?: () => void;
  onClearFilters: () => void;
  onReset?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  onPrint?: () => void;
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
  showDateRange = false,
  activeFilterCount,
  activeChips = [],
  onApplyFilters,
  onClearFilters,
  onReset,
  onRefresh,
  refreshing = false,
  onPrint,
  filterContent,
  columns,
  visibleKeys,
  onVisibleKeysChange,
  onRestoreDefaultColumns,
  density = "spacious",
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
  const effectiveFilterCount = activeFilterCount + (showDateRange && (dateFrom || dateTo) ? 1 : 0);

  return (
    <div className="space-y-2 shrink-0">
      <div
        data-testid="report-toolbar"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
      >
        {/* LEFT: Search, Filters, Reset, Refresh */}
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search records..."
              aria-label="Search records"
              data-testid="report-search-input"
              className="w-full h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-7 text-xs text-slate-900 dark:text-slate-100 focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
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

          {(filterContent || showDateRange) && (
            <div ref={filterRef} className="relative">
              <button
                type="button"
                data-testid="report-filters-button"
                onClick={() => setFiltersOpen((o) => !o)}
                className={`h-[34px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  filtersOpen || effectiveFilterCount > 0
                    ? "border-[#1e3a5f] bg-[#1e3a5f] text-white dark:border-blue-600 dark:bg-blue-600"
                    : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                <span>{effectiveFilterCount > 0 ? `Filters (${effectiveFilterCount})` : "Filters"}</span>
              </button>

              {filtersOpen && (
                <div
                  data-testid="report-filters-popover"
                  className="absolute left-0 mt-2 z-40 w-[calc(100vw-2rem)] sm:w-[540px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <span className="text-xs font-bold">Filter Options</span>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      aria-label="Close filters"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {showDateRange && onDateFromChange && (
                      <div>
                        <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                          From Date
                        </label>
                        <input
                          type="date"
                          aria-label="From Date"
                          value={dateFrom}
                          onChange={(e) => onDateFromChange(e.target.value)}
                          className={`w-full h-[34px] rounded-lg border px-2.5 text-xs bg-white dark:bg-slate-950 ${
                            dateInvalid ? "border-red-500" : "border-slate-300 dark:border-slate-700"
                          }`}
                        />
                      </div>
                    )}
                    {showDateRange && onDateToChange && (
                      <div>
                        <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                          To Date
                        </label>
                        <input
                          type="date"
                          aria-label="To Date"
                          value={dateTo}
                          onChange={(e) => onDateToChange(e.target.value)}
                          className={`w-full h-[34px] rounded-lg border px-2.5 text-xs bg-white dark:bg-slate-950 ${
                            dateInvalid ? "border-red-500" : "border-slate-300 dark:border-slate-700"
                          }`}
                        />
                      </div>
                    )}
                    {filterContent}
                  </div>
                  {dateInvalid && (
                    <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      From Date cannot be after To Date.
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => onClearFilters()}
                      className="text-slate-600 dark:text-slate-300 hover:underline font-semibold"
                    >
                      Clear Filters
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFiltersOpen(false)}
                        className="h-[30px] rounded-lg border border-slate-300 dark:border-slate-700 px-3 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={dateInvalid}
                        onClick={() => {
                          onApplyFilters?.();
                          setFiltersOpen(false);
                        }}
                        className="h-[30px] rounded-lg bg-[#153e75] px-3 font-semibold text-white hover:bg-[#0f2d56] disabled:opacity-50"
                      >
                        Apply Filters
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {onReset && (
            <button
              type="button"
              data-testid="report-reset-button"
              onClick={onReset}
              className="h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Reset all filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}

          {onRefresh && (
            <button
              type="button"
              data-testid="report-refresh-button"
              onClick={onRefresh}
              className="h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Refresh table"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>

        {/* RIGHT: Columns, Export, Print */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
          <button
            type="button"
            data-testid="report-print-button"
            onClick={() => (onPrint ? onPrint() : window.print())}
            className="h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label}`}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
