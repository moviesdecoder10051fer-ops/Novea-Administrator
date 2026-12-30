"use client";

import React from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

const PAGE_SIZES = [10, 20, 30, 50, 100, 200, 500];

interface ReportPaginationFooterProps {
  page: number;
  pageSize: number;
  totalPages: number;
  filteredCount: number;
  totalRecords: number;
  currentCount: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

export function ReportPaginationFooter({
  page,
  pageSize,
  totalPages,
  filteredCount,
  totalRecords,
  currentCount,
  onPageChange,
  onPageSizeChange,
}: ReportPaginationFooterProps) {
  const startEntry = filteredCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endEntry = filteredCount === 0 ? 0 : startEntry + currentCount - 1;

  const pageNumbers = (() => {
    const pages: (number | "...")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push("...");
      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (page < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  })();

  return (
    <div
      data-testid="report-pagination-footer"
      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-0.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0"
    >
      {/* LEFT: Showing X entries out of Y */}
      <div className="flex flex-wrap items-center gap-2">
        <span>
          Showing <strong>{currentCount}</strong> {currentCount === 1 ? "entry" : "entries"} out of{" "}
          <strong>{filteredCount}</strong>
        </span>
        {page > 1 && filteredCount > 0 && (
          <span className="text-[11px] text-slate-500">
            (Range: {startEntry}–{endEntry})
          </span>
        )}
        {filteredCount < totalRecords && (
          <span className="text-[11px] text-slate-500">
            · Filtered from {totalRecords} total records
          </span>
        )}
      </div>

      {/* RIGHT: List size + Pagination controls */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-1.5">
          <span>List</span>
          <select
            aria-label="List page size"
            data-testid="report-page-size-select"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-[26px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs font-semibold"
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
            aria-label="First page"
            className="h-[26px] px-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">First</span>
          </button>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="h-[26px] px-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          {pageNumbers.map((p, idx) =>
            p === "..." ? (
              <span key={`el-${idx}`} className="px-1 text-slate-400">
                ...
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`h-[26px] min-w-[26px] px-1.5 rounded border text-xs font-semibold ${
                  p === page
                    ? "border-[#153e75] bg-[#153e75] text-white"
                    : "border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="h-[26px] px-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label="Last page"
            className="h-[26px] px-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
          >
            <span className="hidden sm:inline">Last</span>
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
