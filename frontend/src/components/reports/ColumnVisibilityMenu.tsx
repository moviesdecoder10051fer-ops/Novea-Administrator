"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Columns3, RotateCcw, Search, X } from "lucide-react";

import type { TableDensity } from "@/components/table/VMCHDataTable";

export interface ColumnOption {
  key: string;
  label: string;
  defaultVisible?: boolean;
}

interface ColumnVisibilityMenuProps {
  columns: ColumnOption[];
  visibleKeys: string[];
  onChange: (nextKeys: string[]) => void;
  onRestoreDefaults: () => void;
  density?: TableDensity;
  onDensityChange?: (density: TableDensity) => void;
}

export function ColumnVisibilityMenu({
  columns,
  visibleKeys,
  onChange,
  onRestoreDefaults,
  density = "compact",
  onDensityChange,
}: ColumnVisibilityMenuProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return columns;
    return columns.filter((c) => c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q));
  }, [columns, query]);

  const visibleSet = useMemo(() => new Set(visibleKeys), [visibleKeys]);

  const toggleColumn = (key: string) => {
    if (visibleSet.has(key)) {
      if (visibleKeys.length <= 1) return; // Always keep at least one visible column
      onChange(visibleKeys.filter((k) => k !== key));
    } else {
      const next = new Set(visibleKeys);
      next.add(key);
      onChange(columns.map((c) => c.key).filter((k) => next.has(k)));
    }
  };

  const handleSelectAll = () => {
    onChange(columns.map((c) => c.key));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        data-testid="columns-visibility-button"
        className="h-[30px] inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
      >
        <Columns3 className="h-3.5 w-3.5 text-[#153e75] dark:text-blue-400" />
        <span>Column Visibility</span>
      </button>

      {open && (
        <div
          data-testid="columns-visibility-popover"
          className="absolute right-0 mt-1.5 z-40 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl"
        >
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search columns..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-7 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear column search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={handleSelectAll}
                className="font-semibold text-[#153e75] dark:text-blue-400 hover:underline"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => onChange(columns.slice(0, 1).map((c) => c.key))}
                className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={onRestoreDefaults}
                className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                Restore Defaults
              </button>
            </div>
            {onDensityChange && (
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[11px]">
                <span className="font-semibold text-slate-500 dark:text-slate-400">Row Density:</span>
                <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
                  {(["compact", "comfortable", "spacious"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      data-testid={`density-${d}`}
                      onClick={() => onDensityChange(d)}
                      className={`px-2 py-0.5 capitalize font-semibold transition-colors ${
                        density === d
                          ? "bg-[#153e75] text-white"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-slate-400">No matching columns</p>
            ) : (
              filtered.map((col) => {
                const checked = visibleSet.has(col.key);
                const disabled = checked && visibleKeys.length <= 1;
                return (
                  <label
                    key={col.key}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs cursor-pointer transition-colors ${
                      disabled
                        ? "opacity-60 cursor-not-allowed"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleColumn(col.key)}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? "border-[#153e75] bg-[#153e75] dark:border-blue-500 dark:bg-blue-600 text-white"
                          : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="truncate text-slate-700 dark:text-slate-200">{col.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
