"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ColumnDef,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Edit,
  Eye,
  FileBarChart,
  FileCheck2,
  Filter,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ImportModal } from "@/components/import/ImportModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiFetch, ApiError, downloadExportFile } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Department, Designation, Employee, PaginatedResponse } from "@/types";

const DEFAULT_VISIBLE_COLS: VisibilityState = {
  select: true,
  row_num: true,
  employee_id: true,
  full_name: true,
  department_name: true,
  designation_title: true,
  employment_type: true,
  employment_status: true,
  date_of_joining: true,
  calculated_experience: true,
  contact_number: false,
  email: false,
  qualification: false,
  actions: true,
};

const ALL_DATA_COLS = [
  { key: "employee_id", label: "Employee ID" },
  { key: "full_name", label: "Full Name" },
  { key: "department_name", label: "Department" },
  { key: "designation_title", label: "Designation" },
  { key: "employment_type", label: "Type" },
  { key: "employment_status", label: "Status" },
  { key: "date_of_joining", label: "Joining Date" },
  { key: "calculated_experience", label: "Experience" },
  { key: "contact_number", label: "Contact" },
  { key: "email", label: "Email" },
  { key: "qualification", label: "Qualification" },
];

export default function EmployeeListingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const [rows, setRows] = useState<Employee[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);

  // Query & Filter State
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [deptFilter, setDeptFilter] = useState("");
  const [desigFilter, setDesigFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [joiningFrom, setJoiningFrom] = useState("");
  const [joiningTo, setJoiningTo] = useState("");
  const ordering = "-created_at";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Table State
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(DEFAULT_VISIBLE_COLS);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportVisibleOnly, setExportVisibleOnly] = useState(true);
  const [exportScope, setExportScope] = useState<"filtered" | "selected" | "page" | "all">("filtered");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [viewEmployee, setViewEmployee] = useState<Employee | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "archive" | "delete";
    emp: Employee;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const canWrite = user?.role === "admin" || user?.role === "operator";
  const canDelete = user?.role === "admin";
  const canAccessDeclarations =
    user?.role === "admin" || (user?.role === "operator" && Boolean(user?.can_view_sensitive_declarations));

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Load master data & saved column preferences
  useEffect(() => {
    const urlSearch = new URLSearchParams(window.location.search).get("search");
    if (urlSearch) {
      setSearchInput(urlSearch);
      setDebouncedSearch(urlSearch);
    }
    apiFetch<Department[]>("/departments/").then(setDepartments).catch(() => {});
    apiFetch<Designation[]>("/designations/").then(setDesignations).catch(() => {});
    apiFetch<{ visible_columns: string[]; page_size: number }>("/preferences/employees/")
      .then((pref) => {
        if (pref.visible_columns && pref.visible_columns.length > 0) {
          const next: VisibilityState = { ...DEFAULT_VISIBLE_COLS };
          for (const col of ALL_DATA_COLS) {
            next[col.key] = pref.visible_columns.includes(col.key);
          }
          setColumnVisibility(next);
        }
        if (pref.page_size) setPageSize(pref.page_size);
      })
      .catch(() => {});
  }, []);

  const buildQueryParams = useCallback(() => {
    const p = new URLSearchParams();
    p.set("page", String(page));
    p.set("page_size", String(pageSize));
    if (debouncedSearch) p.set("search", debouncedSearch);
    if (deptFilter) p.set("department", deptFilter);
    if (desigFilter) p.set("designation", desigFilter);
    if (statusFilter) p.set("employment_status", statusFilter);
    if (joiningFrom) p.set("joining_from", joiningFrom);
    if (joiningTo) p.set("joining_to", joiningTo);
    if (ordering) p.set("ordering", ordering);
    return p;
  }, [page, pageSize, debouncedSearch, deptFilter, desigFilter, statusFilter, joiningFrom, joiningTo, ordering]);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildQueryParams();
      const res = await apiFetch<PaginatedResponse<Employee>>(`/employees/?${params.toString()}`);
      setRows(res.results);
      setTotalCount(res.count);
    } catch {
      toast({ title: "Failed to load employees", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, toast]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const saveColumnPreferences = async (vis: VisibilityState, nextPageSize = pageSize) => {
    const visibleKeys = ALL_DATA_COLS.filter((c) => vis[c.key] !== false).map((c) => c.key);
    try {
      await apiFetch("/preferences/employees/", {
        method: "PUT",
        body: JSON.stringify({ visible_columns: visibleKeys, page_size: nextPageSize }),
      });
      toast({ title: "Column preferences saved", type: "success" });
    } catch {
      toast({ title: "Failed to save preferences", type: "error" });
    }
  };

  const handleExport = async (format: "xlsx" | "pdf" | "csv") => {
    setExportMenuOpen(false);
    const selectedIds = Object.keys(rowSelection)
      .filter((k) => rowSelection[k])
      .map((idx) => rows[Number(idx)]?.id)
      .filter(Boolean);

    if (exportScope === "selected" && selectedIds.length === 0) {
      toast({ title: "No rows selected", description: "Select at least one row to export.", type: "error" });
      return;
    }

    const visibleCols = ALL_DATA_COLS.filter((c) => columnVisibility[c.key] !== false).map((c) => c.key);

    try {
      await downloadExportFile(
        "/exports/employees/",
        {
          format,
          scope: exportScope,
          selected_ids: selectedIds,
          columns: exportVisibleOnly ? visibleCols : ALL_DATA_COLS.map((c) => c.key),
          search: exportScope === "all" ? "" : debouncedSearch,
          department: exportScope === "all" ? "" : deptFilter,
          designation: exportScope === "all" ? "" : desigFilter,
          employment_status: exportScope === "all" ? "" : statusFilter,
          joining_from: exportScope === "all" ? "" : joiningFrom,
          joining_to: exportScope === "all" ? "" : joiningTo,
          page,
          page_size: pageSize,
          report_title: "Employee Directory Export",
        },
        `employees_export.${format}`
      );
      toast({ title: `Exported ${format.toUpperCase()}`, type: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Export failed";
      toast({ title: "Export Error", description: msg, type: "error" });
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction.type === "archive") {
        await apiFetch(`/employees/${confirmAction.emp.id}/archive/`, { method: "POST" });
        toast({ title: "Employee archived", description: confirmAction.emp.full_name, type: "info" });
      } else {
        await apiFetch(`/employees/${confirmAction.emp.id}/`, { method: "DELETE" });
        toast({ title: "Employee deleted", description: confirmAction.emp.full_name, type: "info" });
      }
      setRows((prev) => prev.filter((r) => r.id !== confirmAction.emp.id));
      setTotalCount((c) => Math.max(0, c - 1));
      setConfirmAction(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Operation failed";
      toast({ title: "Error", description: msg, type: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const columns = useMemo<ColumnDef<Employee>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            aria-label="Select all rows"
            className="rounded border-slate-300"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`Select ${row.original.full_name}`}
            className="rounded border-slate-300"
          />
        ),
        size: 40,
      },
      {
        id: "row_num",
        header: "#",
        cell: ({ row }) => (page - 1) * pageSize + row.index + 1,
        size: 48,
      },
      {
        accessorKey: "employee_id",
        header: "Employee ID",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setExpandedId((cur) => (cur === row.original.id ? null : row.original.id))}
            className="font-mono text-xs font-semibold text-[#1e3a5f] dark:text-blue-400 hover:underline"
          >
            {row.original.employee_id}
          </button>
        ),
      },
      { accessorKey: "full_name", header: "Full Name" },
      { accessorKey: "department_name", header: "Department" },
      { accessorKey: "designation_title", header: "Designation" },
      { accessorKey: "employment_type", header: "Type" },
      {
        accessorKey: "employment_status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.employment_status} />,
      },
      { accessorKey: "date_of_joining", header: "Joining Date" },
      {
        id: "calculated_experience",
        header: "Experience",
        cell: ({ row }) => row.original.calculated_experience?.display || "N/A",
      },
      { accessorKey: "contact_number", header: "Contact" },
      { accessorKey: "email", header: "Email" },
      { accessorKey: "qualification", header: "Qualification" },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1 opacity-85 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setViewEmployee(row.original)}
              title="View details"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            {canWrite && (
              <Link
                href={`/employees/entry?id=${row.original.id}`}
                title="Edit employee"
                className="rounded p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors"
              >
                <Edit className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              href={`/employees/reports?employee_id=${row.original.id}`}
              title="Generate report"
              className="rounded p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors"
            >
              <FileBarChart className="h-3.5 w-3.5" />
            </Link>
            {canAccessDeclarations && (
              <Link
                href={`/employees/declarations?employee_id=${row.original.id}`}
                title="Employee declarations"
                className="rounded p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors"
              >
                <FileCheck2 className="h-3.5 w-3.5" />
              </Link>
            )}
            {canWrite && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "archive", emp: row.original })}
                title="Archive employee"
                className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/60 transition-colors"
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "delete", emp: row.original })}
                title="Delete permanently"
                className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [page, pageSize, canWrite, canDelete, canAccessDeclarations]
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { rowSelection, columnVisibility },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: true,
    columnResizeMode: "onChange",
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const selectedCount = Object.values(rowSelection).filter(Boolean).length;

  const resetFilters = () => {
    setSearchInput("");
    setDeptFilter("");
    setDesigFilter("");
    setStatusFilter("");
    setJoiningFrom("");
    setJoiningTo("");
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ID, name, email, department..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2 text-xs focus:border-[#1e3a5f] dark:focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                showFilters
                  ? "border-[#1e3a5f] bg-[#1e3a5f] text-white dark:border-blue-600 dark:bg-blue-600"
                  : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Filters
            </button>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Reset all filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={fetchEmployees}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Refresh table"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Column Visibility Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setColMenuOpen((o) => !o);
                  setExportMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Columns3 className="h-3.5 w-3.5" />
                Columns
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <AnimatePresence>
                {colMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg z-40"
                  >
                    <p className="text-xs font-semibold mb-2">Toggle Visible Columns</p>
                    <div className="max-h-56 overflow-y-auto space-y-1.5">
                      {ALL_DATA_COLS.map((c) => (
                        <label key={c.key} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={columnVisibility[c.key] !== false}
                            onChange={(e) =>
                              setColumnVisibility((prev) => ({ ...prev, [c.key]: e.target.checked }))
                            }
                            className="rounded border-slate-300"
                          />
                          <span>{c.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const all: VisibilityState = { ...DEFAULT_VISIBLE_COLS };
                          ALL_DATA_COLS.forEach((c) => (all[c.key] = true));
                          setColumnVisibility(all);
                        }}
                        className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Show All
                      </button>
                      <button
                        type="button"
                        onClick={() => setColumnVisibility(DEFAULT_VISIBLE_COLS)}
                        className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Defaults
                      </button>
                      <button
                        type="button"
                        onClick={() => saveColumnPreferences(columnVisibility)}
                        className="ml-auto rounded bg-[#1e3a5f] dark:bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Export Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen((o) => !o);
                  setColMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <AnimatePresence>
                {exportMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg z-40 space-y-2.5"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Scope</label>
                      <select
                        value={exportScope}
                        onChange={(e) => setExportScope(e.target.value as typeof exportScope)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        <option value="filtered">Filtered Records ({totalCount})</option>
                        <option value="selected">Selected Rows ({selectedCount})</option>
                        <option value="page">Current Page ({rows.length})</option>
                        <option value="all">All Active Records</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportVisibleOnly}
                        onChange={(e) => setExportVisibleOnly(e.target.checked)}
                      />
                      <span>Visible columns only</span>
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleExport("xlsx")}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 py-1.5 text-xs font-semibold text-white"
                      >
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("pdf")}
                        className="rounded-lg bg-rose-600 hover:bg-rose-700 py-1.5 text-xs font-semibold text-white"
                      >
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("csv")}
                        className="rounded-lg bg-slate-700 hover:bg-slate-800 py-1.5 text-xs font-semibold text-white"
                      >
                        CSV
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        window.print();
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Print Current View
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>

            {canWrite && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#153e75] dark:border-blue-500 text-[#153e75] dark:text-blue-400 px-3 py-2 text-xs font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/40"
              >
                <Upload className="h-3.5 w-3.5" />
                Import
              </button>
            )}

            {canWrite && (
              <Link
                href="/employees/entry"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#162d4a] dark:bg-blue-600 dark:hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Employee
              </Link>
            )}
          </div>
        </div>

        {/* Animated Filter Panel */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Department</label>
                  <select
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Designation</label>
                  <select
                    value={desigFilter}
                    onChange={(e) => {
                      setDesigFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All Designations</option>
                    {designations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Resigned">Resigned</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Joining From</label>
                  <input
                    type="date"
                    value={joiningFrom}
                    onChange={(e) => {
                      setJoiningFrom(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Joining To</label>
                  <input
                    type="date"
                    value={joiningTo}
                    onChange={(e) => {
                      setJoiningTo(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Data Table */}
        <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-hidden shadow-xs">
          <div className="overflow-auto max-h-[calc(100vh-270px)] min-h-[280px]">
            <table className="w-full border-collapse text-left text-[13px] text-[var(--table-text)]">
              <thead className="sticky top-0 z-20 bg-[var(--table-header-background)] text-[var(--table-header-foreground)]">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="h-[52px]">
                    {hg.headers.map((header) => (
                      <th
                        key={header.id}
                        style={{ width: header.getSize() }}
                        className="relative h-[52px] box-border px-3 py-1.5 font-semibold text-[13px] border-b-2 border-b-[var(--table-header-border)] border-r border-r-[var(--table-border)] last:border-r-0 align-middle whitespace-nowrap select-none"
                      >
                        <div className="flex items-center gap-1 h-full">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </div>
                        {header.column.getCanResize() && (
                          <div
                            onMouseDown={header.getResizeHandler()}
                            onTouchStart={header.getResizeHandler()}
                            className="absolute right-0 top-1 bottom-1 w-1.5 cursor-col-resize hover:bg-[var(--vm-primary,#153e75)] rounded"
                          />
                        )}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-[var(--table-border)]">
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="h-[44px] animate-pulse bg-[var(--table-row-background)]">
                      <td colSpan={table.getVisibleLeafColumns().length} className="h-[44px] px-3">
                        <div className="h-3.5 rounded bg-slate-200 dark:bg-slate-800" />
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={table.getVisibleLeafColumns().length}
                      className="px-4 py-12 text-center text-sm text-[var(--table-muted-text)]"
                    >
                      No employee records match your current search or filters.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row, rIdx) => {
                    const isSelected = row.getIsSelected();
                    const isExpanded = expandedId === row.original.id;
                    return (
                      <React.Fragment key={row.id}>
                        <tr
                          className={`group h-[44px] transition-colors duration-150 ${
                            isSelected
                              ? "bg-[var(--table-row-selected)]"
                              : rIdx % 2 === 1
                              ? "bg-[var(--table-row-alternate)] hover:bg-[var(--table-row-hover)]"
                              : "bg-[var(--table-row-background)] hover:bg-[var(--table-row-hover)]"
                          }`}
                        >
                          {row.getVisibleCells().map((cell) => (
                            <td
                              key={cell.id}
                              className="h-[44px] box-border px-3 py-1.5 border-r border-[var(--table-border)] last:border-r-0 align-middle whitespace-nowrap"
                            >
                              <div className="flex items-center h-[30px] truncate">
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </div>
                            </td>
                          ))}
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/80 dark:bg-slate-800/30">
                            <td colSpan={table.getVisibleLeafColumns().length} className="px-6 py-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                <div>
                                  <span className="font-semibold text-slate-500">Email:</span> {row.original.email}
                                </div>
                                <div>
                                  <span className="font-semibold text-slate-500">Qualification:</span>{" "}
                                  {row.original.qualification}
                                </div>
                                <div>
                                  <span className="font-semibold text-slate-500">Experience:</span>{" "}
                                  {row.original.experience_years} yrs
                                </div>
                                <div className="sm:col-span-3">
                                  <span className="font-semibold text-slate-500">Address:</span> {row.original.address}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs">
            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <span>
                Showing <strong>{rows.length}</strong> of <strong>{totalCount}</strong> records
              </span>
              {selectedCount > 0 && (
                <span className="rounded-full bg-blue-100 dark:bg-blue-950 px-2.5 py-0.5 font-medium text-blue-700 dark:text-blue-300">
                  {selectedCount} selected
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  const sz = Number(e.target.value);
                  setPageSize(sz);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
              >
                {[10, 20, 50, 100].map((s) => (
                  <option key={s} value={s}>
                    {s} / page
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-medium">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* View Employee Modal */}
      <AnimatePresence>
        {viewEmployee && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewEmployee(null)}
              className="fixed inset-0 bg-slate-900/50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4"
            >
              <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {viewEmployee.employee_id}
                  </p>
                  <h3 className="text-lg font-bold">{viewEmployee.full_name}</h3>
                  <p className="text-xs text-slate-500">
                    {viewEmployee.designation_title} · {viewEmployee.department_name}
                    {viewEmployee.unit_name ? ` · ${viewEmployee.unit_name}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={viewEmployee.employment_status} />
                  <button
                    type="button"
                    onClick={() => setViewEmployee(null)}
                    aria-label="Close details"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Personal & Contact */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Personal, Contact &amp; Address</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  <div><span className="text-slate-500">DOB:</span> <strong>{viewEmployee.date_of_birth || "—"}</strong></div>
                  <div><span className="text-slate-500">Age:</span> <strong>{viewEmployee.calculated_age ?? "—"}</strong></div>
                  <div><span className="text-slate-500">Gender:</span> <strong>{viewEmployee.gender || "—"}</strong></div>
                  <div><span className="text-slate-500">Mobile:</span> <strong>{viewEmployee.contact_number || "—"}</strong></div>
                  <div><span className="text-slate-500">Email:</span> <strong>{viewEmployee.email || "—"}</strong></div>
                  <div><span className="text-slate-500">Mother Tongue:</span> <strong>{viewEmployee.mother_tongue || "—"}</strong></div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <span className="text-slate-500">Present Address:</span> {viewEmployee.address || viewEmployee.declaration_profile?.present_address || "—"}
                  </div>
                  {viewEmployee.declaration_profile?.permanent_address && (
                    <div className="sm:col-span-2 lg:col-span-3">
                      <span className="text-slate-500">Permanent Address:</span> {viewEmployee.declaration_profile.permanent_address}
                    </div>
                  )}
                </div>
              </div>

              {/* Current Employment & Experience Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Current Employment &amp; Experience</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  <div><span className="text-slate-500">Category:</span> <strong>{viewEmployee.employee_category || "—"}</strong></div>
                  <div><span className="text-slate-500">Nature:</span> <strong>{viewEmployee.nature_of_employment || viewEmployee.employment_type || "—"}</strong></div>
                  <div><span className="text-slate-500">NMC TEQ:</span> <strong>{viewEmployee.nmc_teq_status || "Pending Verification"}</strong></div>
                  <div><span className="text-slate-500">College Joining:</span> <strong>{viewEmployee.date_of_joining || "—"}</strong></div>
                  <div><span className="text-slate-500">Current Position:</span> <strong>{viewEmployee.current_position_joining_date || "—"}</strong></div>
                  <div><span className="text-slate-500">Current Service:</span> <strong>{viewEmployee.calculated_experience?.display || "—"}</strong></div>
                  <div><span className="text-slate-500">Prev. Experience:</span> <strong>{viewEmployee.experience_summary?.previous_experience || "—"}</strong></div>
                  <div><span className="text-slate-500">Total Teaching Exp.:</span> <strong>{viewEmployee.experience_summary?.total_teaching_experience || "—"}</strong></div>
                  <div><span className="text-slate-500">Total Prof. Exp.:</span> <strong>{viewEmployee.experience_summary?.total_professional_experience || "—"}</strong></div>
                </div>
              </div>

              {/* Qualifications & Medical Registration */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Qualifications &amp; Registration</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div><span className="text-slate-500">Highest Qualification:</span> <strong>{viewEmployee.qualification || "—"}</strong></div>
                  <div><span className="text-slate-500">Specialisation:</span> <strong>{viewEmployee.specialization || "—"}</strong></div>
                  <div><span className="text-slate-500">Medical Council:</span> <strong>{viewEmployee.medical_council_name || "—"}</strong></div>
                  <div><span className="text-slate-500">Reg. No.:</span> <strong>{viewEmployee.medical_council_reg_no || "—"}</strong></div>
                </div>
                {Array.isArray(viewEmployee.qualifications) && viewEmployee.qualifications.length > 0 && (
                  <div className="pt-1 space-y-1">
                    {viewEmployee.qualifications.map((q, i) => (
                      <div key={q.id || i} className="rounded bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 text-[11px]">
                        <strong>{q.degree_type.toUpperCase()}</strong> {q.subject ? `— ${q.subject}` : ""}
                        {q.college_name || q.college ? ` · ${q.college_name || q.college}` : ""}
                        {q.university_name || q.university ? ` (${q.university_name || q.university})` : ""}
                        {q.passing_year || q.year ? ` · ${q.passing_year || q.year}` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Teaching & Previous Experience Periods */}
              {Array.isArray(viewEmployee.experience_periods) && viewEmployee.experience_periods.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Teaching &amp; Previous Experience ({viewEmployee.experience_periods.length})</h4>
                  <div className="space-y-1">
                    {viewEmployee.experience_periods.map((ex, i) => (
                      <div key={ex.id || i} className="rounded bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 text-[11px] flex flex-wrap justify-between gap-2">
                        <span>
                          <strong>{ex.designation_title || ex.role_key}</strong> · {ex.institution}
                          {ex.department ? ` (${ex.department})` : ""}
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {ex.from_date} → {ex.is_ongoing ? "Ongoing" : ex.to_date || "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {viewEmployee.remarks && (
                <div className="text-xs"><span className="text-slate-500">Remarks:</span> {viewEmployee.remarks}</div>
              )}

              <div className="pt-2 flex flex-wrap justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setViewEmployee(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Close
                </button>
                {canAccessDeclarations && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = viewEmployee.id;
                      setViewEmployee(null);
                      router.push(`/employees/declarations?employee_id=${id}`);
                    }}
                    className="rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3.5 py-2 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  >
                    View Declaration
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const id = viewEmployee.id;
                    setViewEmployee(null);
                    router.push(`/employees/reports?employee_id=${id}`);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Generate Report
                </button>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = viewEmployee.id;
                      setViewEmployee(null);
                      router.push(`/employees/entry?id=${id}`);
                    }}
                    className="rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Edit Employee
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.type === "delete" ? "Permanently Delete Employee?" : "Archive Employee Record?"}
        description={
          confirmAction?.type === "delete"
            ? `This will permanently delete ${confirmAction?.emp.full_name} (${confirmAction?.emp.employee_id}). This action cannot be undone.`
            : `Archive ${confirmAction?.emp.full_name} (${confirmAction?.emp.employee_id})? Archived records are hidden from active listings.`
        }
        confirmLabel={confirmAction?.type === "delete" ? "Delete Permanently" : "Archive"}
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />

      <ImportModal
        open={importOpen}
        module="employees"
        onClose={() => setImportOpen(false)}
        onSuccess={fetchEmployees}
      />
    </AppShell>
  );
}
