"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  FileBarChart,
  GraduationCap,
  RefreshCw,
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
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (isRefresh = false) => {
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
  }, [toast]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  const kpis = data
    ? [
        {
          label: "Total Employees",
          value: data.stats.total_employees,
          icon: Users,
          color: "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60",
        },
        {
          label: "Active Employees",
          value: data.stats.active_employees,
          icon: UserCheck,
          color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60",
        },
        {
          label: "Inactive / On Leave",
          value: data.stats.inactive_employees,
          icon: UserMinus,
          color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60",
        },
        {
          label: "Total PG Students",
          value: data.stats.total_pg_students,
          icon: GraduationCap,
          color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60",
        },
        {
          label: `AY ${data.stats.current_academic_year_label} Students`,
          value: data.stats.current_academic_year_students,
          icon: Activity,
          color: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60",
        },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Administrative Overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live statistics from institutional employee and postgraduate student records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Data"}
          </button>
        </div>

        {/* KPI Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 animate-pulse"
              >
                <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-4 h-8 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {kpis.map((kpi, idx) => {
              const Icon = kpi.icon;
              return (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: idx * 0.05 }}
                  whileHover={{ y: -2 }}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs transition-shadow hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {kpi.label}
                    </span>
                    <span className={`rounded-lg p-2 ${kpi.color}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-bold text-slate-900 dark:text-slate-100">
                    <AnimatedCounter value={kpi.value} />
                  </p>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.15 }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Quick Actions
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
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#1e3a5f] hover:text-white dark:hover:bg-blue-600 transition-colors"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </motion.div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Employee Department Distribution */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Employees by Department
            </h3>
            {data && data.employee_department_distribution.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.employee_department_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                No employee department data available yet.
              </div>
            )}
          </div>

          {/* PG Student Course Distribution */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              PG Students by Course
            </h3>
            {data && data.student_course_distribution.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.student_course_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                No PG student course data available yet.
              </div>
            )}
          </div>

          {/* Monthly Joining Trends */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Monthly Joining Trend
            </h3>
            {data && data.monthly_joining.length > 0 ? (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthly_joining}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="employees" stroke="#1e3a5f" fill="#1e3a5f" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="students" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-xs text-slate-400">
                No recent monthly joining records yet.
              </div>
            )}
          </div>
        </div>

        {/* Recent Records & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Recently Added Employees */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Recent Employees</h3>
              <Link href="/employees" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_employees.length > 0 ? (
              <div className="space-y-2.5">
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

          {/* Recently Joined PG Students */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Recent PG Students</h3>
              <Link href="/students" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
                View all
              </Link>
            </div>
            {data && data.recent_students.length > 0 ? (
              <div className="space-y-2.5">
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

          {/* Recent Activity */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h3 className="text-sm font-semibold mb-3">Recent Audit Activity</h3>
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
