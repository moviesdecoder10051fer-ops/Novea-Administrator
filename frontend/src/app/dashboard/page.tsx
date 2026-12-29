"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarPlus,
  GraduationCap,
  FileBarChart,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import {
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

  const recentJoinings = data
    ? (data.stats.employees_joined_this_month || 0) + (data.stats.students_joined_this_month || 0)
    : 0;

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
          label: "Inactive Employees",
          value: data.stats.inactive_employees,
          icon: UserMinus,
          border: "border-l-amber-500",
          iconColor: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
        },
        {
          label: "Total Students",
          value: data.stats.total_pg_students,
          icon: GraduationCap,
          border: "border-l-indigo-600",
          iconColor: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60",
        },
        {
          label:
            !data.stats.current_academic_year_label ||
            data.stats.current_academic_year_label === "N/A" ||
            data.stats.current_academic_year_label === "Active Cohort"
              ? "Active Academic Cohort Students"
              : `AY ${data.stats.current_academic_year_label} Students`,
          value: data.stats.current_academic_year_students,
          icon: Activity,
          border: "border-l-violet-600",
          iconColor: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60",
        },
        {
          label: "Recent Joinings (Month)",
          value: recentJoinings,
          icon: CalendarPlus,
          border: "border-l-sky-600",
          iconColor: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60",
        },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Compact Banner with Quick Search */}
        <div className="rounded-xl bg-[#0f2d56] dark:bg-slate-900 border border-[#1e4b8a] dark:border-slate-800 px-5 py-3.5 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight">Administration Dashboard</h2>
            <p className="text-xs text-blue-100/80">Live overview of employees and students</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleQuickSearch} className="flex items-center rounded-lg bg-white/10 border border-white/20 p-1">
              <select
                value={quickTarget}
                onChange={(e) => setQuickTarget(e.target.value as "employees" | "students")}
                aria-label="Search target"
                className="bg-transparent px-2 py-1 text-xs font-medium text-white focus:outline-none"
              >
                <option value="employees" className="text-slate-900">Employees</option>
                <option value="students" className="text-slate-900">Students</option>
              </select>
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Quick search ID or name..."
                className="w-36 sm:w-48 bg-transparent px-2 py-1 text-xs text-white placeholder:text-blue-200/70 focus:outline-none"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Essential KPI Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 border-l-slate-300 bg-white dark:bg-slate-900 p-4 animate-pulse"
              >
                <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-4 h-7 w-12 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {kpis.map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.03 }}
                  whileHover={{ y: -2 }}
                  className={`rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 ${kpi.border} bg-white dark:bg-slate-900 p-3.5 shadow-xs hover:shadow-md transition-shadow`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 leading-snug">
                      {kpi.label}
                    </span>
                    <span className={`rounded-lg p-1.5 ${kpi.iconColor}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
                    <AnimatedCounter value={kpi.value} />
                  </p>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Quick Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {[
            { label: "Add Employee", href: "/employees/entry", icon: UserPlus },
            { label: "Add Student", href: "/students/joining", icon: UserCheck },
            { label: "Employee Management", href: "/employees", icon: Users },
            { label: "Student Management", href: "/students", icon: GraduationCap },
            { label: "Reports", href: "/reports/employees/unit-wise", icon: FileBarChart },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.label}
                href={act.href}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#153e75] hover:text-white dark:hover:bg-blue-600 transition-colors shadow-xs"
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{act.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold mb-3">Employees by Department</h3>
            {data && data.employee_department_distribution.length > 0 ? (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.employee_department_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="var(--vm-primary, #153e75)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400">
                No employee department data available yet.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold mb-3">Students by Course</h3>
            {data && data.student_course_distribution.length > 0 ? (
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.student_course_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="var(--vm-link, #0284c7)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400">
                No student course data available yet.
              </div>
            )}
          </div>
        </div>

        {/* Recent Records & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-semibold">Recent Employees</h3>
              <Link href="/employees" className="text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_employees.length > 0 ? (
              <div className="space-y-2">
                {data.recent_employees.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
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
              <p className="py-6 text-center text-xs text-slate-400">No employees recorded yet.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-semibold">Recent Students</h3>
              <Link href="/students" className="text-xs font-semibold text-[#153e75] dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_students.length > 0 ? (
              <div className="space-y-2">
                {data.recent_students.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 p-2">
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
              <p className="py-6 text-center text-xs text-slate-400">No students recorded yet.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
            <h3 className="text-sm font-semibold mb-2.5">Recent Activity</h3>
            {data && data.recent_activity.length > 0 ? (
              <div className="space-y-2">
                {data.recent_activity.slice(0, 5).map((act) => (
                  <div key={act.id} className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5 last:border-0">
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
              <p className="py-6 text-center text-xs text-slate-400">No recent activity logged.</p>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
