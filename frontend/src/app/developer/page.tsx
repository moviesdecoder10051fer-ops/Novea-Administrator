"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ToggleLeft,
  ToggleRight,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DeveloperUnitsAndTemplatesPanel } from "@/components/developer/DeveloperReportTemplatesPanel";
import { DeveloperSecurityConsole, type SecuritySectionKey } from "@/components/developer/DeveloperSecurityConsole";
import { useAuth, useToast } from "@/components/providers/AppProviders";

type ConsoleSection =
  | { key: SecuritySectionKey; num: string; label: string }
  | { key: "masters"; num: string; label: string };

const CONSOLE_SECTIONS: ConsoleSection[] = [
  { key: "overview", num: "01", label: "Overview" },
  { key: "masters", num: "02", label: "Master Management" },
  { key: "users", num: "03", label: "User Management" },
  { key: "roles", num: "04", label: "Role Management" },
  { key: "module_permissions", num: "05", label: "Module Permissions" },
  { key: "field_permissions", num: "06", label: "Field Permissions" },
  { key: "report_permissions", num: "07", label: "Report Permissions" },
  { key: "approval_permissions", num: "08", label: "Approval Permissions" },
  { key: "sessions", num: "09", label: "Login & Sessions" },
  { key: "permission_audit", num: "10", label: "Permission Audit History" },
  { key: "system_config", num: "11", label: "System Configuration" },
];
import { ApiError, apiFetch } from "@/lib/api";
import type { AcademicYear, Course, Department, Designation, DeveloperConfig, MasterItem } from "@/types";

type MasterTab =
  | { kind: "core"; key: "departments" | "designations" | "courses" | "academic-years"; num: string; label: string }
  | { kind: "item"; key: string; num: string; label: string }
  | { kind: "config"; key: string; num: string; label: string }
  | { kind: "report_templates"; key: "report_templates"; num: string; label: string }
  | { kind: "audit"; key: "audit"; num: string; label: string };

const MASTER_TABS: MasterTab[] = [
  { kind: "core", key: "departments", num: "01", label: "Department" },
  { kind: "core", key: "designations", num: "02", label: "Designation" },
  { kind: "item", key: "qualification", num: "03", label: "Qualification" },
  { kind: "item", key: "specialization", num: "04", label: "Specialization" },
  { kind: "item", key: "employee_category", num: "05", label: "Employee Category" },
  { kind: "item", key: "teaching_category", num: "06", label: "Teaching / Non-Teaching" },
  { kind: "item", key: "employment_type", num: "07", label: "Employment Type" },
  { kind: "item", key: "appointment_type", num: "08", label: "Appointment Type" },
  { kind: "core", key: "courses", num: "09", label: "Course" },
  { kind: "core", key: "academic-years", num: "10", label: "Academic Year" },
  { kind: "item", key: "batch", num: "11", label: "Batch" },
  { kind: "item", key: "university", num: "12", label: "University" },
  { kind: "item", key: "medical_council", num: "13", label: "Medical Council" },
  { kind: "item", key: "registration_type", num: "14", label: "Registration Type" },
  { kind: "item", key: "document_type", num: "15", label: "Document Type" },
  { kind: "item", key: "experience_category", num: "16", label: "Experience Category" },
  { kind: "item", key: "institution", num: "17", label: "Institution" },
  { kind: "item", key: "recruitment_job_category", num: "18", label: "Recruitment Job Category" },
  { kind: "item", key: "interview_type", num: "19", label: "Interview Type" },
  { kind: "item", key: "interview_panel", num: "20", label: "Interview Panel" },
  { kind: "item", key: "language", num: "21", label: "Language Master" },
  { kind: "item", key: "profession", num: "22", label: "Profession Master" },
  { kind: "item", key: "relationship", num: "23", label: "Relationship Master" },
  { kind: "config", key: "recruitment_config", num: "24", label: "Recruitment Configuration" },
  { kind: "config", key: "employee_id_config", num: "22", label: "Employee ID Configuration" },
  { kind: "config", key: "application_id_config", num: "23", label: "Application ID Configuration" },
  { kind: "config", key: "form_field_config", num: "24", label: "Form Field Configuration" },
  { kind: "config", key: "report_config", num: "25", label: "Report Configuration" },
  { kind: "report_templates", key: "report_templates", num: "26", label: "Units & Report Templates" },
  { kind: "audit", key: "audit", num: "AUD", label: "Master Audit History" },
];

interface UnifiedRow {
  id: number;
  code: string;
  name: string;
  description: string;
  display_order: number;
  is_active: boolean;
  extra?: string;
  raw: Record<string, unknown>;
}

interface AuditEntry {
  id: number;
  actor_username: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: string;
  details: Record<string, unknown>;
  created_at: string;
}

export default function DeveloperConsolePage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [activeSection, setActiveSection] = useState<ConsoleSection["key"]>("masters");
  const [activeTab, setActiveTab] = useState<MasterTab>(MASTER_TABS[0]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sortBy, setSortBy] = useState<"order" | "name" | "code">("order");
  const [loading, setLoading] = useState(false);

  const [rows, setRows] = useState<UnifiedRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [configs, setConfigs] = useState<DeveloperConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);

  // Modal state for Add/Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formCode, setFormCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formOrder, setFormOrder] = useState("0");
  const [formActive, setFormActive] = useState(true);
  // Core-specific fields
  const [formDeptId, setFormDeptId] = useState<number | "">("");
  const [formDuration, setFormDuration] = useState("3");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [formIsCurrent, setFormIsCurrent] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.can_manage_developer_masters && !user?.can_manage_security) return;
    setLoading(true);
    try {
      if (activeTab.kind === "core") {
        if (activeTab.key === "departments") {
          const data = await apiFetch<Department[]>("/departments/");
          setDepartments(data);
          setRows(
            data.map((d) => ({
              id: d.id,
              code: d.code,
              name: d.name,
              description: d.description || "",
              display_order: (d as unknown as { display_order?: number }).display_order ?? 0,
              is_active: d.is_active,
              raw: d as unknown as Record<string, unknown>,
            }))
          );
        } else if (activeTab.key === "designations") {
          const data = await apiFetch<Designation[]>("/designations/");
          setRows(
            data.map((d) => ({
              id: d.id,
              code: d.code,
              name: d.title,
              description: (d as unknown as { description?: string }).description || "",
              display_order: (d as unknown as { display_order?: number }).display_order ?? 0,
              is_active: d.is_active,
              raw: d as unknown as Record<string, unknown>,
            }))
          );
        } else if (activeTab.key === "courses") {
          const [data, depts] = await Promise.all([
            apiFetch<Course[]>("/courses/"),
            apiFetch<Department[]>("/departments/"),
          ]);
          setDepartments(depts);
          setRows(
            data.map((c) => ({
              id: c.id,
              code: c.code,
              name: c.name,
              description: (c as unknown as { description?: string }).description || "",
              display_order: (c as unknown as { display_order?: number }).display_order ?? 0,
              is_active: c.is_active,
              extra: `${c.department_name} (${c.duration_years} yrs)`,
              raw: c as unknown as Record<string, unknown>,
            }))
          );
        } else if (activeTab.key === "academic-years") {
          const data = await apiFetch<AcademicYear[]>("/academic-years/");
          setRows(
            data.map((a) => ({
              id: a.id,
              code: a.label,
              name: a.label,
              description: `${a.start_date} to ${a.end_date}`,
              display_order: (a as unknown as { display_order?: number }).display_order ?? 0,
              is_active: a.is_active,
              extra: a.is_current ? "Current AY" : "",
              raw: a as unknown as Record<string, unknown>,
            }))
          );
        }
      } else if (activeTab.kind === "item") {
        const data = await apiFetch<MasterItem[]>(`/master-items/?category=${activeTab.key}`);
        setRows(
          data.map((m) => ({
            id: m.id,
            code: m.code,
            name: m.name,
            description: m.description || "",
            display_order: m.display_order,
            is_active: m.is_active,
            raw: m as unknown as Record<string, unknown>,
          }))
        );
      } else if (activeTab.kind === "config") {
        const data = await apiFetch<DeveloperConfig[]>("/developer-configs/");
        setConfigs(data);
      } else if (activeTab.kind === "audit") {
        const data = await apiFetch<AuditEntry[]>("/master-items/audit-history/");
        setAuditLogs(data);
      }
    } catch (err) {
      toast({
        title: "Failed to load master data",
        description: err instanceof ApiError ? err.message : "Error loading data.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [activeTab, toast, user?.can_manage_developer_masters, user?.can_manage_security]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const filteredRows = useMemo(() => {
    let list = [...rows];
    if (statusFilter === "active") list = list.filter((r) => r.is_active);
    if (statusFilter === "inactive") list = list.filter((r) => !r.is_active);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "code") return a.code.localeCompare(b.code);
      return a.display_order - b.display_order || a.name.localeCompare(b.name);
    });
    return list;
  }, [rows, search, sortBy, statusFilter]);

  if (!user) return null;

  if (!user.can_manage_developer_masters && !user.can_manage_security) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto mt-10 rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            403 &mdash; Developer Console Access Restricted
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            This console requires explicit <code className="font-mono">can_manage_developer_masters</code> authorization.
            Ordinary administrators, operators, HR staff, and viewers cannot modify system masters.
          </p>
        </div>
      </AppShell>
    );
  }

  const openCreateModal = () => {
    setEditingId(null);
    setFormCode("");
    setFormName("");
    setFormDesc("");
    setFormOrder(String(rows.length + 1));
    setFormActive(true);
    setFormDeptId(departments[0]?.id ?? "");
    setFormDuration("3");
    setFormStartDate("");
    setFormEndDate("");
    setFormIsCurrent(false);
    setModalOpen(true);
  };

  const openEditModal = (row: UnifiedRow) => {
    setEditingId(row.id);
    setFormCode(row.code);
    setFormName(row.name);
    setFormDesc(row.description);
    setFormOrder(String(row.display_order));
    setFormActive(row.is_active);
    if (activeTab.key === "courses") {
      setFormDeptId(Number(row.raw.department || ""));
      setFormDuration(String(row.raw.duration_years || 3));
    }
    if (activeTab.key === "academic-years") {
      setFormStartDate(String(row.raw.start_date || ""));
      setFormEndDate(String(row.raw.end_date || ""));
      setFormIsCurrent(Boolean(row.raw.is_current));
    }
    setModalOpen(true);
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let endpoint = "";
      let payload: Record<string, unknown> = {};

      if (activeTab.kind === "core") {
        endpoint = `/${activeTab.key}/`;
        if (activeTab.key === "departments") {
          payload = { code: formCode, name: formName, description: formDesc, display_order: Number(formOrder) || 0, is_active: formActive };
        } else if (activeTab.key === "designations") {
          payload = { code: formCode, title: formName, description: formDesc, display_order: Number(formOrder) || 0, is_active: formActive };
        } else if (activeTab.key === "courses") {
          payload = {
            code: formCode,
            name: formName,
            department: Number(formDeptId),
            duration_years: Number(formDuration) || 3,
            description: formDesc,
            display_order: Number(formOrder) || 0,
            is_active: formActive,
          };
        } else if (activeTab.key === "academic-years") {
          payload = {
            label: formName,
            start_date: formStartDate,
            end_date: formEndDate,
            description: formDesc,
            display_order: Number(formOrder) || 0,
            is_current: formIsCurrent,
            is_active: formActive,
          };
        }
      } else if (activeTab.kind === "item") {
        endpoint = "/master-items/";
        payload = {
          category: activeTab.key,
          code: formCode,
          name: formName,
          description: formDesc,
          display_order: Number(formOrder) || 0,
          is_active: formActive,
        };
      }

      if (editingId) {
        await apiFetch(`${endpoint}${editingId}/`, { method: "PATCH", body: JSON.stringify(payload) });
        toast({ title: "Master record updated", type: "success" });
      } else {
        await apiFetch(endpoint, { method: "POST", body: JSON.stringify(payload) });
        toast({ title: "Master record created", type: "success" });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof ApiError ? err.message : "Validation error",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (row: UnifiedRow) => {
    const base = activeTab.kind === "core" ? `/${activeTab.key}/${row.id}/` : `/master-items/${row.id}/`;
    const action = row.is_active ? "deactivate/" : "activate/";
    try {
      await apiFetch(`${base}${action}`, { method: "POST" });
      toast({ title: row.is_active ? "Master deactivated" : "Master activated", type: "success" });
      await loadData();
    } catch (err) {
      toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Error", type: "error" });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || activeTab.kind !== "item") return;
    const fd = new FormData();
    fd.append("category", activeTab.key);
    fd.append("file", file);
    try {
      const data = await apiFetch<{ created: number; updated: number }>("/master-items/import/", {
        method: "POST",
        body: fd,
      });
      toast({ title: `Imported: ${data.created} created, ${data.updated} updated`, type: "success" });
      await loadData();
    } catch (err) {
      toast({ title: "Import failed", description: err instanceof Error ? err.message : "Error", type: "error" });
    } finally {
      e.target.value = "";
    }
  };

  const currentConfig = activeTab.kind === "config" ? configs.find((c) => c.key === activeTab.key) : undefined;

  const updateConfigValue = async (key: string, nextConfig: Record<string, unknown>) => {
    try {
      await apiFetch(`/developer-configs/${key}/`, {
        method: "PATCH",
        body: JSON.stringify({ config: nextConfig }),
      });
      toast({ title: "Configuration saved", type: "success" });
      await loadData();
    } catch (err) {
      toast({ title: "Failed to save configuration", description: err instanceof ApiError ? err.message : "Error", type: "error" });
    }
  };

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-wrap items-center gap-1.5">
          {CONSOLE_SECTIONS.map((sec) => {
            const isSec = activeSection === sec.key;
            const disabledSec = sec.key !== "masters" && !user.can_manage_security;
            if (disabledSec) return null;
            return (
              <button
                key={sec.key}
                type="button"
                data-testid={`dev-section-${sec.key}`}
                onClick={() => setActiveSection(sec.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  isSec
                    ? "bg-[#153e75] text-white"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="font-mono text-[10px] opacity-75">{sec.num}</span>
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {activeSection !== "masters" ? (
          <DeveloperSecurityConsole section={activeSection} />
        ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Master Selector */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 h-fit">
          <div className="px-2 py-2 border-b border-slate-200 dark:border-slate-800 mb-2">
            <h1 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Developer Console</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Centralized Master Management (25 Masters)</p>
          </div>
          <div className="space-y-0.5 max-h-[70vh] overflow-y-auto pr-1">
            {MASTER_TABS.map((tab) => {
              const isSelected = activeTab.key === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setSearch("");
                  }}
                  className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                    isSelected
                      ? "bg-[#153e75] text-white"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      isSelected ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    {tab.num}
                  </span>
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content */}
        <section className="lg:col-span-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {activeTab.num}. {activeTab.label}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab.kind === "config"
                  ? "System-wide configuration master."
                  : activeTab.kind === "audit"
                  ? "Immutable audit trail of all master changes."
                  : "Referenced records cannot be permanently deleted; deactivate to retire from new selections."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>

              {activeTab.kind === "item" && (
                <>
                  <a
                    href={`/api/v1/master-items/export/?category=${activeTab.key}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </a>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Import
                    <input type="file" accept=".csv,.xlsx" className="hidden" onChange={handleImportFile} />
                  </label>
                </>
              )}

              {activeTab.kind === "report_templates" && <DeveloperUnitsAndTemplatesPanel />}

          {(activeTab.kind === "core" || activeTab.kind === "item") && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#1e4e8c] text-white px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add {activeTab.label}
                </button>
              )}
            </div>
          </div>

          {activeTab.kind === "report_templates" && <DeveloperUnitsAndTemplatesPanel />}

          {(activeTab.kind === "core" || activeTab.kind === "item") && (
            <>
              {/* Search, Filter, Sort */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search ${activeTab.label.toLowerCase()} by code or name...`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive Only</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "order" | "name" | "code")}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                >
                  <option value="order">Sort: Display Order</option>
                  <option value="name">Sort: Name</option>
                  <option value="code">Sort: Code</option>
                </select>
              </div>

              {/* Table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Order</th>
                      <th className="px-3 py-2.5 font-semibold">Code</th>
                      <th className="px-3 py-2.5 font-semibold">Display Name</th>
                      <th className="px-3 py-2.5 font-semibold">Details</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                          No master records found.
                        </td>
                      </tr>
                    ) : (
                      filteredRows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-mono text-slate-500">{r.display_order}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-800 dark:text-slate-200">{r.code}</td>
                          <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">{r.name}</td>
                          <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                            {r.extra ? <span className="font-medium text-blue-600 dark:text-blue-400 mr-2">{r.extra}</span> : null}
                            {r.description || "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                r.is_active
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {r.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(r)}
                              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                                r.is_active
                                  ? "border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-300"
                                  : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300"
                              }`}
                            >
                              {r.is_active ? <ToggleLeft className="h-3 w-3" /> : <ToggleRight className="h-3 w-3" />}
                              {r.is_active ? "Deactivate" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab.kind === "config" && currentConfig && (
            <ConfigEditor
              key={currentConfig.key}
              config={currentConfig}
              onSave={(next) => updateConfigValue(currentConfig.key, next)}
            />
          )}

          {activeTab.kind === "audit" && (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Timestamp</th>
                    <th className="px-3 py-2.5 font-semibold">Actor</th>
                    <th className="px-3 py-2.5 font-semibold">Action</th>
                    <th className="px-3 py-2.5 font-semibold">Resource</th>
                    <th className="px-3 py-2.5 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                        <History className="h-5 w-5 mx-auto mb-1 opacity-50" />
                        No master audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-3 py-2 font-medium">{log.actor_username || "system"}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{log.action}</td>
                        <td className="px-3 py-2">
                          {log.resource_type} #{log.resource_id}
                        </td>
                        <td className="px-3 py-2 text-slate-500 font-mono text-[11px]">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
        )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingId ? `Edit ${activeTab.label}` : `Add ${activeTab.label}`}
            </h3>
            <form onSubmit={handleSaveMaster} className="space-y-3 text-xs">
              {activeTab.key !== "academic-years" && (
                <div>
                  <label className="block font-semibold mb-1">Code *</label>
                  <input
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">
                  {activeTab.key === "academic-years" ? "Academic Year Label (e.g. 2026-2027) *" : "Display Name *"}
                </label>
                <input
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>

              {activeTab.key === "courses" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Department *</label>
                    <select
                      required
                      value={formDeptId}
                      onChange={(e) => setFormDeptId(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Duration (Years)</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={formDuration}
                      onChange={(e) => setFormDuration(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                </div>
              )}

              {activeTab.key === "academic-years" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={formStartDate}
                      onChange={(e) => setFormStartDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">End Date *</label>
                    <input
                      type="date"
                      required
                      value={formEndDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold mb-1">Display Order</label>
                  <input
                    type="number"
                    min={0}
                    value={formOrder}
                    onChange={(e) => setFormOrder(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div className="pt-4 space-y-1">
                  <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formActive}
                      onChange={(e) => setFormActive(e.target.checked)}
                    />
                    Active
                  </label>
                  {activeTab.key === "academic-years" && (
                    <label className="inline-flex items-center gap-2 font-medium cursor-pointer ml-4">
                      <input
                        type="checkbox"
                        checked={formIsCurrent}
                        onChange={(e) => setFormIsCurrent(e.target.checked)}
                      />
                      Current AY
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#153e75] hover:bg-[#1e4e8c] text-white px-4 py-2 font-semibold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </AppShell>
  );
}

function ConfigEditor({
  config,
  onSave,
}: {
  config: DeveloperConfig;
  onSave: (next: Record<string, unknown>) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, unknown>>(config.config || {});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  if (config.key === "form_field_config") {
    const reqFields = Array.isArray(draft.employee_required_fields)
      ? (draft.employee_required_fields as string[])
      : ["full_name", "date_of_birth", "department", "designation", "date_of_joining"];
    const optionalCandidates = Array.isArray(draft.configurable_optional_fields)
      ? (draft.configurable_optional_fields as string[])
      : ["gender", "contact_number", "email", "address", "qualification", "employee_category", "employment_type"];

    const toggleField = (field: string) => {
      const next = reqFields.includes(field)
        ? reqFields.filter((f) => f !== field)
        : [...reqFields, field];
      setDraft({ ...draft, employee_required_fields: next });
    };

    return (
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
          <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
            <Settings2 className="h-4 w-4 text-[#153e75]" />
            Mandatory Employee Creation Fields
          </div>
          <p className="text-slate-500">
            Core identity fields (Employee Name, Date of Birth, Department, Designation, Date of Joining) are always required.
            Toggle optional fields below if your institution requires them at creation time.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            {optionalCandidates.map((field) => (
              <label
                key={field}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={reqFields.includes(field)}
                  onChange={() => toggleField(field)}
                />
                <span className="capitalize font-medium">{field.replace(/_/g, " ")}</span>
              </label>
            ))}
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] text-white px-4 py-2 font-semibold"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save Form Field Configuration"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4">
        {Object.entries(draft).map(([k, v]) => (
          <div key={k}>
            <label className="block font-semibold capitalize mb-1">{k.replace(/_/g, " ")}</label>
            {typeof v === "boolean" ? (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={v}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })}
                />
                <span>{v ? "Enabled" : "Disabled"}</span>
              </label>
            ) : typeof v === "number" ? (
              <input
                type="number"
                value={v}
                onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            ) : (
              <input
                type="text"
                value={String(v ?? "")}
                onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            )}
          </div>
        ))}
      </div>
      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] text-white px-4 py-2 font-semibold"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        {saving ? "Saving..." : "Save Configuration"}
      </button>
    </form>
  );
}
