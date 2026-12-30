"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import { TableStatusBadge } from "@/components/table/TableStatusBadge";
import { formatDisplayDate } from "@/components/table/tableColumnUtils";
import { ApiError, apiFetch } from "@/lib/api";

export type SecuritySectionKey =
  | "overview"
  | "users"
  | "roles"
  | "module_permissions"
  | "field_permissions"
  | "report_permissions"
  | "approval_permissions"
  | "sessions"
  | "permission_audit"
  | "system_config";

interface ModuleItem {
  key: string;
  label: string;
  group: string;
  actions: string[];
}

interface SecurityRoleDto {
  id: number;
  code: string;
  name: string;
  description: string;
  base_legacy_role: string;
  is_system: boolean;
  is_active: boolean;
  assigned_users_count: number;
}

interface SecurityUserDto {
  id: number;
  username: string;
  email: string;
  full_name: string;
  mobile_number?: string;
  role: string;
  role_display: string;
  security_role?: number | null;
  security_role_name?: string;
  security_role_code?: string;
  linked_employee?: number | null;
  linked_employee_code?: string;
  department_name?: string;
  can_manage_security?: boolean;
  can_manage_developer_masters?: boolean;
  is_active: boolean;
  last_login?: string | null;
  active_sessions_count?: number;
  account_expires_at?: string | null;
  must_change_password?: boolean;
}

interface SessionDto {
  id: number;
  user: number;
  username: string;
  full_name: string;
  role_name: string;
  session_label: string;
  device_info: string;
  ip_address: string;
  login_at: string;
  last_activity_at: string;
  is_revoked: boolean;
}

interface PermAuditDto {
  id: number;
  performed_by_username: string;
  affected_username: string;
  affected_role_name: string;
  module_key: string;
  action: string;
  previous_value: string;
  new_value: string;
  reason: string;
  created_at: string;
}

interface CatalogResponse {
  modules: ModuleItem[];
  sensitive_fields: { entity_type: string; field_key: string; label: string }[];
  approvals: { key: string; label: string; module_key: string; action_key: string }[];
  report_modules: ModuleItem[];
  stats: {
    total_users: number;
    active_users: number;
    total_roles: number;
    active_sessions: number;
    recent_changes: number;
  };
}

interface FieldPermRow {
  entity_type: string;
  field_key: string;
  can_view: boolean;
  can_edit: boolean;
  can_view_full: boolean;
  can_export: boolean;
  can_print: boolean;
  visibility_level: "hidden" | "masked" | "full";
}

interface EmployeeLite {
  id: number;
  employee_id: string;
  full_name: string;
  email?: string;
  contact_number?: string;
  department_name?: string;
}

const MATRIX_ACTIONS = ["view", "add", "edit", "delete", "import", "export", "print", "approve", "verify", "manage"];

export function DeveloperSecurityConsole({ section }: { section: SecuritySectionKey }) {
  const { toast } = useToast();
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [roles, setRoles] = useState<SecurityRoleDto[]>([]);
  const [users, setUsers] = useState<SecurityUserDto[]>([]);
  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [history, setHistory] = useState<PermAuditDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeLite[]>([]);
  const [loading, setLoading] = useState(true);

  // User Management filters & modal
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SecurityUserDto | null>(null);
  const [uForm, setUForm] = useState({
    username: "",
    full_name: "",
    email: "",
    mobile_number: "",
    linked_employee: "",
    department_name: "",
    role: "operator",
    security_role: "",
    password: "",
    must_change_password: true,
    is_active: true,
    can_manage_security: false,
    account_expires_at: "",
  });

  // Role modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [rForm, setRForm] = useState({ code: "", name: "", description: "", base_legacy_role: "operator" });

  // Module & Report & Approval permission matrix state
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [permSearch, setPermSearch] = useState("");
  const [roleMatrix, setRoleMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [initialRoleMatrix, setInitialRoleMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [userOverrides, setUserOverrides] = useState<Record<string, "inherit" | "allow" | "deny">>({});
  const [effectivePerms, setEffectivePerms] = useState<Record<string, Record<string, boolean>>>({});
  const [effectiveReasons, setEffectiveReasons] = useState<Record<string, Record<string, string>>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  // Field permissions
  const [fieldTargetType, setFieldTargetType] = useState<"role" | "user">("role");
  const [fieldTargetId, setFieldTargetId] = useState<string>("");
  const [fieldRows, setFieldRows] = useState<Record<string, FieldPermRow>>({});

  // Department scope
  const [scopeUser, setScopeUser] = useState<SecurityUserDto | null>(null);
  const [scopeMode, setScopeMode] = useState("all");
  const [scopeDepts, setScopeDepts] = useState("");

  // Audit search
  const [auditSearch, setAuditSearch] = useState("");

  const loadCore = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, rolesRes, usersRes] = await Promise.all([
        apiFetch<CatalogResponse>("/security/catalog/"),
        apiFetch<{ results?: SecurityRoleDto[] } | SecurityRoleDto[]>("/security/roles/?page_size=100"),
        apiFetch<{ results?: SecurityUserDto[] } | SecurityUserDto[]>("/users/?page_size=200"),
      ]);
      setCatalog(catRes);
      const rList = Array.isArray(rolesRes) ? rolesRes : rolesRes.results || [];
      setRoles(rList);
      if (!selectedRoleId && rList.length > 0) {
        setSelectedRoleId(String(rList[0].id));
      }
      if (!fieldTargetId && rList.length > 0) {
        setFieldTargetId(String(rList[0].id));
      }
      const uList = Array.isArray(usersRes) ? usersRes : usersRes.results || [];
      setUsers(uList);
    } catch (err) {
      toast({ title: err instanceof ApiError ? err.message : "Failed to load security console", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [toast, selectedRoleId, fieldTargetId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCore();
    }, 0);
    return () => clearTimeout(t);
  }, [loadCore]);

  useEffect(() => {
    if (section === "users") {
      apiFetch<{ results?: EmployeeLite[] } | EmployeeLite[]>("/employees/?page_size=200")
        .then((d) => setEmployees(Array.isArray(d) ? d : d.results || []))
        .catch(() => {});
    } else if (section === "sessions") {
      apiFetch<SessionDto[]>("/security/sessions/").then(setSessions).catch(() => {});
    } else if (section === "permission_audit") {
      apiFetch<PermAuditDto[]>(`/security/permission-history/?search=${encodeURIComponent(auditSearch)}`)
        .then(setHistory)
        .catch(() => {});
    }
  }, [section, auditSearch]);

  // Load role matrix when selectedRoleId changes
  useEffect(() => {
    if (!selectedRoleId) return;
    apiFetch<{ permissions: Record<string, Record<string, boolean>> }>(`/security/role-permissions/${selectedRoleId}/`)
      .then((res) => {
        setRoleMatrix(res.permissions || {});
        setInitialRoleMatrix(JSON.parse(JSON.stringify(res.permissions || {})));
      })
      .catch(() => {});
  }, [selectedRoleId]);

  // Load user overrides & effective permissions when selectedUserId changes
  useEffect(() => {
    if (!selectedUserId) return;
    apiFetch<{
      overrides: Record<string, { effect: "inherit" | "allow" | "deny"; reason: string }>;
      effective: Record<string, Record<string, boolean>>;
      reasons: Record<string, Record<string, string>>;
    }>(`/security/user-overrides/${selectedUserId}/`)
      .then((res) => {
        const flat: Record<string, "inherit" | "allow" | "deny"> = {};
        Object.entries(res.overrides || {}).forEach(([k, v]) => {
          flat[k] = v.effect;
        });
        setUserOverrides(flat);
        setEffectivePerms(res.effective || {});
        setEffectiveReasons(res.reasons || {});
      })
      .catch(() => {});
  }, [selectedUserId]);

  // Load field permissions
  useEffect(() => {
    if (section !== "field_permissions" || !fieldTargetId || !catalog) return;
    const qs = fieldTargetType === "user" ? `user_id=${fieldTargetId}` : `role_id=${fieldTargetId}`;
    apiFetch<FieldPermRow[]>(`/security/field-permissions/?${qs}`)
      .then((list) => {
        const map: Record<string, FieldPermRow> = {};
        catalog.sensitive_fields.forEach((f) => {
          const found = list.find((x) => x.field_key === f.field_key);
          map[f.field_key] = found || {
            entity_type: f.entity_type,
            field_key: f.field_key,
            can_view: true,
            can_edit: true,
            can_view_full: !["aadhaar", "pan", "salary", "form16"].includes(f.field_key),
            can_export: !["aadhaar", "pan", "salary", "form16"].includes(f.field_key),
            can_print: !["aadhaar", "pan", "salary", "form16"].includes(f.field_key),
            visibility_level: ["aadhaar", "pan", "salary", "form16"].includes(f.field_key) ? "masked" : "full",
          };
        });
        setFieldRows(map);
      })
      .catch(() => {});
  }, [section, fieldTargetType, fieldTargetId, catalog]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userSearch.trim()) {
        const q = userSearch.trim().toLowerCase();
        if (
          !u.username.toLowerCase().includes(q) &&
          !u.full_name.toLowerCase().includes(q) &&
          !(u.email || "").toLowerCase().includes(q) &&
          !(u.department_name || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (userRoleFilter && u.security_role_code !== userRoleFilter && u.role !== userRoleFilter) return false;
      if (userStatusFilter === "active" && !u.is_active) return false;
      if (userStatusFilter === "inactive" && u.is_active) return false;
      return true;
    });
  }, [users, userSearch, userRoleFilter, userStatusFilter]);

  const pendingRoleChanges = useMemo(() => {
    const diffs: { module: string; action: string; from: boolean; to: boolean }[] = [];
    Object.entries(roleMatrix).forEach(([mkey, acts]) => {
      Object.entries(acts).forEach(([akey, val]) => {
        const orig = Boolean(initialRoleMatrix[mkey]?.[akey]);
        if (orig !== Boolean(val)) {
          diffs.push({ module: mkey, action: akey, from: orig, to: Boolean(val) });
        }
      });
    });
    return diffs;
  }, [roleMatrix, initialRoleMatrix]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUForm({
      username: "",
      full_name: "",
      email: "",
      mobile_number: "",
      linked_employee: "",
      department_name: "",
      role: "operator",
      security_role: roles.find((r) => r.code === "data_entry_operator")?.id ? String(roles.find((r) => r.code === "data_entry_operator")!.id) : "",
      password: "",
      must_change_password: true,
      is_active: true,
      can_manage_security: false,
      account_expires_at: "",
    });
    setUserModalOpen(true);
  };

  const openEditUser = (u: SecurityUserDto) => {
    setEditingUser(u);
    setUForm({
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      mobile_number: u.mobile_number || "",
      linked_employee: u.linked_employee ? String(u.linked_employee) : "",
      department_name: u.department_name || "",
      role: u.role,
      security_role: u.security_role ? String(u.security_role) : "",
      password: "",
      must_change_password: Boolean(u.must_change_password),
      is_active: u.is_active,
      can_manage_security: Boolean(u.can_manage_security),
      account_expires_at: u.account_expires_at ? u.account_expires_at.slice(0, 10) : "",
    });
    setUserModalOpen(true);
  };

  const saveUserForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: Record<string, unknown> = {
        full_name: uForm.full_name,
        email: uForm.email,
        mobile_number: uForm.mobile_number,
        department_name: uForm.department_name,
        role: uForm.role,
        security_role: uForm.security_role ? Number(uForm.security_role) : null,
        linked_employee: uForm.linked_employee ? Number(uForm.linked_employee) : null,
        must_change_password: uForm.must_change_password,
        is_active: uForm.is_active,
        can_manage_security: uForm.can_manage_security,
        account_expires_at: uForm.account_expires_at ? `${uForm.account_expires_at}T23:59:59Z` : null,
      };
      if (editingUser) {
        await apiFetch(`/users/${editingUser.id}/`, { method: "PATCH", body: JSON.stringify(payload) });
        toast({ title: `Updated ${uForm.username}`, type: "success" });
      } else {
        await apiFetch("/users/", {
          method: "POST",
          body: JSON.stringify({ ...payload, username: uForm.username, password: uForm.password }),
        });
        toast({ title: `Created user ${uForm.username}`, type: "success" });
      }
      setUserModalOpen(false);
      loadCore();
    } catch (err) {
      toast({ title: err instanceof ApiError ? err.message : "Failed to save user", type: "error" });
    }
  };

  const runUserAction = async (u: SecurityUserDto, actionPath: string, label: string) => {
    try {
      await apiFetch(`/users/${u.id}/${actionPath}/`, { method: "POST" });
      toast({ title: `${label}: ${u.username}`, type: "success" });
      loadCore();
    } catch (err) {
      toast({ title: err instanceof ApiError ? err.message : `Failed to ${label}`, type: "error" });
    }
  };

  const saveMatrixPermissions = async () => {
    setSavingPerms(true);
    try {
      if (selectedUserId) {
        const grouped: Record<string, Record<string, "inherit" | "allow" | "deny">> = {};
        Object.entries(userOverrides).forEach(([k, effect]) => {
          const [mkey, akey] = k.split(".");
          grouped[mkey] = grouped[mkey] || {};
          grouped[mkey][akey] = effect;
        });
        await apiFetch(`/security/user-overrides/${selectedUserId}/`, {
          method: "PUT",
          body: JSON.stringify({ overrides: grouped, reason: "Updated via Developer Console" }),
        });
        toast({ title: "Saved user permission overrides", type: "success" });
      } else if (selectedRoleId) {
        await apiFetch(`/security/role-permissions/${selectedRoleId}/`, {
          method: "PUT",
          body: JSON.stringify({ permissions: roleMatrix, reason: "Updated via Developer Console" }),
        });
        setInitialRoleMatrix(JSON.parse(JSON.stringify(roleMatrix)));
        toast({ title: "Saved role permission matrix", type: "success" });
      }
      setPreviewOpen(false);
      loadCore();
    } catch (err) {
      toast({ title: err instanceof ApiError ? err.message : "Failed to save permissions", type: "error" });
    } finally {
      setSavingPerms(false);
    }
  };

  const saveFieldPermissions = async () => {
    try {
      await apiFetch("/security/field-permissions/", {
        method: "PUT",
        body: JSON.stringify({
          ...(fieldTargetType === "user" ? { user_id: Number(fieldTargetId) } : { role_id: Number(fieldTargetId) }),
          fields: Object.values(fieldRows),
        }),
      });
      toast({ title: "Field-level permissions saved", type: "success" });
    } catch (err) {
      toast({ title: err instanceof ApiError ? err.message : "Failed to save field permissions", type: "error" });
    }
  };

  if (loading && !catalog) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading security console...</div>;
  }

  return (
    <div className="space-y-4">
      {section === "overview" && catalog && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "Total Users", value: catalog.stats.total_users },
              { label: "Active Users", value: catalog.stats.active_users },
              { label: "Security Roles", value: catalog.stats.total_roles },
              { label: "Active Sessions", value: catalog.stats.active_sessions },
              { label: "Permission Audits", value: catalog.stats.recent_changes },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
                <p className="mt-1 text-2xl font-bold text-[#153e75] dark:text-blue-400 tabular-nums">{card.value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-xs space-y-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#153e75] dark:text-blue-400" />
              VMCH Security &amp; Access Governance Overview
            </h2>
            <p className="text-slate-600 dark:text-slate-300">
              All user accounts, role templates, 40-module permission matrices, field-level masking, report export restrictions,
              active sessions, and permission audit trails are centrally enforced on the backend via <code className="font-mono">CanManageSecurity</code>.
            </p>
          </div>
        </div>
      )}

      {section === "users" && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users..."
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs w-52"
              />
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.code}>{r.name}</option>
                ))}
              </select>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Deactivated</option>
              </select>
            </div>
            <button
              type="button"
              onClick={openCreateUser}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#102f59] px-3.5 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" /> Add User
            </button>
          </div>

          <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[calc(100vh-280px)]">
            <table className="vmch-table text-left">
              <thead>
                <tr>
                  <th className="text-center">Sl. No.</th>
                  <th>Username</th>
                  <th>Full Name</th>
                  <th>Employee ID</th>
                  <th>Department</th>
                  <th>Role</th>
                  <th className="text-center">Status</th>
                  <th className="text-center">Last Login</th>
                  <th className="text-center">Sessions</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u, idx) => (
                  <tr key={u.id}>
                    <td className="text-center tabular-nums">{idx + 1}</td>
                    <td className="font-mono font-semibold">{u.username}</td>
                    <td>{u.full_name}</td>
                    <td className="text-center tabular-nums">{u.linked_employee_code || "—"}</td>
                    <td>{u.department_name || "—"}</td>
                    <td>{u.security_role_name || u.role_display}</td>
                    <td className="text-center">
                      <TableStatusBadge status={u.is_active ? "Active" : "Disabled"} />
                    </td>
                    <td className="text-center tabular-nums">{u.last_login ? formatDisplayDate(u.last_login) : "—"}</td>
                    <td className="text-center tabular-nums">{u.active_sessions_count ?? 0}</td>
                    <td className="text-center">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openEditUser(u)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setScopeUser(u);
                            apiFetch<{ scope_mode: string; department_ids: number[] }>(`/security/department-scope/${u.id}/`)
                              .then((s) => {
                                setScopeMode(s.scope_mode);
                                setScopeDepts((s.department_ids || []).join(","));
                              })
                              .catch(() => {});
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Scope
                        </button>
                        <button type="button" onClick={() => runUserAction(u, "unlock", "Unlocked")} title="Unlock" className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                          <Unlock className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => runUserAction(u, "revoke-sessions", "Revoked sessions")} title="Revoke Sessions" className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>
                        {u.is_active ? (
                          <button type="button" onClick={() => runUserAction(u, "deactivate", "Deactivated")} title="Deactivate" className="p-1 rounded border border-rose-300 text-rose-600 hover:bg-rose-50">
                            <UserX className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button type="button" onClick={() => runUserAction(u, "reactivate", "Reactivated")} title="Reactivate" className="p-1 rounded border border-emerald-300 text-emerald-600 hover:bg-emerald-50">
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "roles" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Role Templates ({roles.length})</h2>
            <button
              type="button"
              onClick={() => {
                setRForm({ code: "", name: "", description: "", base_legacy_role: "operator" });
                setRoleModalOpen(true);
              }}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] px-3.5 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" /> Create Custom Role
            </button>
          </div>
          <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[520px]">
            <table className="vmch-table text-left">
              <thead>
                <tr>
                  <th>Role Name</th>
                  <th>Code</th>
                  <th>Type</th>
                  <th className="text-center">Users</th>
                  <th className="text-center">Status</th>
                  <th>Description</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.name}</td>
                    <td className="font-mono text-xs">{r.code}</td>
                    <td>{r.is_system ? "Built-in" : "Custom"}</td>
                    <td className="text-center tabular-nums">{r.assigned_users_count}</td>
                    <td className="text-center"><TableStatusBadge status={r.is_active ? "Active" : "Disabled"} /></td>
                    <td className="truncate max-w-xs">{r.description || "—"}</td>
                    <td className="text-center">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/security/roles/${r.id}/duplicate/`, { method: "POST" });
                          toast({ title: `Duplicated ${r.name}`, type: "success" });
                          loadCore();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="w-3 h-3" /> Duplicate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(section === "module_permissions" || section === "report_permissions" || section === "approval_permissions") && catalog && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedRoleId}
                onChange={(e) => {
                  setSelectedRoleId(e.target.value);
                  setSelectedUserId("");
                }}
                aria-label="Select Role"
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {roles.map((r) => (
                  <option key={r.id} value={String(r.id)}>Role: {r.name}</option>
                ))}
              </select>
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  if (!e.target.value) setUserOverrides({});
                }}
                aria-label="Select User Override"
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="">Role Defaults (No User Override)</option>
                {users.map((u) => (
                  <option key={u.id} value={String(u.id)}>User Override: {u.username} ({u.full_name})</option>
                ))}
              </select>
              <input
                type="text"
                value={permSearch}
                onChange={(e) => setPermSearch(e.target.value)}
                placeholder="Search modules..."
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs w-48"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] px-3.5 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Review &amp; Save {pendingRoleChanges.length > 0 && !selectedUserId ? `(${pendingRoleChanges.length})` : ""}
              </button>
            </div>
          </div>

          {section === "approval_permissions" ? (
            <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[540px]">
              <table className="vmch-table text-left">
                <thead>
                  <tr>
                    <th>Approval / Verification Workflow</th>
                    <th>Module</th>
                    <th className="text-center">Action</th>
                    <th className="text-center">Allowed</th>
                  </tr>
                </thead>
                <tbody>
                  {catalog.approvals.map((ap) => {
                    const checked = Boolean(roleMatrix[ap.module_key]?.[ap.action_key]);
                    return (
                      <tr key={ap.key}>
                        <td className="font-semibold">{ap.label}</td>
                        <td className="font-mono text-xs">{ap.module_key}</td>
                        <td className="text-center uppercase text-[11px]">{ap.action_key}</td>
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setRoleMatrix((prev) => ({
                                ...prev,
                                [ap.module_key]: { ...(prev[ap.module_key] || {}), [ap.action_key]: e.target.checked },
                              }));
                            }}
                            className="h-4 w-4 accent-[#153e75]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[calc(100vh-300px)]">
              <table className="vmch-table text-left">
                <thead>
                  <tr>
                    <th className="sticky left-0 z-20 bg-[var(--table-header-background)] min-w-[230px]">Module</th>
                    {MATRIX_ACTIONS.map((act) => (
                      <th key={act} className="text-center capitalize">{act}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(section === "report_permissions" ? catalog.report_modules : catalog.modules)
                    .filter((m) => !permSearch.trim() || m.label.toLowerCase().includes(permSearch.trim().toLowerCase()))
                    .map((mod) => (
                      <tr key={mod.key}>
                        <td className="sticky left-0 z-10 bg-inherit font-semibold">
                          <span>{mod.label}</span>
                          {selectedUserId && (
                            <span className="ml-2 text-[10px] text-slate-400">
                              ({Object.values(effectivePerms[mod.key] || {}).filter(Boolean).length}/{mod.actions.length})
                            </span>
                          )}
                        </td>
                        {MATRIX_ACTIONS.map((act) => {
                          if (!mod.actions.includes(act)) {
                            return <td key={act} className="text-center text-slate-400">—</td>;
                          }
                          if (selectedUserId) {
                            const key = `${mod.key}.${act}`;
                            const ov = userOverrides[key] || "inherit";
                            const eff = Boolean(effectivePerms[mod.key]?.[act]);
                            const reason = effectiveReasons[mod.key]?.[act] || "";
                            return (
                              <td key={act} className="text-center" title={reason}>
                                <select
                                  value={ov}
                                  onChange={(e) =>
                                    setUserOverrides((prev) => ({
                                      ...prev,
                                      [key]: e.target.value as "inherit" | "allow" | "deny",
                                    }))
                                  }
                                  className={`h-7 rounded border px-1 text-[11px] font-semibold ${
                                    ov === "allow"
                                      ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                                      : ov === "deny"
                                      ? "border-rose-400 bg-rose-50 text-rose-800"
                                      : eff
                                      ? "border-slate-300 bg-white text-slate-700"
                                      : "border-slate-200 bg-slate-50 text-slate-500"
                                  }`}
                                >
                                  <option value="inherit">{eff ? "Inherit (✓)" : "Inherit (✕)"}</option>
                                  <option value="allow">Allow</option>
                                  <option value="deny">Deny</option>
                                </select>
                              </td>
                            );
                          }
                          const checked = Boolean(roleMatrix[mod.key]?.[act]);
                          return (
                            <td key={act} className="text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                aria-label={`${mod.label} ${act}`}
                                onChange={(e) => {
                                  setRoleMatrix((prev) => ({
                                    ...prev,
                                    [mod.key]: { ...(prev[mod.key] || {}), [act]: e.target.checked },
                                  }));
                                }}
                                className="h-4 w-4 accent-[#153e75]"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {section === "field_permissions" && catalog && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={fieldTargetType}
                onChange={(e) => {
                  const nextType = e.target.value as "role" | "user";
                  setFieldTargetType(nextType);
                  setFieldTargetId(nextType === "role" ? String(roles[0]?.id || "") : String(users[0]?.id || ""));
                }}
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                <option value="role">By Role</option>
                <option value="user">By User</option>
              </select>
              <select
                value={fieldTargetId}
                onChange={(e) => setFieldTargetId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
              >
                {(fieldTargetType === "role" ? roles : users).map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {"name" in item ? item.name : `${item.username} (${item.full_name})`}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={saveFieldPermissions}
              className="h-9 rounded-lg bg-[#153e75] px-3.5 text-xs font-semibold text-white"
            >
              Save Field Permissions
            </button>
          </div>
          <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[540px]">
            <table className="vmch-table text-left">
              <thead>
                <tr>
                  <th>Field Name</th>
                  <th className="text-center">Visibility Level</th>
                  <th className="text-center">View</th>
                  <th className="text-center">Edit</th>
                  <th className="text-center">View Full</th>
                  <th className="text-center">Export</th>
                  <th className="text-center">Print</th>
                </tr>
              </thead>
              <tbody>
                {catalog.sensitive_fields.map((f) => {
                  const row = fieldRows[f.field_key];
                  if (!row) return null;
                  const updateRow = (patch: Partial<FieldPermRow>) =>
                    setFieldRows((prev) => ({ ...prev, [f.field_key]: { ...prev[f.field_key], ...patch } }));
                  return (
                    <tr key={f.field_key}>
                      <td className="font-semibold">{f.label}</td>
                      <td className="text-center">
                        <select
                          value={row.visibility_level}
                          onChange={(e) => updateRow({ visibility_level: e.target.value as "hidden" | "masked" | "full" })}
                          className="h-7 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                        >
                          <option value="hidden">Hidden</option>
                          <option value="masked">Masked</option>
                          <option value="full">Full access</option>
                        </select>
                      </td>
                      {(["can_view", "can_edit", "can_view_full", "can_export", "can_print"] as const).map((k) => (
                        <td key={k} className="text-center">
                          <input type="checkbox" checked={row[k]} onChange={(e) => updateRow({ [k]: e.target.checked })} className="h-4 w-4 accent-[#153e75]" />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "sessions" && (
        <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[540px]">
          <table className="vmch-table text-left">
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th>Session Ref</th>
                <th>Device / Browser</th>
                <th className="text-center">Login Time</th>
                <th className="text-center">Status</th>
                <th className="text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono font-semibold">{s.username}</td>
                  <td>{s.role_name}</td>
                  <td className="font-mono text-xs">{s.session_label}</td>
                  <td className="truncate max-w-xs">{s.device_info || "—"}</td>
                  <td className="text-center tabular-nums">{formatDisplayDate(s.login_at)}</td>
                  <td className="text-center"><TableStatusBadge status={s.is_revoked ? "Disabled" : "Active"} /></td>
                  <td className="text-center">
                    {!s.is_revoked && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/security/sessions/${s.id}/revoke/`, { method: "POST" });
                          toast({ title: "Session revoked", type: "success" });
                          apiFetch<SessionDto[]>("/security/sessions/").then(setSessions).catch(() => {});
                        }}
                        className="px-2.5 py-1 rounded border border-rose-300 text-rose-600 text-[11px] font-semibold hover:bg-rose-50"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {section === "permission_audit" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search audit history..."
              className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-xs w-64"
            />
            <button
              type="button"
              onClick={() =>
                apiFetch<PermAuditDto[]>(`/security/permission-history/?search=${encodeURIComponent(auditSearch)}`).then(setHistory)
              }
              className="h-9 inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          <div className="rounded-[10px] border border-[var(--table-border-strong)] bg-[var(--table-row-background)] overflow-auto max-h-[540px]">
            <table className="vmch-table text-left">
              <thead>
                <tr>
                  <th className="text-center">Date</th>
                  <th>Performed By</th>
                  <th>Affected User / Role</th>
                  <th>Module</th>
                  <th>Action</th>
                  <th>Previous</th>
                  <th>New</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="text-center tabular-nums">{formatDisplayDate(h.created_at)}</td>
                    <td className="font-mono">{h.performed_by_username || "system"}</td>
                    <td>{h.affected_username || h.affected_role_name || "—"}</td>
                    <td className="font-mono text-xs">{h.module_key || "—"}</td>
                    <td className="font-semibold">{h.action}</td>
                    <td className="text-slate-500">{h.previous_value || "—"}</td>
                    <td>{h.new_value || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "system_config" && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#153e75]" />
            Security Policy &amp; Runtime Protections
          </h2>
          <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
            <li>Session authentication: <code className="font-mono">HttpOnly</code>, <code className="font-mono">SameSite=Lax</code>, CSRF enforced.</li>
            <li>Account lockout: 5 failed attempts triggers 15-minute lockout.</li>
            <li>Last security administrator protection: active and enforced server-side.</li>
            <li>Permission cache TTL: 60s with immediate invalidation on role/user/scope updates.</li>
          </ul>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveUserForm} className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-bold">{editingUser ? `Edit User: ${editingUser.username}` : "Create User"}</h3>
              <button type="button" onClick={() => setUserModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!editingUser && (
                <div>
                  <label className="block font-semibold mb-1">Username *</label>
                  <input required value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input required value={uForm.full_name} onChange={(e) => setUForm({ ...uForm, full_name: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email *</label>
                <input required type="email" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Linked Employee</label>
                <select
                  value={uForm.linked_employee}
                  onChange={(e) => {
                    const emp = employees.find((x) => String(x.id) === e.target.value);
                    setUForm((prev) => ({
                      ...prev,
                      linked_employee: e.target.value,
                      full_name: emp && !prev.full_name ? emp.full_name : prev.full_name,
                      email: emp?.email && !prev.email ? emp.email : prev.email,
                      mobile_number: emp?.contact_number && !prev.mobile_number ? emp.contact_number : prev.mobile_number,
                      department_name: emp?.department_name && !prev.department_name ? emp.department_name : prev.department_name,
                    }));
                  }}
                  className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5"
                >
                  <option value="">None</option>
                  {employees.map((e) => (
                    <option key={e.id} value={String(e.id)}>{e.employee_id} — {e.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Security Role</label>
                <select value={uForm.security_role} onChange={(e) => setUForm({ ...uForm, security_role: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5">
                  {roles.map((r) => <option key={r.id} value={String(r.id)}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Department</label>
                <input value={uForm.department_name} onChange={(e) => setUForm({ ...uForm, department_name: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
              </div>
              {!editingUser && (
                <div>
                  <label className="block font-semibold mb-1">Temporary Password *</label>
                  <input required type="password" minLength={8} value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Account Expiry</label>
                <input type="date" value={uForm.account_expires_at} onChange={(e) => setUForm({ ...uForm, account_expires_at: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5" />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={uForm.is_active} onChange={(e) => setUForm({ ...uForm, is_active: e.target.checked })} /> Active
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={uForm.must_change_password} onChange={(e) => setUForm({ ...uForm, must_change_password: e.target.checked })} /> Force password change
              </label>
              <label className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-semibold">
                <input type="checkbox" checked={uForm.can_manage_security} onChange={(e) => setUForm({ ...uForm, can_manage_security: e.target.checked })} /> Security Admin (can_manage_security)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button type="button" onClick={() => setUserModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#153e75] text-white font-semibold">Save User</button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Role Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiFetch("/security/roles/", { method: "POST", body: JSON.stringify(rForm) });
              toast({ title: `Created role ${rForm.name}`, type: "success" });
              setRoleModalOpen(false);
              loadCore();
            }}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold">Create Custom Role</h3>
            <input required placeholder="Role Name (e.g. Clinical Coordinator)" value={rForm.name} onChange={(e) => setRForm({ ...rForm, name: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 px-2.5" />
            <input required placeholder="Code (e.g. clinical_coordinator)" value={rForm.code} onChange={(e) => setRForm({ ...rForm, code: e.target.value })} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 px-2.5" />
            <textarea placeholder="Description" value={rForm.description} onChange={(e) => setRForm({ ...rForm, description: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 p-2" rows={2} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRoleModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#153e75] text-white font-semibold">Create Role</button>
            </div>
          </form>
        </div>
      )}

      {/* Department Scope Modal */}
      {scopeUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">Data Access Scope: {scopeUser.username}</h3>
            <select value={scopeMode} onChange={(e) => setScopeMode(e.target.value)} className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 px-2.5">
              <option value="all">All Permitted Records</option>
              <option value="departments">Assigned Departments</option>
              <option value="units">Assigned Units</option>
              <option value="own_record">Own Employee Record</option>
              <option value="assigned_recruitment">Assigned Recruitment Applications</option>
              <option value="readonly_assigned">Read-only Assigned Records</option>
            </select>
            <input value={scopeDepts} onChange={(e) => setScopeDepts(e.target.value)} placeholder="Department IDs (comma-separated)" className="w-full h-9 rounded border border-slate-300 dark:border-slate-700 px-2.5" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setScopeUser(null)} className="px-3 py-1.5 rounded border border-slate-300">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  const ids = scopeDepts.split(",").map((x) => Number(x.trim())).filter((n) => !Number.isNaN(n) && n > 0);
                  await apiFetch(`/security/department-scope/${scopeUser.id}/`, {
                    method: "PUT",
                    body: JSON.stringify({ scope_mode: scopeMode, department_ids: ids }),
                  });
                  toast({ title: "Department scope updated", type: "success" });
                  setScopeUser(null);
                }}
                className="px-4 py-1.5 rounded bg-[#153e75] text-white font-semibold"
              >
                Save Scope
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Confirmation / Change Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold flex items-center gap-2"><Shield className="w-4 h-4 text-[#153e75]" /> Confirm Permission Changes</h3>
            {selectedUserId ? (
              <p>Applying individual permission overrides for user ID {selectedUserId}.</p>
            ) : pendingRoleChanges.length === 0 ? (
              <p className="text-slate-500">No changes detected in role matrix.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1 border rounded p-2">
                {pendingRoleChanges.map((c, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="font-mono">{c.module}.{c.action}</span>
                    <span className={c.to ? "text-emerald-700 font-semibold" : "text-rose-700 font-semibold"}>
                      {c.from ? "Allowed" : "Denied"} → {c.to ? "Allowed" : "Denied"}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewOpen(false)} className="px-3 py-1.5 rounded border border-slate-300">Cancel</button>
              <button type="button" disabled={savingPerms} onClick={saveMatrixPermissions} className="px-4 py-1.5 rounded bg-[#153e75] text-white font-semibold">
                {savingPerms ? "Saving..." : "Save Permissions"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
