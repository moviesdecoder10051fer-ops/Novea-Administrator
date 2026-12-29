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
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ColumnVisibilityMenu } from "./ColumnVisibilityMenu";
import { ReportExportBar } from "./ReportExportBar";

export interface SimpleReportColumn<T> {
  key: string;
  label: string;
  defaultVisible?: boolean;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  accessor: (row: T, index: number) => string | number | null | undefined;
  render?: (row: T, index: number) => React.ReactNode;
}

interface TablePreferenceResponse {
  table_key: string;
  visible_columns: string[];
  column_widths: Record<string, number>;
  page_size: number;
}

interface SimpleReportTableProps<T> {
  tableKey: string;
  title: string;
  subtitle?: string;
  columns: SimpleReportColumn<T>[];
  rows: T[];
  getRowId: (row: T) => number | string;
  loading?: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  selectedIds: (number | string)[];
  onSelectedIdsChange: (ids: (number | string)[]) => void;
  onExportExcel: (visibleColumnKeys: string[]) => Promise<void> | void;
  onExportPdf: (visibleColumnKeys: string[]) => Promise<void> | void;
  exportingFormat?: "xlsx" | "pdf" | null;
  canExportExcel?: boolean;
  canExportPdf?: boolean;
  emptyMessage?: string;
}

export function SimpleReportTable<T>({
  tableKey,
  title,
  subtitle,
  columns,
  rows,
  getRowId,
  loading = false,
  search,
  onSearchChange,
  searchPlaceholder = "Search records...",
  filters,
  hasActiveFilters = false,
  onClearFilters,
  selectedIds,
  onSelectedIdsChange,
  onExportExcel,
  onExportPdf,
  exportingFormat = null,
  canExportExcel = true,
  canExportPdf = true,
  emptyMessage = "No matching records found.",
}: SimpleReportTableProps<T>) {
  const defaultVisibleKeys = useMemo(
    () => columns.filter((c) => c.defaultVisible !== false).map((c) => c.key),
    [columns]
  );
  const allColumnKeys = useMemo(() => columns.map((c) => c.key), [columns]);
  const [visibleKeys, setVisibleKeys] = useState<string[]>(
    defaultVisibleKeys.length > 0 ? defaultVisibleKeys : allColumnKeys
  );
  const [pageSize, setPageSize] = useState<number>(20);
  const [sorting, setSorting] = useState<SortingState>([]);
  const prefsLoadedKeyRef = useRef<string | null>(null);
  const userModifiedRef = useRef(false);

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
        if (pref.page_size && [10, 20, 50, 100].includes(pref.page_size)) {
          setPageSize(pref.page_size);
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
    persistPreferences(nextKeys, pageSize);
  };

  const handleRestoreDefaults = () => {
    userModifiedRef.current = true;
    const defaults = defaultVisibleKeys.length > 0 ? defaultVisibleKeys : allColumnKeys;
    setVisibleKeys(defaults);
    persistPreferences(defaults, pageSize);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    table.setPageSize(nextSize);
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
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageIndex: 0, pageSize },
    },
  });

  useEffect(() => {
    table.setPageIndex(0);
  }, [rows.length, search, table]);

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

  const selectAllFiltered = () => {
    onSelectedIdsChange(rows.map((r) => getRowId(r)));
  };

  const pageIndex = table.getState().pagination.pageIndex;
  const currentPageSize = table.getState().pagination.pageSize;
  const totalCount = rows.length;
  const startItem = totalCount === 0 ? 0 : pageIndex * currentPageSize + 1;
  const endItem = Math.min(totalCount, (pageIndex + 1) * currentPageSize);

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-[#153e75] dark:bg-slate-900 border border-[#153e75] dark:border-slate-800 px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-base font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-xs text-blue-100/90 dark:text-slate-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
            {totalCount} {totalCount === 1 ? "Record" : "Records"}
          </span>
          {selectedIds.length > 0 && (
            <span className="rounded-full bg-amber-400/20 text-amber-100 px-3 py-1 font-semibold">
              {selectedIds.length} Selected
            </span>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                data-testid="report-search-input"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {filters}

            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                title="Clear active filters"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-end">
            <ColumnVisibilityMenu
              columns={columns.map((c) => ({
                key: c.key,
                label: c.label,
                defaultVisible: c.defaultVisible,
              }))}
              visibleKeys={visibleKeys}
              onChange={handleVisibleChange}
              onRestoreDefaults={handleRestoreDefaults}
            />
          </div>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 px-3 py-1.5 text-xs text-blue-900 dark:text-blue-200">
            <span>
              <strong>{selectedIds.length}</strong> {selectedIds.length === 1 ? "record" : "records"} selected
              {selectedIds.length < rows.length && (
                <>
                  {" "}
                  ·{" "}
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="font-semibold underline hover:text-blue-700 dark:hover:text-blue-100"
                  >
                    Select all {rows.length} matching records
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
                    <td className="px-3 py-3"><div className="h-3.5 w-3.5 rounded bg-slate-200 dark:bg-slate-700 mx-auto" /></td>
                    {tableColumns.map((col, cIdx) => (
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

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of <strong>{totalCount}</strong>
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Rows:</span>
              <select
                value={currentPageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
              >
                {[10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="px-2">
              Page <strong>{table.getPageCount() === 0 ? 0 : pageIndex + 1}</strong> of{" "}
              <strong>{table.getPageCount()}</strong>
            </span>
            <button
              type="button"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <ReportExportBar
          totalRecords={rows.length}
          selectedCount={selectedIds.length}
          visibleColumnCount={visibleKeys.length}
          exportingFormat={exportingFormat}
          canExportExcel={canExportExcel}
          canExportPdf={canExportPdf}
          onExportExcel={() => onExportExcel(visibleKeys)}
          onExportPdf={() => onExportPdf(visibleKeys)}
        />
      </div>
    </div>
  );
}
