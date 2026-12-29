"use client";

import React, { useCallback, useEffect, useState } from "react";
import PalettePicker from "@/components/ui/PalettePicker";
import { CATEGORY_LABELS, DEFAULT_PALETTE_ID, PALETTE_MAP, PALETTES } from "@/lib/theme";
import { useTheme } from "next-themes";
import {
  BookOpen,
  Calendar,
  Check,
  DatabaseBackup,
  FileText,
  KeyRound,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Settings as SettingsIcon,
  Sun,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth, useToast, useAppearance } from "@/components/providers/AppProviders";
import type {
  AcademicYear,
  AuditLog,
  BackupMetadata,
  Course,
  Department,
  InstitutionSettings,
  ReportSettings,
  User,
  UserRole,
} from "@/types";

type TabKey = "general" | "calendar" | "master" | "users" | "appearance" | "reports" | "backup";

export default function SettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { theme } = useTheme();
  const { paletteId, setDisplayMode } = useAppearance();
  const isAdmin = user?.role === "admin";

  const [activeTab, setActiveTab] = useState<TabKey>("general");
  const [inst, setInst] = useState<InstitutionSettings | null>(null);
  const [rep, setRep] = useState<ReportSettings | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [newDept, setNewDept] = useState({ name: "", code: "" });
  const [newCourse, setNewCourse] = useState({ name: "", code: "", department: "", duration_years: "3" });
  const [saving, setSaving] = useState(false);

  // New user form
  const [newUser, setNewUser] = useState({
    username: "",
    email: "",
    full_name: "",
    role: "operator" as UserRole,
    can_view_sensitive_declarations: false,
    password: "",
  });

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<BackupMetadata | null>(null);
  const [declTemplates, setDeclTemplates] = useState<Array<{
    form_id: string;
    version: string;
    title: string;
    is_approved: boolean;
    notes: string;
  }>>([]);

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch<{ institution: InstitutionSettings; report: ReportSettings }>("/settings/");
      setInst(res.institution);
      setRep(res.report);
    } catch {
      toast({ title: "Failed to load settings", type: "error" });
    }
  }, [toast]);

  const loadAdminData = useCallback(async () => {
    apiFetch<Department[]>("/departments/").then(setDepartments).catch(() => {});
    apiFetch<Course[]>("/courses/").then(setCourses).catch(() => {});
    apiFetch<AcademicYear[]>("/academic-years/").then(setAcademicYears).catch(() => {});
    if (!isAdmin) return;
    apiFetch<User[]>("/users/").then((d) => setUsers(Array.isArray(d) ? d : (d as { results: User[] }).results || [])).catch(() => {});
    apiFetch<BackupMetadata[]>("/backups/").then((d) => setBackups(Array.isArray(d) ? d : (d as { results: BackupMetadata[] }).results || [])).catch(() => {});
    apiFetch<{ results: AuditLog[] }>("/audit-logs/?page_size=20").then((d) => setAuditLogs(d.results || [])).catch(() => {});
    apiFetch<typeof declTemplates>("/declarations/templates/").then(setDeclTemplates).catch(() => {});
  }, [isAdmin]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadSettings();
      loadAdminData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSettings, loadAdminData]);

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inst || !isAdmin) return;
    setSaving(true);
    try {
      await apiFetch("/settings/", {
        method: "PATCH",
        body: JSON.stringify({ institution: inst }),
      });
      toast({ title: "General settings saved", type: "success" });
    } catch (err) {
      toast({ title: "Save failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const saveReportSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rep || !isAdmin) return;
    setSaving(true);
    try {
      await apiFetch("/settings/", {
        method: "PATCH",
        body: JSON.stringify({ report: rep }),
      });
      toast({ title: "Report settings saved", type: "success" });
    } catch (err) {
      toast({ title: "Save failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/users/", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      toast({ title: "User created", description: newUser.username, type: "success" });
      setNewUser({ username: "", email: "", full_name: "", role: "operator", can_view_sensitive_declarations: false, password: "" });
      loadAdminData();
    } catch (err) {
      toast({ title: "Error creating user", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const toggleUserActive = async (target: User) => {
    try {
      await apiFetch(`/users/${target.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !target.is_active }),
      });
      toast({ title: `User ${target.is_active ? "deactivated" : "activated"}`, type: "info" });
      loadAdminData();
    } catch (err) {
      toast({ title: "Error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !resetPasswordVal) return;
    try {
      await apiFetch(`/users/${resetTarget.id}/reset-password/`, {
        method: "POST",
        body: JSON.stringify({ new_password: resetPasswordVal }),
      });
      toast({ title: "Password updated", description: `Reset for ${resetTarget.username}`, type: "success" });
      setResetTarget(null);
      setResetPasswordVal("");
    } catch (err) {
      toast({ title: "Reset failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleCreateBackup = async () => {
    try {
      await apiFetch("/backups/create-backup/", {
        method: "POST",
        body: JSON.stringify({ notes: "Manual admin backup" }),
      });
      toast({ title: "Backup created successfully", type: "success" });
      loadAdminData();
    } catch (err) {
      toast({ title: "Backup failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreTarget) return;
    try {
      await apiFetch(`/backups/${restoreTarget.id}/restore/`, {
        method: "POST",
        body: JSON.stringify({ confirm: true }),
      });
      toast({ title: "Backup restored", description: restoreTarget.filename, type: "success" });
      setRestoreTarget(null);
      loadAdminData();
    } catch (err) {
      toast({ title: "Restore failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const allTabs: Array<{ key: TabKey; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }> = [
    { key: "general", label: "Institution Details", icon: SettingsIcon },
    { key: "calendar", label: "Academic Calendar", icon: Calendar, adminOnly: true },
    { key: "master", label: "Departments & Courses", icon: BookOpen, adminOnly: true },
    { key: "users", label: "User Management", icon: Users, adminOnly: true },
    { key: "appearance", label: "Appearance", icon: Palette },
    { key: "reports", label: "Report Settings", icon: FileText, adminOnly: true },
    { key: "backup", label: "Backup & Audit", icon: DatabaseBackup, adminOnly: true },
  ];
  const tabs = allTabs.filter((t) => !t.adminOnly || isAdmin);

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#1e3a5f] text-white dark:bg-blue-600"
                    : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* General Settings */}
        {activeTab === "general" && inst && (
          <form
            onSubmit={saveGeneral}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold">Institution & General Settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Institution Name</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={inst.institution_name}
                  onChange={(e) => setInst({ ...inst, institution_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Short Name</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={inst.short_name}
                  onChange={(e) => setInst({ ...inst, short_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Contact Phone</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={inst.phone}
                  onChange={(e) => setInst({ ...inst, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Official Email</label>
                <input
                  type="email"
                  disabled={!isAdmin}
                  value={inst.email}
                  onChange={(e) => setInst({ ...inst, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Date Format</label>
                <select
                  disabled={!isAdmin}
                  value={inst.date_format}
                  onChange={(e) => setInst({ ...inst, date_format: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Time Zone</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={inst.time_zone}
                  onChange={(e) => setInst({ ...inst, time_zone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Address</label>
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={inst.address}
                  onChange={(e) => setInst({ ...inst, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
            </div>
            {isAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Institution Details
                </button>
              </div>
            )}
          </form>
        )}

        {/* Academic Calendar */}
        {activeTab === "calendar" && inst && isAdmin && (
          <form
            onSubmit={saveGeneral}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold">Academic Calendar Settings</h3>
            <p className="text-xs text-slate-500">
              Used by the automatic student academic year progression service.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Academic Year Start Month (1–12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={inst.academic_year_start_month || 6}
                  onChange={(e) => setInst({ ...inst, academic_year_start_month: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Academic Year Start Day (1–28)</label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={inst.academic_year_start_day || 1}
                  onChange={(e) => setInst({ ...inst, academic_year_start_day: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
            </div>
            <div className="pt-2">
              <p className="text-xs font-semibold mb-2">Configured Academic Years</p>
              <div className="flex flex-wrap gap-2">
                {academicYears.map((ay) => (
                  <span key={ay.id} className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium">
                    {ay.label} {ay.is_current ? "(Current)" : ""}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Save Academic Calendar
              </button>
            </div>
          </form>
        )}

        {/* Departments & Courses */}
        {activeTab === "master" && isAdmin && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Departments ({departments.length})</h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Department Name"
                  value={newDept.name}
                  onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Code (e.g. ORTHO)"
                  value={newDept.code}
                  onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newDept.name || !newDept.code) return;
                    try {
                      await apiFetch("/departments/", { method: "POST", body: JSON.stringify(newDept) });
                      toast({ title: "Department added", type: "success" });
                      setNewDept({ name: "", code: "" });
                      loadAdminData();
                    } catch (err) {
                      toast({ title: "Error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
                    }
                  }}
                  className="rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                >
                  Add Department
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {departments.map((d) => (
                  <span key={d.id} className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs">
                    {d.name} ({d.code})
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Courses / Programmes ({courses.length})</h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Course Name"
                  value={newCourse.name}
                  onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Code"
                  value={newCourse.code}
                  onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <select
                  value={newCourse.department}
                  onChange={(e) => setNewCourse({ ...newCourse, department: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                >
                  <option value="">Department...</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={8}
                  placeholder="Years"
                  value={newCourse.duration_years}
                  onChange={(e) => setNewCourse({ ...newCourse, duration_years: e.target.value })}
                  className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newCourse.name || !newCourse.code || !newCourse.department) return;
                    try {
                      await apiFetch("/courses/", {
                        method: "POST",
                        body: JSON.stringify({
                          ...newCourse,
                          department: Number(newCourse.department),
                          duration_years: Number(newCourse.duration_years || 3),
                        }),
                      });
                      toast({ title: "Course added", type: "success" });
                      setNewCourse({ name: "", code: "", department: "", duration_years: "3" });
                      loadAdminData();
                    } catch (err) {
                      toast({ title: "Error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
                    }
                  }}
                  className="rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                >
                  Add Course
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {courses.map((c) => (
                  <span key={c.id} className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs">
                    {c.name} ({c.code}) &bull; {c.duration_years} yrs
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* User Management */}
        {activeTab === "users" && (
          <div className="space-y-5">
            {!isAdmin ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs">
                User management is restricted to Administrators.
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleCreateUser}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <h3 className="text-sm font-semibold">Create Authorized User</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Username"
                      value={newUser.username}
                      onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={newUser.full_name}
                      onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email"
                      value={newUser.email}
                      onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <select
                      value={newUser.role}
                      onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    >
                      <option value="admin">Administrator</option>
                      <option value="operator">Data Entry Operator</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <input
                      type="password"
                      required
                      placeholder="Password (min 8)"
                      value={newUser.password}
                      onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create User
                    </button>
                  </div>
                </form>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-4 py-2.5">Username</th>
                        <th className="px-4 py-2.5">Full Name</th>
                        <th className="px-4 py-2.5">Role</th>
                        <th className="px-4 py-2.5">Declarations</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-2.5 font-mono">{u.username}</td>
                          <td className="px-4 py-2.5">{u.full_name}</td>
                          <td className="px-4 py-2.5">{u.role_display}</td>
                          <td className="px-4 py-2.5">
                            {u.role === "admin" ? (
                              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Full Access</span>
                            ) : u.role === "operator" ? (
                              <div className="flex flex-wrap gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/users/${u.id}/`, {
                                      method: "PATCH",
                                      body: JSON.stringify({
                                        can_view_sensitive_declarations: !u.can_view_sensitive_declarations,
                                      }),
                                    });
                                    toast({ title: "Declaration permission updated", type: "info" });
                                    loadAdminData();
                                  }}
                                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                    u.can_view_sensitive_declarations
                                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                      : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                                  }`}
                                >
                                  {u.can_view_sensitive_declarations ? "Decl: Permitted" : "Decl: Restricted"}
                                </button>
                                {(
                                  [
                                    ["can_admin_recruitment", "HR Admin"],
                                    ["can_screen_applications", "Screen"],
                                    ["can_evaluate_interviews", "Interview"],
                                    ["can_verify_onboarding", "Onboard"],
                                    ["can_convert_applicants", "Convert"],
                                    ["can_view_faculty_reports", "Rpt View"],
                                    ["can_export_faculty_reports", "Rpt Export"],
                                    ["can_print_faculty_reports", "Rpt Print"],
                                    ["can_view_report_sensitive_ids", "Rpt IDs"],
                                    ["can_manage_attendance", "Att Manage"],
                                    ["can_verify_attendance", "Att Verify"],
                                    ["can_verify_nmc_teq", "NMC TEQ"],
                                    ["can_manage_report_templates", "Rpt Tpl"],
                                  ] as const
                                ).map(([flag, label]) => {
                                  const active = Boolean(u[flag]);
                                  return (
                                    <button
                                      key={flag}
                                      type="button"
                                      onClick={async () => {
                                        await apiFetch(`/users/${u.id}/`, {
                                          method: "PATCH",
                                          body: JSON.stringify({ [flag]: !active }),
                                        });
                                        toast({ title: `${label} updated`, type: "info" });
                                        loadAdminData();
                                      }}
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                        active
                                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Denied</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                u.is_active
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                  : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {u.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleUserActive(u)}
                              className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {u.is_active ? "Deactivate" : "Activate"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetTarget(u)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <KeyRound className="h-3 w-3" />
                              Reset Password
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Appearance */}
        {activeTab === "appearance" && (
          <div className="space-y-5">
            {/* Section A: Display Mode */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div>
                <h3 className="text-base font-bold">Display Mode</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Choose Light, Dark, or System appearance. Every colour palette adapts cleanly to all three modes.
                </p>
              </div>
              <div className="vm-modes grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { key: "light", label: "Light Mode", desc: "Bright institutional canvas", icon: Sun },
                  { key: "dark", label: "Dark Mode", desc: "Low-glare themed surfaces", icon: Moon },
                  { key: "system", label: "System Mode", desc: "Follow OS preference", icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.key;
                  return (
                    <button
                      key={opt.key}
                      aria-pressed={active}
                      data-testid={`display-mode-${opt.key}`}
                      type="button"
                      onClick={() => setDisplayMode(opt.key)}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition-all duration-200 bg-white dark:bg-slate-900 ${
                        active
                          ? "border-[#1e3a5f] dark:border-blue-400"
                          : "border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{opt.label}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">{opt.desc}</p>
                        </div>
                      </div>
                      {active && (
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#153e75] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section B: Current Theme Live Preview */}
            {(() => {
              const activeTheme =
                PALETTE_MAP.get(paletteId) || PALETTE_MAP.get(DEFAULT_PALETTE_ID) || PALETTES[0];
              const [pColor, sColor, aColor] = activeTheme.colors;
              return (
                <section
                  data-testid="current-theme-preview"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold">Current Theme</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Live preview of <strong>{activeTheme.name}</strong> ({CATEGORY_LABELS[activeTheme.genre] || activeTheme.genre})
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { label: "Primary", hex: pColor },
                        { label: "Secondary", hex: sColor },
                        { label: "Accent", hex: aColor },
                      ].map((sw) => (
                        <div
                          key={sw.label}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs"
                        >
                          <span
                            className="h-4 w-4 rounded border border-slate-400"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="font-semibold">{sw.label}</span>
                          <code className="text-[11px] opacity-80">{sw.hex}</code>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Miniature Interface Preview */}
                  <div className="rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950">
                    <div
                      className="px-4 py-2 flex items-center justify-between text-white text-xs font-semibold"
                      style={{ backgroundColor: sColor, borderBottom: `3px solid ${aColor}` }}
                    >
                      <span>VMCH · Internal Administration</span>
                      <span
                        className="rounded px-2 py-0.5 text-[11px]"
                        style={{ backgroundColor: pColor }}
                      >
                        Dashboard
                      </span>
                    </div>
                    <div className="p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                          style={{ borderLeft: `4px solid ${pColor}` }}
                        >
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">Employees</p>
                          <p className="text-base font-bold">22</p>
                        </div>
                        <div
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                          style={{ borderLeft: `4px solid ${aColor}` }}
                        >
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">Students</p>
                          <p className="text-base font-bold">22</p>
                        </div>
                        <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value="Sample filter input"
                            aria-label="Sample preview input"
                            className="w-full rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <table className="flex-1 min-w-[200px] text-xs rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
                          <thead>
                            <tr className="bg-slate-100 dark:bg-slate-800">
                              <th className="px-2.5 py-1.5 text-left">ID</th>
                              <th className="px-2.5 py-1.5 text-left">Name</th>
                              <th className="px-2.5 py-1.5 text-left">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td className="px-2.5 py-1.5">EMP-001</td>
                              <td className="px-2.5 py-1.5">Dr. Martin</td>
                              <td className="px-2.5 py-1.5">Active</td>
                            </tr>
                          </tbody>
                        </table>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
                            style={{ backgroundColor: pColor }}
                          >
                            Primary Button
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                          >
                            Secondary
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Section C: Colour Themes Gallery */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <PalettePicker inline />
            </div>
          </div>
        )}

        {/* Report Settings */}
        {activeTab === "reports" && rep && (
          <form
            onSubmit={saveReportSettings}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h3 className="text-sm font-semibold">Printable Report Defaults</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-semibold mb-1">Report Header</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={rep.report_header}
                  onChange={(e) => setRep({ ...rep, report_header: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Report Footer</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={rep.report_footer}
                  onChange={(e) => setRep({ ...rep, report_footer: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Signature Left Label</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={rep.signature_left_label}
                  onChange={(e) => setRep({ ...rep, signature_left_label: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Signature Center Label</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={rep.signature_center_label}
                  onChange={(e) => setRep({ ...rep, signature_center_label: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Signature Right Label</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={rep.signature_right_label}
                  onChange={(e) => setRep({ ...rep, signature_right_label: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Default Orientation</label>
                <select
                  disabled={!isAdmin}
                  value={rep.default_orientation}
                  onChange={(e) => setRep({ ...rep, default_orientation: e.target.value as "portrait" | "landscape" })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="portrait">A4 Portrait</option>
                  <option value="landscape">A4 Landscape</option>
                </select>
              </div>
            </div>
            {isAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Report Settings
                </button>
              </div>
            )}
          </form>
        )}

        {/* Declaration Template Approval (under Report Settings tab) */}
        {activeTab === "reports" && isAdmin && declTemplates.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="text-sm font-semibold">Employee Declaration Template Approval</h3>
            <p className="text-xs text-slate-500">
              Templates default to Draft until institutionally proofread and approved for official final printing.
            </p>
            <div className="space-y-2">
              {declTemplates.map((tpl) => (
                <div key={tpl.form_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs">
                  <div>
                    <p className="font-semibold">{tpl.title} <span className="font-mono text-[11px] text-slate-500">({tpl.version})</span></p>
                    <p className="text-[11px] text-slate-500">{tpl.notes}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/declarations/templates/${tpl.form_id}/approve/`, {
                        method: "POST",
                        body: JSON.stringify({ is_approved: !tpl.is_approved }),
                      });
                      toast({ title: `Template ${tpl.is_approved ? "reverted to Draft" : "approved"}`, type: "info" });
                      loadAdminData();
                    }}
                    className={`rounded-lg px-3 py-1.5 font-semibold ${
                      tpl.is_approved
                        ? "bg-emerald-600 text-white"
                        : "border border-amber-400 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {tpl.is_approved ? "Approved (Click to Revert)" : "Draft (Click to Approve)"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Backup & Audit */}
        {activeTab === "backup" && (
          <div className="space-y-5">
            {!isAdmin ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs">
                Backup, restore, and audit logs are restricted to Administrators.
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold">Database Backups</h3>
                      <p className="text-xs text-slate-500">
                        SHA-256 verified snapshots stored securely on the server.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateBackup}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <DatabaseBackup className="h-3.5 w-3.5" />
                      Create Backup Now
                    </button>
                  </div>

                  {backups.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No backups created yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800">
                          <tr>
                            <th className="px-3 py-2">Filename</th>
                            <th className="px-3 py-2">Size</th>
                            <th className="px-3 py-2">Checksum (SHA-256)</th>
                            <th className="px-3 py-2">Created</th>
                            <th className="px-3 py-2">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {backups.map((b) => (
                            <tr key={b.id}>
                              <td className="px-3 py-2 font-mono">{b.filename}</td>
                              <td className="px-3 py-2">{(b.file_size_bytes / 1024).toFixed(1)} KB</td>
                              <td className="px-3 py-2 font-mono text-[10px]">{b.checksum_sha256.slice(0, 16)}...</td>
                              <td className="px-3 py-2">{new Date(b.created_at).toLocaleString()}</td>
                              <td className="px-3 py-2">
                                <button
                                  type="button"
                                  onClick={() => setRestoreTarget(b)}
                                  className="inline-flex items-center gap-1 rounded border border-amber-300 dark:border-amber-700 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Restore
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Recent Audit Logs */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-semibold">Recent Security Audit Trail</h3>
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">Actor</th>
                          <th className="px-3 py-2">Action</th>
                          <th className="px-3 py-2">Resource</th>
                          <th className="px-3 py-2">Outcome</th>
                          <th className="px-3 py-2">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {auditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="px-3 py-2 font-mono">{log.actor_username}</td>
                            <td className="px-3 py-2">{log.action}</td>
                            <td className="px-3 py-2">{log.resource_type} {log.resource_id}</td>
                            <td className="px-3 py-2">{log.outcome}</td>
                            <td className="px-3 py-2">{new Date(log.created_at).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Password Reset Dialog */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h4 className="text-sm font-bold">Reset Password for {resetTarget.username}</h4>
            <input
              type="password"
              placeholder="New password (min 8 chars)"
              value={resetPasswordVal}
              onChange={(e) => setResetPasswordVal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setResetPasswordVal("");
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPassword}
                className="rounded-lg bg-[#1e3a5f] dark:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Update Password
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Confirm Database Restore"
        description={`Restore snapshot ${restoreTarget?.filename}? SHA-256 checksum will be verified inside an atomic transaction.`}
        confirmLabel="Verify & Restore"
        variant="danger"
        onConfirm={handleRestoreBackup}
        onCancel={() => setRestoreTarget(null)}
      />
    </AppShell>
  );
}
