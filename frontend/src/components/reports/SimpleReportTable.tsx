"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ColumnDef,
  SortingState,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ExportFormat, ExportScope } from "./ReportExportMenu";
import { ReportPaginationFooter } from "./ReportPaginationFooter";
import { UnifiedReportToolbar } from "./UnifiedReportToolbar";

export interface SimpleReportColumn<T> {
  key: string;
  label: string;
  defaultVisible?: boolean;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  accessor: (row: T, index: number) => string | number | null | undefined;
  render?: (row: T, index: number) => React.ReactNode;
}

export interface ServerPaginationConfig {
  page: number;
  pageSize: number;
  totalPages: number;
  filteredCount: number;
  totalRecords: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

interface TablePreferenceResponse {
  table_key: string;
  visible_columns: string[];
  column_widths: Record<string, number>;
  page_size: number;
}

const VALID_PAGE_SIZES = [10, 20, 30, 50, 100, 200, 500];

interface SimpleReportTableProps<T> {
  tableKey: string;
  title?: string;
  subtitle?: string;
  columns: SimpleReportColumn<T>[];
  rows: T[];
  getRowId: (row: T) => number | string;
  loading?: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  dateFrom?: string;
  onDateFromChange?: (val: string) => void;
  dateTo?: string;
  onDateToChange?: (val: string) => void;
  filters?: React.ReactNode;
  activeFilterCount?: number;
  hasActiveFilters?: boolean;
  onApplyFilters?: () => void;
  onClearFilters?: () => void;
  selectedIds: (number | string)[];
  onSelectedIdsChange: (ids: (number | string)[]) => void;
  onExport?: (
    format: ExportFormat,
    scope: ExportScope,
    visibleColumnKeys: string[]
  ) => Promise<void> | void;
  onExportExcel?: (visibleColumnKeys: string[]) => Promise<void> | void;
  onExportPdf?: (visibleColumnKeys: string[]) => Promise<void> | void;
  exportingFormat?: ExportFormat | null;
  canExportExcel?: boolean;
  canExportPdf?: boolean;
  emptyMessage?: string;
  serverPagination?: ServerPaginationConfig;
}

export function SimpleReportTable<T>({
  tableKey,
  columns,
  rows,
  getRowId,
  loading = false,
  search,
  onSearchChange,
  searchPlaceholder = "Search records...",
  dateFrom = "",
  onDateFromChange,
  dateTo = "",
  onDateToChange,
  filters,
  activeFilterCount = 0,
  onApplyFilters,
  onClearFilters,
  selectedIds,
  onSelectedIdsChange,
  onExport,
  onExportExcel,
  onExportPdf,
  exportingFormat = null,
  canExportExcel = true,
  canExportPdf = true,
  emptyMessage = "No matching records found.",
  serverPagination,
}: SimpleReportTableProps<T>) {
  const defaultVisibleKeys = useMemo(
    () => columns.filter((c) => c.defaultVisible !== false).map((c) => c.key),
    [columns]
  );
  const allColumnKeys = useMemo(() => columns.map((c) => c.key), [columns]);
  const [visibleKeys, setVisibleKeys] = useState<string[]>(
    defaultVisibleKeys.length > 0 ? defaultVisibleKeys : allColumnKeys
  );
  const [localPageSize, setLocalPageSize] = useState<number>(serverPagination?.pageSize || 30);
  const [sorting, setSorting] = useState<SortingState>([]);
  const prefsLoadedKeyRef = useRef<string | null>(null);
  const userModifiedRef = useRef(false);
  const pageSizeCallbackRef = useRef(serverPagination?.onPageSizeChange);
  pageSizeCallbackRef.current = serverPagination?.onPageSizeChange;

  useEffect(() => {
    if (allColumnKeys.length === 0) return;
    if (prefsLoadedKeyRef.current === tableKey) return;
    let active = true;
    userModifiedRef.current = false;
    apiFetch<TablePreferenceResponse>(`/preferences/${tableKey}/`)
      .then((pref) => {
        if (!active || userModifiedRef.current) return;
        const validSet = new Set(allColumnKeys);
        const saved = (pref.visible_columns || []).filter((k) => validSet.has(k));
        if (saved.length > 0) {
          setVisibleKeys(saved);
        } else {
          setVisibleKeys(defaultVisibleKeys.length > 0 ? defaultVisibleKeys : allColumnKeys);
        }
        if (pref.page_size && VALID_PAGE_SIZES.includes(pref.page_size)) {
          setLocalPageSize(pref.page_size);
          pageSizeCallbackRef.current?.(pref.page_size);
        }
        prefsLoadedKeyRef.current = tableKey;
      })
      .catch(() => {
        prefsLoadedKeyRef.current = tableKey;
      });
    return () => {
      active = false;
    };
  }, [tableKey, allColumnKeys, defaultVisibleKeys]);

  const effectivePageSize = serverPagination ? serverPagination.pageSize : localPageSize;

  const persistPreferences = (nextVisible: string[], nextPageSize: number) => {
    apiFetch(`/preferences/${tableKey}/`, {
      method: "PUT",
      body: JSON.stringify({
        visible_columns: nextVisible,
        page_size: nextPageSize,
      }),
    }).catch(() => {});
  };

  const handleVisibleChange = (nextKeys: string[]) => {
    userModifiedRef.current = true;
    setVisibleKeys(nextKeys);
    persistPreferences(nextKeys, effectivePageSize);
  };

  const handleRestoreDefaults = () => {
    userModifiedRef.current = true;
    const defaults = defaultVisibleKeys.length > 0 ? defaultVisibleKeys : allColumnKeys;
    setVisibleKeys(defaults);
    persistPreferences(defaults, effectivePageSize);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setLocalPageSize(nextSize);
    if (serverPagination) {
      serverPagination.onPageSizeChange(nextSize);
    } else {
      table.setPageSize(nextSize);
    }
    if (prefsLoadedKeyRef.current === tableKey) {
      persistPreferences(visibleKeys, nextSize);
    }
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleSet = useMemo(() => new Set(visibleKeys), [visibleKeys]);

  const tableColumns = useMemo<ColumnDef<T>[]>(() => {
    const activeCols = columns.filter((c) => visibleSet.has(c.key));
    return activeCols.map((col) => ({
      id: col.key,
      header: col.label,
      enableSorting: col.sortable !== false,
      accessorFn: (row, idx) => col.accessor(row, idx) ?? "",
      cell: (ctx) =>
        col.render ? col.render(ctx.row.original, ctx.row.index) : String(ctx.getValue() ?? ""),
      meta: { align: col.align || "left" },
    }));
  }, [columns, visibleSet]);

  const table = useReactTable({
    data: rows,
    columns: tableColumns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    ...(serverPagination
      ? { manualPagination: true }
      : {
          getPaginationRowModel: getPaginationRowModel(),
          initialState: {
            pagination: { pageIndex: 0, pageSize: localPageSize },
          },
        }),
  });

  useEffect(() => {
    if (!serverPagination) {
      table.setPageIndex(0);
    }
  }, [rows.length, search, table, serverPagination]);

  const pageRows = table.getRowModel().rows;
  const pageRowIds = pageRows.map((r) => getRowId(r.original));
  const allPageSelected = pageRowIds.length > 0 && pageRowIds.every((id) => selectedSet.has(id));

  const toggleAllOnPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(pageRowIds);
      onSelectedIdsChange(selectedIds.filter((id) => !pageSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      pageRowIds.forEach((id) => next.add(id));
      onSelectedIdsChange(Array.from(next));
    }
  };

  const toggleRow = (id: number | string) => {
    if (selectedSet.has(id)) {
      onSelectedIdsChange(selectedIds.filter((item) => item !== id));
    } else {
      onSelectedIdsChange([...selectedIds, id]);
    }
  };

  const selectAllOnPage = () => {
    const next = new Set(selectedIds);
    pageRowIds.forEach((id) => next.add(id));
    onSelectedIdsChange(Array.from(next));
  };

  const handleExportAction = async (fmt: ExportFormat, scope: ExportScope) => {
    if (onExport) {
      await onExport(fmt, scope, visibleKeys);
      return;
    }
    if (fmt === "xlsx" && onExportExcel) {
      await onExportExcel(visibleKeys);
    } else if (fmt === "pdf" && onExportPdf) {
      await onExportPdf(visibleKeys);
    }
  };

  const currentPage = serverPagination ? serverPagination.page : table.getState().pagination.pageIndex + 1;
  const currentPageSize = serverPagination ? serverPagination.pageSize : table.getState().pagination.pageSize;
  const totalPages = serverPagination ? serverPagination.totalPages : Math.max(table.getPageCount(), 1);
  const filteredCount = serverPagination ? serverPagination.filteredCount : rows.length;
  const totalRecords = serverPagination ? serverPagination.totalRecords : rows.length;
  const currentCount = pageRows.length;

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
        <UnifiedReportToolbar
          search={search}
          onSearchChange={onSearchChange}
          dateFrom={dateFrom}
          onDateFromChange={onDateFromChange || (() => {})}
          dateTo={dateTo}
          onDateToChange={onDateToChange || (() => {})}
          activeFilterCount={activeFilterCount}
          onApplyFilters={onApplyFilters}
          onClearFilters={onClearFilters || (() => {})}
          filterContent={filters}
          columns={columns.map((c) => ({
            key: c.key,
            label: c.label,
            defaultVisible: c.defaultVisible,
          }))}
          visibleKeys={visibleKeys}
          onVisibleKeysChange={handleVisibleChange}
          onRestoreDefaultColumns={handleRestoreDefaults}
          onExport={handleExportAction}
          exporting={exportingFormat}
          filteredCount={filteredCount}
          selectedCount={selectedIds.length}
          currentPageCount={currentCount}
          canExportExcel={canExportExcel}
          canExportPdf={canExportPdf}
        />

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 px-3 py-1.5 text-xs text-blue-900 dark:text-blue-200">
            <span>
              <strong>{selectedIds.length}</strong> {selectedIds.length === 1 ? "record" : "records"} selected
              {!allPageSelected && pageRowIds.length > 0 && (
                <>
                  {" "}
                  ·{" "}
                  <button
                    type="button"
                    onClick={selectAllOnPage}
                    className="font-semibold underline hover:text-blue-700 dark:hover:text-blue-100"
                  >
                    Select all {pageRowIds.length} on this page
                  </button>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => onSelectedIdsChange([])}
              className="font-semibold text-blue-700 dark:text-blue-300 hover:underline"
            >
              Clear selection
            </button>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800/90 sticky top-0 z-10">
              <tr>
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleAllOnPage}
                    aria-label="Select all rows on current page"
                    className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[#153e75] focus:ring-blue-500"
                  />
                </th>
                {table.getHeaderGroups().map((hg) =>
                  hg.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const align = (header.column.columnDef.meta as { align?: string } | undefined)?.align || "left";
                    const alignCls =
                      align === "center" ? "text-center justify-center" : align === "right" ? "text-right justify-end" : "text-left justify-start";
                    return (
                      <th
                        key={header.id}
                        className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap select-none"
                      >
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={`inline-flex items-center gap-1 w-full ${alignCls} hover:text-[#153e75] dark:hover:text-blue-300`}
                          >
                            <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                            {sorted === "asc" ? (
                              <ArrowUp className="h-3 w-3 shrink-0" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3 w-3 shrink-0" />
                            ) : (
                              <ArrowUpDown className="h-3 w-3 shrink-0 opacity-40" />
                            )}
                          </button>
                        ) : (
                          <div className={`flex items-center ${alignCls}`}>
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </div>
                        )}
                      </th>
                    );
                  })
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`skel-${i}`} className="animate-pulse">
                    <td className="px-3 py-3">
                      <div className="h-3.5 w-3.5 rounded bg-slate-200 dark:bg-slate-700 mx-auto" />
                    </td>
                    {tableColumns.map((_, cIdx) => (
                      <td key={`skel-${i}-${cIdx}`} className="px-3 py-3">
                        <div className="h-3.5 rounded bg-slate-200 dark:bg-slate-700 w-24" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : pageRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={tableColumns.length + 1}
                    className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const id = getRowId(row.original);
                  const isSelected = selectedSet.has(id);
                  return (
                    <tr
                      key={String(id)}
                      className={`transition-colors duration-150 ${
                        isSelected
                          ? "bg-blue-50/90 dark:bg-blue-950/40"
                          : "odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/35 hover:bg-blue-50/50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleRow(id)}
                          aria-label={`Select row ${String(id)}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[#153e75] focus:ring-blue-500"
                        />
                      </td>
                      {row.getVisibleCells().map((cell) => {
                        const align = (cell.column.columnDef.meta as { align?: string } | undefined)?.align || "left";
                        const alignCls =
                          align === "center" ? "text-center" : align === "right" ? "text-right" : "text-left";
                        return (
                          <td
                            key={cell.id}
                            className={`px-3 py-2 text-slate-700 dark:text-slate-200 ${alignCls}`}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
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

        <ReportPaginationFooter
          page={currentPage}
          pageSize={currentPageSize}
          totalPages={totalPages}
          filteredCount={filteredCount}
          totalRecords={totalRecords}
          currentCount={currentCount}
          onPageChange={(nextPage) => {
            if (serverPagination) {
              serverPagination.onPageChange(nextPage);
            } else {
              table.setPageIndex(nextPage - 1);
            }
          }}
          onPageSizeChange={handlePageSizeChange}
        />
      </div>
    </div>
  );
}
