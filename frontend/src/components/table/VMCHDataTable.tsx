"use client";

import React, { useMemo } from "react";
import { Header, Row, Table as TanStackTable, flexRender } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCcw } from "lucide-react";

export type TableDensity = "compact" | "comfortable" | "spacious";

export interface VMCHTableColumnMeta {
  align?: "left" | "center" | "right";
  tabularNums?: boolean;
  fullHeaderTooltip?: string;
  stickyLeft?: boolean;
  allowBlank?: boolean;
}

const DENSITY_SPEC: Record<
  TableDensity,
  {
    headerH: string;
    rowH: string;
    innerH: string;
    padX: string;
    padY: string;
    font: string;
    cbSize: string;
    chkWidth: number;
  }
> = {
  compact: {
    headerH: "h-[34px]",
    rowH: "h-[25px]",
    innerH: "h-[22px]",
    padX: "px-2",
    padY: "py-0",
    font: "text-[12.5px]",
    cbSize: "h-3.5 w-3.5",
    chkWidth: 34,
  },
  comfortable: {
    headerH: "h-[42px]",
    rowH: "h-[35px]",
    innerH: "h-[26px]",
    padX: "px-2.5",
    padY: "py-1",
    font: "text-[13px]",
    cbSize: "h-4 w-4",
    chkWidth: 38,
  },
  spacious: {
    headerH: "h-[52px]",
    rowH: "h-[44px]",
    innerH: "h-[30px]",
    padX: "px-3",
    padY: "py-1.5",
    font: "text-[13px]",
    cbSize: "h-4 w-4",
    chkWidth: 40,
  },
};

interface VMCHDataTableProps<T> {
  table: TanStackTable<T>;
  getRowId: (row: T) => number | string;
  loading?: boolean;
  emptyMessage?: string;
  density?: TableDensity;
  enableSelection?: boolean;
  selectedSet?: Set<number | string>;
  allPageSelected?: boolean;
  onToggleAllOnPage?: () => void;
  onToggleRow?: (id: number | string) => void;
  enableResizing?: boolean;
  onAutoFitColumn?: (columnId: string) => void;
  onResetWidths?: () => void;
  hasCustomWidths?: boolean;
  stickyFirstDataColumn?: boolean;
  onRowClick?: (row: T) => void;
}

export function VMCHDataTable<T>({
  table,
  getRowId,
  loading = false,
  emptyMessage = "No matching records found.",
  density = "compact",
  enableSelection = true,
  selectedSet,
  allPageSelected = false,
  onToggleAllOnPage,
  onToggleRow,
  enableResizing = true,
  onAutoFitColumn,
  onResetWidths,
  hasCustomWidths = false,
  stickyFirstDataColumn = true,
  onRowClick,
}: VMCHDataTableProps<T>) {
  const leafColumns = table.getVisibleLeafColumns();
  const pageRows = table.getRowModel().rows;
  const spec = DENSITY_SPEC[density] || DENSITY_SPEC.compact;

  const stickyOffsets = useMemo(() => {
    const offsets: Record<string, { left: number; isLastSticky: boolean }> = {};
    let currentLeft = enableSelection ? spec.chkWidth : 0;
    const stickyIds: string[] = [];

    leafColumns.forEach((col, idx) => {
      const meta = (col.columnDef.meta || {}) as VMCHTableColumnMeta;
      const shouldStick =
        meta.stickyLeft === true ||
        (stickyFirstDataColumn && (idx === 0 || (idx === 1 && (leafColumns[0]?.id === "sr_no" || leafColumns[0]?.id === "sl_no"))));
      if (shouldStick) {
        stickyIds.push(col.id);
      }
    });

    stickyIds.forEach((id, i) => {
      const col = leafColumns.find((c) => c.id === id);
      if (!col) return;
      offsets[id] = {
        left: currentLeft,
        isLastSticky: i === stickyIds.length - 1,
      };
      currentLeft += col.getSize();
    });
    return offsets;
  }, [leafColumns, enableSelection, stickyFirstDataColumn, spec.chkWidth]);

  const totalTableWidth = useMemo(() => {
    const colsWidth = leafColumns.reduce((sum, c) => sum + c.getSize(), 0);
    return (enableSelection ? spec.chkWidth : 0) + colsWidth;
  }, [leafColumns, enableSelection, spec.chkWidth]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-1">
      {hasCustomWidths && onResetWidths && (
        <div className="flex justify-end shrink-0">
          <button
            type="button"
            onClick={onResetWidths}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--table-muted-text)] hover:text-[var(--table-text)] hover:bg-[var(--bg-muted)] transition-colors"
            title="Restore default column widths"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Column Widths
          </button>
        </div>
      )}

      <div
        data-testid="vmch-table-scroll-container"
        className="relative flex-1 min-h-0 w-full overflow-auto rounded-[8px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)]"
      >
        <table
          data-testid="vmch-data-table"
          data-density={density}
          style={{ width: `${Math.max(totalTableWidth, 640)}px`, minWidth: "100%" }}
          className={`border-separate border-spacing-0 table-fixed ${spec.font} text-[var(--table-text)]`}
        >
          <thead className="sticky top-0 z-20 bg-[var(--table-header-background)] text-[var(--table-header-foreground)]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className={spec.headerH}>
                {enableSelection && (
                  <th
                    scope="col"
                    style={{
                      width: `${spec.chkWidth}px`,
                      minWidth: `${spec.chkWidth}px`,
                      maxWidth: `${spec.chkWidth}px`,
                      left: 0,
                    }}
                    className={`md:sticky md:top-0 md:left-0 md:z-30 ${spec.headerH} box-border bg-[var(--table-header-background)] border-b border-b-[var(--table-header-border)] border-r border-r-[var(--table-border)] px-1 text-center align-middle`}
                  >
                    <div className="flex items-center justify-center h-full">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={onToggleAllOnPage}
                        aria-label="Select all rows on current page"
                        className={`${spec.cbSize} rounded border-[var(--table-border-strong)] accent-[var(--vm-primary,#153e75)] cursor-pointer`}
                      />
                    </div>
                  </th>
                )}
                {hg.headers.map((header: Header<T, unknown>) => {
                  const sorted = header.column.getIsSorted();
                  const meta = (header.column.columnDef.meta || {}) as VMCHTableColumnMeta;
                  const align = meta.align || "left";
                  const alignCls =
                    align === "center"
                      ? "text-center justify-center"
                      : align === "right"
                      ? "text-right justify-end"
                      : "text-left justify-start";
                  const stickyInfo = stickyOffsets[header.column.id];
                  const colWidth = header.getSize();
                  const ariaSort =
                    sorted === "asc"
                      ? "ascending"
                      : sorted === "desc"
                      ? "descending"
                      : header.column.getCanSort()
                      ? "none"
                      : undefined;

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort}
                      title={
                        meta.fullHeaderTooltip ||
                        (typeof header.column.columnDef.header === "string" ? header.column.columnDef.header : undefined)
                      }
                      style={{
                        width: `${colWidth}px`,
                        minWidth: `${colWidth}px`,
                        maxWidth: `${colWidth}px`,
                        ...(stickyInfo ? { left: `${stickyInfo.left}px` } : {}),
                      }}
                      className={`group relative ${spec.headerH} box-border bg-[var(--table-header-background)] border-b border-b-[var(--table-header-border)] border-r border-r-[var(--table-border)] last:border-r-0 ${spec.padX} ${spec.padY} font-semibold ${spec.font} leading-[1.15] align-middle select-none ${
                        stickyInfo ? "md:sticky md:top-0 md:z-30" : ""
                      } ${stickyInfo?.isLastSticky ? "md:shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]" : ""}`}
                    >
                      <div className="flex items-center justify-between gap-1 h-full w-full min-w-0">
                        {header.column.getCanSort() ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={`flex items-center gap-1 w-full min-w-0 h-full ${alignCls} hover:text-[var(--vm-primary,#153e75)] dark:hover:text-blue-300 focus:outline-none`}
                          >
                            <span className="line-clamp-2 break-words min-w-0">
                              {flexRender(header.column.columnDef.header, header.getContext())}
                            </span>
                            <span className="w-3.5 h-3.5 shrink-0 inline-flex items-center justify-center">
                              {sorted === "asc" ? (
                                <ArrowUp className="w-3 h-3 text-[var(--vm-primary,#153e75)] dark:text-blue-400" />
                              ) : sorted === "desc" ? (
                                <ArrowDown className="w-3 h-3 text-[var(--vm-primary,#153e75)] dark:text-blue-400" />
                              ) : (
                                <ArrowUpDown className="w-3 h-3 opacity-45 group-hover:opacity-80 transition-opacity" />
                              )}
                            </span>
                          </button>
                        ) : (
                          <div className={`flex items-center w-full min-w-0 h-full ${alignCls}`}>
                            <span className="line-clamp-2 break-words min-w-0">
                              {flexRender(header.column.columnDef.header, header.getContext())}
                            </span>
                          </div>
                        )}
                      </div>

                      {enableResizing && header.column.getCanResize() && (
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label={`Resize ${header.column.id} column`}
                          onMouseDown={header.getResizeHandler()}
                          onTouchStart={header.getResizeHandler()}
                          onDoubleClick={() => onAutoFitColumn?.(header.column.id)}
                          onClick={(e) => e.stopPropagation()}
                          title="Drag to resize, double-click to auto-fit"
                          className={`absolute right-0 top-0.5 bottom-0.5 w-1.5 cursor-col-resize select-none touch-none rounded transition-colors ${
                            header.column.getIsResizing()
                              ? "bg-[var(--vm-primary,#153e75)] opacity-100"
                              : "bg-transparent group-hover:bg-[var(--table-border-strong)]/70"
                          }`}
                        />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 12 }).map((_, rIdx) => (
                <tr key={`skel-${rIdx}`} className={`${spec.rowH} bg-[var(--table-row-background)] animate-pulse`}>
                  {enableSelection && (
                    <td className={`${spec.rowH} box-border px-1 border-b border-r border-[var(--table-border)] text-center align-middle`}>
                      <div className="h-3.5 w-3.5 rounded bg-slate-200 dark:bg-slate-700 mx-auto" />
                    </td>
                  )}
                  {leafColumns.map((col, cIdx) => (
                    <td
                      key={`skel-${rIdx}-${cIdx}`}
                      style={{ width: `${col.getSize()}px` }}
                      className={`${spec.rowH} box-border ${spec.padX} border-b border-r border-[var(--table-border)] last:border-r-0 align-middle`}
                    >
                      <div className="h-3 rounded bg-slate-200 dark:bg-slate-700 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={leafColumns.length + (enableSelection ? 1 : 0)}
                  className="px-4 py-10 text-center text-[13px] text-[var(--table-muted-text)] bg-[var(--table-row-background)]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pageRows.map((row: Row<T>, rIdx: number) => {
                const id = getRowId(row.original);
                const isSelected = Boolean(selectedSet?.has(id));
                const rowBgClass = isSelected
                  ? "bg-[var(--table-row-selected)]"
                  : rIdx % 2 === 1
                  ? "bg-[var(--table-row-alternate)] hover:bg-[var(--table-row-hover)]"
                  : "bg-[var(--table-row-background)] hover:bg-[var(--table-row-hover)]";

                return (
                  <tr
                    key={String(id)}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={`${spec.rowH} transition-colors duration-150 ${rowBgClass} ${onRowClick ? "cursor-pointer" : ""}`}
                  >
                    {enableSelection && (
                      <td
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: `${spec.chkWidth}px`,
                          minWidth: `${spec.chkWidth}px`,
                          maxWidth: `${spec.chkWidth}px`,
                          left: 0,
                        }}
                        className={`md:sticky md:left-0 md:z-10 ${spec.rowH} box-border px-1 border-b border-r border-[var(--table-border)] text-center align-middle ${
                          isSelected
                            ? "bg-[var(--table-row-selected)] shadow-[inset_3px_0_0_var(--vm-primary,#153e75)]"
                            : rIdx % 2 === 1
                            ? "bg-[var(--table-row-alternate)]"
                            : "bg-[var(--table-row-background)]"
                        }`}
                      >
                        <div className="flex items-center justify-center h-full">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => onToggleRow?.(id)}
                            aria-label={`Select row ${String(id)}`}
                            className={`${spec.cbSize} rounded border-[var(--table-border-strong)] accent-[var(--vm-primary,#153e75)] cursor-pointer`}
                          />
                        </div>
                      </td>
                    )}
                    {row.getVisibleCells().map((cell) => {
                      const meta = (cell.column.columnDef.meta || {}) as VMCHTableColumnMeta;
                      const align = meta.align || "left";
                      const alignCls =
                        align === "center"
                          ? "text-center justify-center"
                          : align === "right"
                          ? "text-right justify-end"
                          : "text-left justify-start";
                      const stickyInfo = stickyOffsets[cell.column.id];
                      const colWidth = cell.column.getSize();
                      const rawVal = cell.getValue();
                      const titleText =
                        rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== "" ? String(rawVal) : undefined;

                      return (
                        <td
                          key={cell.id}
                          title={titleText}
                          style={{
                            width: `${colWidth}px`,
                            minWidth: `${colWidth}px`,
                            maxWidth: `${colWidth}px`,
                            ...(stickyInfo ? { left: `${stickyInfo.left}px` } : {}),
                          }}
                          className={`${spec.rowH} box-border ${spec.padX} ${spec.padY} border-b border-r border-[var(--table-border)] last:border-r-0 align-middle overflow-hidden ${
                            meta.tabularNums ? "tabular-nums" : ""
                          } ${
                            stickyInfo
                              ? `md:sticky md:z-10 ${
                                  isSelected
                                    ? "md:bg-[var(--table-row-selected)]"
                                    : rIdx % 2 === 1
                                    ? "md:bg-[var(--table-row-alternate)]"
                                    : "md:bg-[var(--table-row-background)]"
                                }`
                              : ""
                          } ${stickyInfo?.isLastSticky ? "md:shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]" : ""}`}
                        >
                          <div className={`flex items-center ${spec.innerH} w-full min-w-0 overflow-hidden ${alignCls}`}>
                            <div className="truncate w-full min-w-0">
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </div>
                          </div>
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
  );
}
