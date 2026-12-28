"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarPlus,
  FileBarChart,
  GraduationCap,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { DashboardData } from "@/types";

export default function DashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [quickTarget, setQuickTarget] = useState<"employees" | "students">("employees");

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await apiFetch<DashboardData>("/dashboard/");
        setData(res);
      } catch {
        toast({ title: "Failed to load dashboard", description: "Please check your connection.", type: "error" });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      loadDashboard(false);
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    const dest = quickTarget === "employees" ? "/employees" : "/students";
    router.push(q ? `${dest}?search=${encodeURIComponent(q)}` : dest);
  };

  const kpis = data
    ? [
        {
          label: "Total Employees",
          value: data.stats.total_employees,
          icon: Users,
          border: "border-l-[#153e75] dark:border-l-blue-500",
          iconColor: "text-[#153e75] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60",
        },
        {
          label: "Active Employees",
          value: data.stats.active_employees,
          icon: UserCheck,
          border: "border-l-emerald-600",
          iconColor: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60",
        },
        {
          label: "Inactive / On Leave",
          value: data.stats.inactive_employees,
          icon: UserMinus,
          border: "border-l-amber-500",
          iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
        },
        {
          label: "Employees Joined This Month",
          value: data.stats.employees_joined_this_month,
          icon: CalendarPlus,
          border: "border-l-sky-600",
          iconColor: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60",
        },
        {
          label: "Total PG Students",
          value: data.stats.total_pg_students,
          icon: GraduationCap,
          border: "border-l-indigo-600",
          iconColor: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60",
        },
        {
          label: `AY ${data.stats.current_academic_year_label} Students`,
          value: data.stats.current_academic_year_students,
          icon: Activity,
          border: "border-l-violet-600",
          iconColor: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60",
        },
        {
          label: "PG Joined This Month",
          value: data.stats.students_joined_this_month,
          icon: CalendarPlus,
          border: "border-l-teal-600",
          iconColor: "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60",
        },
        {
          label: "Active PG Students",
          value: data.stats.active_pg_students,
          icon: UserCheck,
          border: "border-l-cyan-600",
          iconColor: "text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60",
        },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Dark Blue Module Heading Banner */}
        <div className="rounded-xl bg-[#0f2d56] dark:bg-slate-900 border border-[#1e4b8a] dark:border-slate-800 px-5 py-4 text-white shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">Administration Dashboard</h2>
            <p className="text-xs text-blue-100/85 mt-0.5">
              Vinayaka Missions Medical College and Hospital - Karaikal &bull; Live Database Metrics
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleQuickSearch} className="flex items-center rounded-lg bg-white/10 border border-white/20 p-1">
              <select
                value={quickTarget}
                onChange={(e) => setQuickTarget(e.target.value as "employees" | "students")}
                aria-label="Search target"
                className="bg-transparent px-2 py-1 text-xs font-medium text-white focus:outline-none"
              >
                <option value="employees" className="text-slate-900">Employees</option>
                <option value="students" className="text-slate-900">PG Students</option>
              </select>
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Quick search ID or name..."
                className="w-40 sm:w-48 bg-transparent px-2 py-1 text-xs text-white placeholder:text-blue-200/70 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Run quick search"
                className="rounded-md bg-white text-[#0f2d56] px-2.5 py-1 text-xs font-semibold hover:bg-blue-50 transition-colors"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {/* Compact White KPI Cards with Colored Left Borders */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-slate-300 bg-white dark:bg-slate-900 p-4 animate-pulse"
              >
                <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-4 h-7 w-14 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {kpis.map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.035 }}
                  whileHover={{ y: -2 }}
                  className={`rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 ${kpi.border} bg-white dark:bg-slate-900 p-4 shadow-xs hover:shadow-md transition-shadow`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {kpi.label}
                    </span>
                    <span className={`rounded-lg p-2 ${kpi.iconColor}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
                    <AnimatedCounter value={kpi.value} />
                  </p>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Quick Administrative Actions */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.12 }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs"
        >
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Quick Administrative Actions
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: "Add Employee", href: "/employees/entry", icon: UserPlus },
              { label: "Add PG Student", href: "/students/joining", icon: UserCheck },
              { label: "View Employees", href: "/employees", icon: Users },
              { label: "View PG Students", href: "/students", icon: GraduationCap },
              { label: "Employee Report", href: "/employees/reports", icon: FileBarChart },
              { label: "PG Student Report", href: "/students/reports", icon: FileBarChart },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.href}
                  href={act.href}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#153e75] hover:text-white dark:hover:bg-blue-600 transition-colors"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </motion.div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Employees by Department
            </h3>
            {data && data.employee_department_distribution.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.employee_department_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#153e75" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No employee department data available yet.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              PG Students by Course
            </h3>
            {data && data.student_course_distribution.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.student_course_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0284c7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No PG student course data available yet.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Monthly Joining Trends
            </h3>
            {data && data.monthly_joining.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthly_joining}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="employees" stroke="#153e75" fill="#153e75" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="students" stroke="#0284c7" fill="#0284c7" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                No recent monthly joining records yet.
              </div>
            )}
          </div>
        </div>

        {/* Recent Records & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Recent Employees</h3>
              <Link href="/employees" className="text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_employees.length > 0 ? (
              <div className="space-y-2">
                {data.recent_employees.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{e.full_name}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {e.employee_id} &bull; {e.department__name}
                      </p>
                    </div>
                    <StatusBadge status={e.employment_status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">No employees recorded yet.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Recent PG Students</h3>
              <Link href="/students" className="text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_students.length > 0 ? (
              <div className="space-y-2">
                {data.recent_students.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{s.full_name}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {s.registration_number} &bull; {s.course__name}
                      </p>
                    </div>
                    <StatusBadge status={s.student_status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">No PG students recorded yet.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold mb-3">Recent Authorized Activity</h3>
            {data && data.recent_activity.length > 0 ? (
              <div className="space-y-2">
                {data.recent_activity.map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                        {act.action.replace(/_/g, " ")}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        by {act.actor_username} &bull; {act.resource_type} {act.resource_id}
                      </p>
                    </div>
                    <span className="text-[10px] font-medium text-slate-400 shrink-0">
                      {new Date(act.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">No recent activity logged.</p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
