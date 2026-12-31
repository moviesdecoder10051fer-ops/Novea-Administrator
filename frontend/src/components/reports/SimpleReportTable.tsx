"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ColumnDef,
  ColumnSizingState,
  SortingState,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { apiFetch } from "@/lib/api";
import { TableDensity, VMCHDataTable } from "@/components/table/VMCHDataTable";
import { formatEmptyCell, getColumnWidthConfig } from "@/components/table/tableColumnUtils";
import { ExportFormat, ExportScope } from "./ReportExportMenu";
import { ReportPaginationFooter } from "./ReportPaginationFooter";
import { ActiveFilterChip, UnifiedReportToolbar } from "./UnifiedReportToolbar";

export interface SimpleReportColumn<T> {
  key: string;
  label: string;
  fullLabel?: string;
  defaultVisible?: boolean;
  align?: "left" | "center" | "right";
  sortable?: boolean;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  tabularNums?: boolean;
  stickyLeft?: boolean;
  allowBlank?: boolean;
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
  density?: string;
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
  showDateRange?: boolean;
  filters?: React.ReactNode;
  activeFilterCount?: number;
  activeChips?: ActiveFilterChip[];
  hasActiveFilters?: boolean;
  onApplyFilters?: () => void;
  onClearFilters?: () => void;
  onReset?: () => void;
  onRefresh?: () => void;
  onPrint?: () => void;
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
  dateFrom = "",
  onDateFromChange,
  dateTo = "",
  onDateToChange,
  showDateRange = false,
  filters,
  activeFilterCount = 0,
  activeChips = [],
  onApplyFilters,
  onClearFilters,
  onReset,
  onRefresh,
  onPrint,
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
  const [density, setDensity] = useState<TableDensity>("spacious");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});
  const prefsLoadedKeyRef = useRef<string | null>(null);
  const userModifiedRef = useRef(false);
  const widthSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
        if (pref.column_widths && typeof pref.column_widths === "object") {
          setColumnSizing(pref.column_widths);
        }
        if (pref.page_size && VALID_PAGE_SIZES.includes(pref.page_size)) {
          setLocalPageSize(pref.page_size);
          pageSizeCallbackRef.current?.(pref.page_size);
        }
        if (pref.density && (pref.density === "compact" || pref.density === "comfortable" || pref.density === "spacious")) {
          setDensity(pref.density);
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

  const persistColumnWidths = (nextWidths: ColumnSizingState) => {
    if (widthSaveTimerRef.current) clearTimeout(widthSaveTimerRef.current);
    widthSaveTimerRef.current = setTimeout(() => {
      apiFetch(`/preferences/${tableKey}/`, {
        method: "PUT",
        body: JSON.stringify({ column_widths: nextWidths }),
      }).catch(() => {});
    }, 350);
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

  const handleDensityChange = (nextDensity: TableDensity) => {
    setDensity(nextDensity);
    apiFetch(`/preferences/${tableKey}/`, {
      method: "PUT",
      body: JSON.stringify({ density: nextDensity }),
    }).catch(() => {});
  };

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleSet = useMemo(() => new Set(visibleKeys), [visibleKeys]);

  const tableColumns = useMemo<ColumnDef<T>[]>(() => {
    const activeCols = columns.filter((c) => visibleSet.has(c.key));
    return activeCols.map((col) => {
      const cfg = getColumnWidthConfig(col.key);
      return {
        id: col.key,
        header: col.label,
        size: col.width ?? cfg.width,
        minSize: col.minWidth ?? cfg.minWidth,
        maxSize: col.maxWidth ?? cfg.maxWidth,
        enableSorting: col.sortable !== undefined ? col.sortable : cfg.sortable !== false,
        enableResizing: true,
        accessorFn: (row, idx) => col.accessor(row, idx) ?? "",
        cell: (ctx) => {
          if (col.render) return col.render(ctx.row.original, ctx.row.index);
          return formatEmptyCell(ctx.getValue() as string | number | null | undefined, {
            allowBlank: col.allowBlank || col.key === "signature",
          });
        },
        meta: {
          align: col.align || cfg.align,
          tabularNums: col.tabularNums ?? cfg.tabularNums,
          fullHeaderTooltip: col.fullLabel || col.label,
          stickyLeft: col.stickyLeft ?? cfg.sticky,
          allowBlank: col.allowBlank,
        },
      };
    });
  }, [columns, visibleSet]);

  const table = useReactTable({
    data: rows,
    columns: tableColumns,
    state: { sorting, columnSizing },
    onSortingChange: setSorting,
    onColumnSizingChange: (updater) => {
      const next = typeof updater === "function" ? updater(columnSizing) : updater;
      setColumnSizing(next);
      persistColumnWidths(next);
    },
    columnResizeMode: "onChange",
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

  const handleAutoFitColumn = (columnId: string) => {
    const colDef = columns.find((c) => c.key === columnId);
    if (!colDef) return;
    const cfg = getColumnWidthConfig(columnId);
    let maxLen = (colDef.label || "").length;
    rows.slice(0, 100).forEach((r, idx) => {
      const v = String(colDef.accessor(r, idx) ?? "");
      if (v.length > maxLen) maxLen = v.length;
    });
    const fitted = Math.min(cfg.maxWidth, Math.max(cfg.minWidth, Math.round(maxLen * 8.2 + 28)));
    const next = { ...columnSizing, [columnId]: fitted };
    setColumnSizing(next);
    persistColumnWidths(next);
  };

  const handleResetWidths = () => {
    setColumnSizing({});
    persistColumnWidths({});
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
    <div className="space-y-4">
      <UnifiedReportToolbar
        search={search}
        onSearchChange={onSearchChange}
        dateFrom={dateFrom}
        onDateFromChange={onDateFromChange}
        dateTo={dateTo}
        onDateToChange={onDateToChange}
        showDateRange={showDateRange || Boolean(onDateFromChange || onDateToChange)}
        activeFilterCount={activeFilterCount}
        activeChips={activeChips}
        onApplyFilters={onApplyFilters}
        onClearFilters={onClearFilters || (() => {})}
        onReset={onReset || onClearFilters}
        onRefresh={onRefresh}
        refreshing={loading}
        onPrint={onPrint}
        filterContent={filters}
        columns={columns.map((c) => ({
          key: c.key,
          label: c.label,
          defaultVisible: c.defaultVisible,
        }))}
        visibleKeys={visibleKeys}
        onVisibleKeysChange={handleVisibleChange}
        onRestoreDefaultColumns={handleRestoreDefaults}
        density={density}
        onDensityChange={handleDensityChange}
        onExport={handleExportAction}
        exporting={exportingFormat}
        filteredCount={filteredCount}
        selectedCount={selectedIds.length}
        currentPageCount={currentCount}
        canExportExcel={canExportExcel}
        canExportPdf={canExportPdf}
      />

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 px-3 py-1 text-xs text-blue-900 dark:text-blue-200 shrink-0">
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

      <VMCHDataTable
        table={table}
        getRowId={getRowId}
        loading={loading}
        emptyMessage={emptyMessage}
        density={density}
        enableSelection
        selectedSet={selectedSet}
        allPageSelected={allPageSelected}
        onToggleAllOnPage={toggleAllOnPage}
        onToggleRow={toggleRow}
        enableResizing
        onAutoFitColumn={handleAutoFitColumn}
        onResetWidths={handleResetWidths}
        hasCustomWidths={Object.keys(columnSizing).length > 0}
      />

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
  );
}
