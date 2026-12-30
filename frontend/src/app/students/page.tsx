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
import type { AcademicYear, Course, Department, PGStudent, PaginatedResponse } from "@/types";

const DEFAULT_VISIBLE_COLS: VisibilityState = {
  select: true,
  row_num: true,
  student_id: true,
  registration_number: true,
  full_name: true,
  academic_year_label: true,
  calculated_academic_year: true,
  course_name: true,
  department_name: true,
  specialization: false,
  admission_status: true,
  student_status: true,
  date_of_joining: true,
  contact_number: false,
  email: false,
  actions: true,
};

const ALL_DATA_COLS = [
  { key: "student_id", label: "Student ID" },
  { key: "registration_number", label: "Registration No." },
  { key: "full_name", label: "Full Name" },
  { key: "academic_year_label", label: "Academic Year" },
  { key: "calculated_academic_year", label: "Current Study Year" },
  { key: "course_name", label: "Course" },
  { key: "department_name", label: "Department" },
  { key: "specialization", label: "Specialization" },
  { key: "admission_status", label: "Admission Status" },
  { key: "student_status", label: "Student Status" },
  { key: "date_of_joining", label: "Joining Date" },
  { key: "contact_number", label: "Contact" },
  { key: "email", label: "Email" },
];

export default function PGStudentListingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const [rows, setRows] = useState<PGStudent[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [ayFilter, setAyFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [joiningFrom, setJoiningFrom] = useState("");
  const [joiningTo, setJoiningTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Table
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(DEFAULT_VISIBLE_COLS);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportVisibleOnly, setExportVisibleOnly] = useState(true);
  const [exportScope, setExportScope] = useState<"filtered" | "selected" | "page" | "all">("filtered");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [viewStudent, setViewStudent] = useState<PGStudent | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "archive" | "delete";
    stu: PGStudent;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const canWrite = user?.role === "admin" || user?.role === "operator";
  const canDelete = user?.role === "admin";

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const urlSearch = new URLSearchParams(window.location.search).get("search");
    if (urlSearch) {
      setSearchInput(urlSearch);
      setDebouncedSearch(urlSearch);
    }
    apiFetch<AcademicYear[]>("/academic-years/").then(setAcademicYears).catch(() => {});
    apiFetch<Course[]>("/courses/").then(setCourses).catch(() => {});
    apiFetch<Department[]>("/departments/").then(setDepartments).catch(() => {});
    apiFetch<{ visible_columns: string[]; page_size: number }>("/preferences/pg_students/")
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

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set("page", String(page));
      p.set("page_size", String(pageSize));
      if (debouncedSearch) p.set("search", debouncedSearch);
      if (ayFilter) p.set("academic_year", ayFilter);
      if (deptFilter) p.set("department", deptFilter);
      if (courseFilter) p.set("course", courseFilter);
      if (statusFilter) p.set("student_status", statusFilter);
      if (joiningFrom) p.set("joining_from", joiningFrom);
      if (joiningTo) p.set("joining_to", joiningTo);
      const res = await apiFetch<PaginatedResponse<PGStudent>>(`/students/?${p.toString()}`);
      setRows(res.results);
      setTotalCount(res.count);
    } catch {
      toast({ title: "Failed to load PG students", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, ayFilter, deptFilter, courseFilter, statusFilter, joiningFrom, joiningTo, toast]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const saveColumnPreferences = async (vis: VisibilityState) => {
    const visibleKeys = ALL_DATA_COLS.filter((c) => vis[c.key] !== false).map((c) => c.key);
    try {
      await apiFetch("/preferences/pg_students/", {
        method: "PUT",
        body: JSON.stringify({ visible_columns: visibleKeys, page_size: pageSize }),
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
        "/exports/students/",
        {
          format,
          scope: exportScope,
          selected_ids: selectedIds,
          columns: exportVisibleOnly ? visibleCols : ALL_DATA_COLS.map((c) => c.key),
          search: exportScope === "all" ? "" : debouncedSearch,
          academic_year: exportScope === "all" ? "" : ayFilter,
          department: exportScope === "all" ? "" : deptFilter,
          course: exportScope === "all" ? "" : courseFilter,
          student_status: exportScope === "all" ? "" : statusFilter,
          joining_from: exportScope === "all" ? "" : joiningFrom,
          joining_to: exportScope === "all" ? "" : joiningTo,
          page,
          page_size: pageSize,
          report_title: "Student Directory Export",
        },
        `students_export.${format}`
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
        await apiFetch(`/students/${confirmAction.stu.id}/archive/`, { method: "POST" });
        toast({ title: "PG Student archived", description: confirmAction.stu.full_name, type: "info" });
      } else {
        await apiFetch(`/students/${confirmAction.stu.id}/`, { method: "DELETE" });
        toast({ title: "PG Student deleted", description: confirmAction.stu.full_name, type: "info" });
      }
      setRows((prev) => prev.filter((r) => r.id !== confirmAction.stu.id));
      setTotalCount((c) => Math.max(0, c - 1));
      setConfirmAction(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Operation failed";
      toast({ title: "Error", description: msg, type: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const columns = useMemo<ColumnDef<PGStudent>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            aria-label="Select all rows"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            aria-label={`Select ${row.original.full_name}`}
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
        accessorKey: "student_id",
        header: "Student ID",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setExpandedId((cur) => (cur === row.original.id ? null : row.original.id))}
            className="font-mono text-xs font-semibold text-[#1e3a5f] dark:text-blue-400 hover:underline"
          >
            {row.original.student_id}
          </button>
        ),
      },
      {
        accessorKey: "registration_number",
        header: "Reg. No.",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.registration_number}</span>,
      },
      { accessorKey: "full_name", header: "Full Name" },
      { accessorKey: "academic_year_label", header: "Academic Year" },
      {
        id: "calculated_academic_year",
        header: "Current Study Year",
        cell: ({ row }) => (
          <span className={row.original.calculated_progression?.review_required ? "font-semibold text-amber-700 dark:text-amber-400" : ""}>
            {row.original.calculated_progression?.display || row.original.academic_year_label}
          </span>
        ),
      },
      { accessorKey: "course_name", header: "Course" },
      { accessorKey: "department_name", header: "Department" },
      { accessorKey: "specialization", header: "Specialization" },
      {
        accessorKey: "admission_status",
        header: "Admission",
        cell: ({ row }) => <StatusBadge status={row.original.admission_status} />,
      },
      {
        accessorKey: "student_status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.student_status} />,
      },
      { accessorKey: "date_of_joining", header: "Joining Date" },
      { accessorKey: "contact_number", header: "Contact" },
      { accessorKey: "email", header: "Email" },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex items-center gap-1 opacity-85 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setViewStudent(row.original)}
              title="View details"
              className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            {canWrite && (
              <Link
                href={`/students/joining?id=${row.original.id}`}
                title="Edit student"
                className="rounded p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60"
              >
                <Edit className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              href={`/students/reports?student_id=${row.original.id}`}
              title="Generate report"
              className="rounded p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
            >
              <FileBarChart className="h-3.5 w-3.5" />
            </Link>
            {canWrite && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "archive", stu: row.original })}
                title="Archive student"
                className="rounded p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/60"
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "delete", stu: row.original })}
                title="Delete permanently"
                className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [page, pageSize, canWrite, canDelete]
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
    setAyFilter("");
    setDeptFilter("");
    setCourseFilter("");
    setStatusFilter("");
    setJoiningFrom("");
    setJoiningTo("");
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 no-print">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search ID, reg. no., name, course..."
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
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={fetchStudents}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Columns */}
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
                        className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px]"
                      >
                        Show All
                      </button>
                      <button
                        type="button"
                        onClick={() => setColumnVisibility(DEFAULT_VISIBLE_COLS)}
                        className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px]"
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

            {/* Export */}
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
                href="/students/joining"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#162d4a] dark:bg-blue-600 dark:hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Student
              </Link>
            )}
          </div>
        </div>

        {/* Filters */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 no-print"
            >
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Academic Year</label>
                  <select
                    value={ayFilter}
                    onChange={(e) => {
                      setAyFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="">All Years</option>
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>{ay.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Course</label>
                  <select
                    value={courseFilter}
                    onChange={(e) => {
                      setCourseFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="">All Courses</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Department</label>
                  <select
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="">All Statuses</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Discontinued">Discontinued</option>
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Table */}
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
                        {flexRender(header.column.columnDef.header, header.getContext())}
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
                      No PG student records match your current search or filters.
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
                                <div><span className="font-semibold text-slate-500">Admission No:</span> {row.original.admission_number}</div>
                                <div><span className="font-semibold text-slate-500">Specialization:</span> {row.original.specialization || "-"}</div>
                                <div><span className="font-semibold text-slate-500">Prev. Qual:</span> {row.original.previous_qualification}</div>
                                <div><span className="font-semibold text-slate-500">Email:</span> {row.original.email}</div>
                                <div className="sm:col-span-2"><span className="font-semibold text-slate-500">Prev. Inst:</span> {row.original.previous_institution}</div>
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

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-4 py-3 text-xs no-print">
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
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
              >
                {[10, 20, 50, 100].map((s) => (
                  <option key={s} value={s}>{s} / page</option>
                ))}
              </select>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-2 font-medium">Page {page} of {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* View Modal */}
      <AnimatePresence>
        {viewStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewStudent(null)}
              className="fixed inset-0 bg-slate-900/50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {viewStudent.student_id} &bull; Reg: {viewStudent.registration_number}
                  </p>
                  <h3 className="text-lg font-bold">{viewStudent.full_name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewStudent(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-slate-500">Course:</span> <strong>{viewStudent.course_name}</strong></div>
                <div><span className="text-slate-500">Department:</span> <strong>{viewStudent.department_name}</strong></div>
                <div><span className="text-slate-500">Academic Year:</span> <strong>{viewStudent.academic_year_label}</strong></div>
                <div><span className="text-slate-500">Current Study Year:</span> <strong>{viewStudent.calculated_progression?.display || "-"}</strong></div>
                <div><span className="text-slate-500">Admission No:</span> <strong className="font-mono">{viewStudent.admission_number}</strong></div>
                <div><span className="text-slate-500">Admission:</span> <StatusBadge status={viewStudent.admission_status} /></div>
                <div><span className="text-slate-500">Status:</span> <StatusBadge status={viewStudent.student_status} /></div>
                <div><span className="text-slate-500">Joining Date:</span> <strong>{viewStudent.date_of_joining}</strong></div>
                <div><span className="text-slate-500">Contact:</span> <strong>{viewStudent.contact_number}</strong></div>
                <div className="col-span-2"><span className="text-slate-500">Previous Qual:</span> {viewStudent.previous_qualification} ({viewStudent.previous_institution})</div>
                <div className="col-span-2"><span className="text-slate-500">Address:</span> {viewStudent.address}</div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = viewStudent.id;
                    setViewStudent(null);
                    router.push(`/students/reports?student_id=${id}`);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
                >
                  Generate Report
                </button>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = viewStudent.id;
                      setViewStudent(null);
                      router.push(`/students/joining?id=${id}`);
                    }}
                    className="rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Edit Record
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.type === "delete" ? "Permanently Delete Student?" : "Archive Student Record?"}
        description={
          confirmAction?.type === "delete"
            ? `Permanently delete ${confirmAction?.stu.full_name} (${confirmAction?.stu.student_id})? This cannot be undone.`
            : `Archive ${confirmAction?.stu.full_name} (${confirmAction?.stu.student_id})?`
        }
        confirmLabel={confirmAction?.type === "delete" ? "Delete Permanently" : "Archive"}
        variant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />

      <ImportModal
        open={importOpen}
        module="students"
        onClose={() => setImportOpen(false)}
        onSuccess={fetchStudents}
      />
    </AppShell>
  );
}
