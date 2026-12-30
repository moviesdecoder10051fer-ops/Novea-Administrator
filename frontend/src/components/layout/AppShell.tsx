"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "framer-motion";
import {
  Briefcase,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileBarChart,
  FileCheck2,
  GraduationCap,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Terminal,
  UserCheck,
  UserPlus,
  Users,
  X,
  ZapOff,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { NoveaBrand } from "@/components/ui/NoveaBrand";

interface NavChild {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  children?: NavChild[];
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  {
    key: "employees",
    label: "Employee Management",
    icon: Users,
    children: [
      { label: "Add Employee", href: "/employees/entry", icon: UserPlus },
      { label: "Manage Employees", href: "/employees", icon: Users },
      { label: "Attendance", href: "/employees/attendance", icon: CalendarCheck },
      { label: "Employee Declarations", href: "/employees/declarations", icon: FileCheck2 },
    ],
  },
  {
    key: "students",
    label: "Student Management",
    icon: GraduationCap,
    children: [
      { label: "Add Student", href: "/students/joining", icon: UserCheck },
      { label: "Manage Students", href: "/students", icon: GraduationCap },
    ],
  },
  {
    key: "hr",
    label: "HR Management",
    icon: Briefcase,
    children: [
      { label: "HR Dashboard", href: "/hr", icon: LayoutDashboard },
      { label: "Job Openings", href: "/hr/jobs", icon: Briefcase },
      { label: "Applications", href: "/hr/applications", icon: Users },
      { label: "Shortlisted Candidates", href: "/hr/applications?status=Shortlisted", icon: UserCheck },
      { label: "Interviews", href: "/hr/interviews", icon: CalendarCheck },
      { label: "Selected Candidates", href: "/hr/applications?status=Selected", icon: FileCheck2 },
      { label: "Onboarding", href: "/hr/onboarding", icon: ClipboardCheck },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    icon: FileBarChart,
    children: [
      { label: "Employee Report", href: "/reports/employees", icon: FileBarChart },
      { label: "Student Report", href: "/reports/students", icon: GraduationCap },
      { label: "Unit-wise Faculty Report", href: "/reports/employees/unit-wise", icon: FileBarChart },
      { label: "NMC Full-Time Faculty Report", href: "/reports/employees/nmc-faculty", icon: FileBarChart },
      { label: "Annexure A", href: "/reports/employees/annexure-a", icon: FileBarChart },
      { label: "HR Report", href: "/reports/hr", icon: Briefcase },
    ],
  },
  { key: "developer", label: "Developer Console", icon: Terminal, href: "/developer" },
  { key: "auto-trigger", label: "Auto Trigger", icon: ZapOff, href: "/auto-trigger" },
  { key: "about", label: "About Us", icon: Info, href: "/about" },
  { key: "settings", label: "Settings", icon: Settings, href: "/settings" },
];

const ROUTE_TITLES: Record<string, { title: string; crumbs: string[] }> = {
  "/dashboard": { title: "Dashboard", crumbs: ["Home", "Dashboard"] },
  "/employees/entry": { title: "Add Employee", crumbs: ["Home", "Employee Management", "Add Employee"] },
  "/employees": { title: "Employee Management", crumbs: ["Home", "Employee Management", "Employee Management"] },
  "/employees/reports": { title: "Employee Report", crumbs: ["Home", "Employee Management", "Employee Report"] },
  "/employees/declarations": { title: "Employee Declarations", crumbs: ["Home", "Employee Management", "Declarations"] },
  "/employees/attendance": { title: "Attendance Management", crumbs: ["Home", "Employee Management", "Attendance"] },
  "/reports": { title: "Reports", crumbs: ["Home", "Reports"] },
  "/reports/employees": { title: "Employee Report", crumbs: ["Home", "Reports", "Employee Report"] },
  "/reports/employees/unit-wise": { title: "Unit-wise Faculty Report", crumbs: ["Home", "Reports", "Unit-wise Faculty Report"] },
  "/reports/employees/nmc-faculty": { title: "NMC Full-Time Faculty Report", crumbs: ["Home", "Reports", "NMC Full-Time Faculty Report"] },
  "/reports/employees/annexure-a": { title: "Annexure A", crumbs: ["Home", "Reports", "Annexure A"] },
  "/reports/students": { title: "Student Report", crumbs: ["Home", "Reports", "Student Report"] },
  "/reports/hr": { title: "HR Report", crumbs: ["Home", "Reports", "HR Report"] },
  "/reports/declarations": { title: "Declaration Reports", crumbs: ["Home", "Reports", "Declaration Reports"] },
  "/reports/history": { title: "Report History", crumbs: ["Home", "Reports", "Report History"] },
  "/students/joining": { title: "Add Student", crumbs: ["Home", "Student Management", "Add Student"] },
  "/students": { title: "Student Management", crumbs: ["Home", "Student Management", "Student Management"] },
  "/students/reports": { title: "Student Report", crumbs: ["Home", "Student Management", "Student Report"] },
  "/hr": { title: "HR Dashboard", crumbs: ["Home", "HR Management", "HR Dashboard"] },
  "/hr/jobs": { title: "Job Openings", crumbs: ["Home", "HR Management", "Job Openings"] },
  "/hr/applications": { title: "Applications", crumbs: ["Home", "HR Management", "Applications"] },
  "/hr/interviews": { title: "Interview Management", crumbs: ["Home", "HR Management", "Interview Management"] },
  "/hr/onboarding": { title: "Onboarding & Conversion", crumbs: ["Home", "HR Management", "Onboarding"] },
  "/hr/reports": { title: "Recruitment Reports", crumbs: ["Home", "HR Management", "Recruitment Reports"] },
  "/developer": { title: "Developer Console", crumbs: ["Home", "Developer Console"] },
  "/auto-trigger": { title: "Auto Trigger (Disabled)", crumbs: ["Home", "Auto Trigger"] },
  "/about": { title: "About Us", crumbs: ["Home", "About Us"] },
  "/settings": { title: "Settings", crumbs: ["Home", "Settings"] },
};

export function AppShell({
  children,
  hideBreadcrumb = false,
  compact = false,
}: {
  children: React.ReactNode;
  hideBreadcrumb?: boolean;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, branding, logout, refreshUser } = useAuth();
  const { toast } = useToast();
  const { setTheme, resolvedTheme } = useTheme();

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [pwdOld, setPwdOld] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [pwdError, setPwdError] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [nowText, setNowText] = useState("");

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setNowText(
        now.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      updateClock();
    });
    const id = setInterval(updateClock, 30000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setMobileOpen(false);
      setProfileOpen(false);
      setOpenDropdown(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#eef4fb] dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-[#153e75] dark:border-slate-700 dark:border-t-blue-500" />
          <p className="text-sm text-slate-600 dark:text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  const routeMeta = ROUTE_TITLES[pathname] || {
    title: "Administration",
    crumbs: ["Home", pathname.replace("/", "")],
  };

  const isReportRoute =
    pathname.startsWith("/reports") ||
    pathname.startsWith("/employees/reports") ||
    pathname.startsWith("/students/reports") ||
    pathname.startsWith("/hr/reports");

  const handleLogout = async () => {
    await logout();
    setLogoutConfirmOpen(false);
    toast({ title: "Signed out", description: "Your session has been closed securely.", type: "info" });
    router.replace("/login");
  };

  return (
    <div
      className={
        isReportRoute
          ? "h-dvh flex flex-col overflow-hidden bg-[#eef4fb] dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          : "min-h-screen flex flex-col bg-[#eef4fb] dark:bg-slate-950 text-slate-900 dark:text-slate-100"
      }
    >
      {/* Top White Institutional Header */}
      <header
        className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs no-print shrink-0"
      >
        <div
          data-testid="app-header"
          className={`max-w-[1600px] mx-auto px-3 sm:px-5 flex items-center justify-between gap-3 ${
            isReportRoute ? "h-[42px]" : "h-16"
          }`}
        >
          {/* Left: Mobile Menu + VMCH Logo + Institution Name */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
              <Image
                src="/vmch-logo.svg"
                alt="VMCH Logo"
                width={isReportRoute ? 28 : 40}
                height={isReportRoute ? 28 : 40}
                unoptimized
                className={`${isReportRoute ? "h-7 w-7" : "h-10 w-10"} shrink-0 object-contain`}
              />
              <div className="min-w-0">
                <p
                  className={`truncate font-bold text-[#153e75] dark:text-blue-400 leading-tight ${
                    isReportRoute ? "text-xs sm:text-sm" : "text-sm sm:text-base"
                  }`}
                >
                  {branding?.institution_name || "VMCH"}
                </p>
                {!isReportRoute && (
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                    Internal Administration &amp; Automation System
                  </p>
                )}
              </div>
            </Link>
          </div>

          {/* Right: Date/Time + NOVEA Branding + Theme + Profile + Logout */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {nowText && (
              <div className="hidden xl:flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <Clock className="h-3.5 w-3.5 text-[#153e75] dark:text-blue-400" />
                <span>{nowText}</span>
              </div>
            )}

            <NoveaBrand className="hidden md:inline-flex" align="right" />

            {mounted && (
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Toggle theme"
                title="Toggle light/dark mode"
              >
                {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#153e75] dark:bg-blue-600 text-xs font-semibold text-white">
                  {(user.full_name || user.username).slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                    {user.username}
                  </p>
                  <p className="text-[10px] font-medium text-[#153e75] dark:text-blue-400 leading-tight">
                    {user.role_display}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-xl z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{user.full_name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                    </div>
                    <Link
                      href="/settings"
                      className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Settings &amp; Preferences
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setLogoutConfirmOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Dark Navy Horizontal Navigation Bar (Desktop) */}
        <nav
          data-testid="app-nav"
          aria-label="Primary horizontal navigation"
          className={`vm-nav hidden lg:block bg-[#0f2d56] dark:bg-slate-950 border-t border-[#1e4b8a] dark:border-slate-800 ${
            isReportRoute ? "h-[34px]" : ""
          }`}
        >
          <div
            className={`max-w-[1600px] mx-auto px-3 sm:px-5 flex items-center gap-1 ${
              isReportRoute ? "h-[33px]" : "h-11"
            }`}
          >
            {NAV_ITEMS.filter((item) => {
              if (item.key === "developer") {
                return Boolean(user.can_manage_developer_masters || user.can_manage_security);
              }
              if (item.key !== "hr") return true;
              return (
                user.role === "admin" ||
                user.can_admin_recruitment ||
                user.can_screen_applications ||
                user.can_evaluate_interviews ||
                user.can_verify_onboarding ||
                user.can_convert_applicants
              );
            }).map((item) => {
              const Icon = item.icon;
              if (item.href) {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 ${
                      isReportRoute ? "py-1" : "py-1.5"
                    } text-xs font-semibold transition-colors duration-150 ${
                      active
                        ? "bg-white text-[#0f2d56] shadow-xs"
                        : "text-blue-100 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              }

              const isGroupActive = item.children?.some((c) => pathname === c.href);
              const isOpen = openDropdown === item.key;

              return (
                <div
                  key={item.key}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(item.key)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    onClick={() => setOpenDropdown((cur) => (cur === item.key ? null : item.key))}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 ${
                      isReportRoute ? "py-1" : "py-1.5"
                    } text-xs font-semibold transition-colors duration-150 ${
                      isGroupActive
                        ? "bg-white text-[#0f2d56] shadow-xs"
                        : "text-blue-100 hover:bg-white/10 hover:text-white"
                    }`}
                    aria-expanded={isOpen}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute left-0 top-full pt-1 z-50"
                      >
                        <div className="w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-xl">
                          {item.children?.map((child) => {
                            const ChildIcon = child.icon;
                            const active = pathname === child.href;
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                                  active
                                    ? "bg-[#153e75] text-white dark:bg-blue-600"
                                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                                <span>{child.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Mobile / Tablet Slide-out Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden no-print">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-900/50"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 h-full w-72 bg-[#0f2d56] text-white flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between px-4 h-16 border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <Image src="/vmch-logo.svg" alt="VMCH" width={32} height={32} unoptimized className="h-8 w-8" />
                  <span className="text-sm font-bold">VMCH Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10"
                  aria-label="Close navigation"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                {NAV_ITEMS.filter((item) => {
                  if (item.key === "developer") {
                    return Boolean(user.can_manage_developer_masters || user.can_manage_security);
                  }
                  if (item.key !== "hr") return true;
                  return (
                    user.role === "admin" ||
                    user.can_admin_recruitment ||
                    user.can_screen_applications ||
                    user.can_evaluate_interviews ||
                    user.can_verify_onboarding ||
                    user.can_convert_applicants
                  );
                }).map((item) => {
                  const Icon = item.icon;
                  if (item.href) {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold ${
                          active ? "bg-white text-[#0f2d56]" : "text-blue-100 hover:bg-white/10"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  }
                  return (
                    <div key={item.key} className="pt-2">
                      <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        {item.label}
                      </p>
                      <div className="space-y-0.5">
                        {item.children?.map((child) => {
                          const ChildIcon = child.icon;
                          const active = pathname === child.href;
                          return (
                            <Link
                              key={child.href}
                              href={child.href}
                              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
                                active ? "bg-white text-[#0f2d56]" : "text-blue-100 hover:bg-white/10"
                              }`}
                            >
                              <ChildIcon className="h-3.5 w-3.5" />
                              <span>{child.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setLogoutConfirmOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Breadcrumb & Page Context Bar */}
      {!hideBreadcrumb && !isReportRoute && (
        <div className="bg-white/80 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-slate-800 no-print">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {routeMeta.crumbs.map((crumb, idx) => (
                <React.Fragment key={crumb}>
                  {idx > 0 && <ChevronRight className="h-3 w-3" />}
                  <span
                    className={
                      idx === routeMeta.crumbs.length - 1
                        ? "font-semibold text-[#153e75] dark:text-blue-400"
                        : ""
                    }
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {routeMeta.title}
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <motion.main
        key={pathname}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className={
          isReportRoute
            ? "flex-1 min-h-0 flex flex-col px-2.5 py-1.5 max-w-[1600px] w-full mx-auto overflow-hidden"
            : compact
            ? "flex-1 px-3 sm:px-4 pt-2 pb-20 max-w-[1600px] w-full mx-auto"
            : "flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto"
        }
      >
        {children}
      </motion.main>

      {!isReportRoute && (
        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 py-2.5 px-4 sm:px-6 no-print">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{branding?.institution_name || "VMCH"} &mdash; Internal Administration &amp; Automation System</span>
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-wider text-slate-700 dark:text-slate-200">NOVEA</span>
              <span className="text-[9.5px] text-slate-400 dark:text-slate-500">Developed by Martin</span>
            </div>
          </div>
        </footer>
      )}

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Confirm Sign Out"
        description="Are you sure you want to sign out of the VMCH Internal Administration System?"
        confirmLabel="Sign Out"
        variant="danger"
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      {user.must_change_password && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Password Change Required
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                For security, you must set a new personal password before continuing.
              </p>
            </div>
            {pwdError && (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {pwdError}
              </div>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwdError("");
                if (pwdNew.length < 8) {
                  setPwdError("New password must be at least 8 characters.");
                  return;
                }
                if (pwdNew !== pwdConfirm) {
                  setPwdError("New passwords do not match.");
                  return;
                }
                setPwdSaving(true);
                try {
                  await apiFetch("/auth/change-password/", {
                    method: "POST",
                    body: JSON.stringify({ old_password: pwdOld, new_password: pwdNew }),
                  });
                  toast({ title: "Password updated", type: "success" });
                  await refreshUser();
                } catch (err) {
                  setPwdError(err instanceof Error ? err.message : "Failed to update password.");
                } finally {
                  setPwdSaving(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Current Temporary Password
                </label>
                <input
                  type="password"
                  required
                  value={pwdOld}
                  onChange={(e) => setPwdOld(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={pwdNew}
                  onChange={(e) => setPwdNew(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={pwdSaving}
                className="w-full rounded-lg bg-[#153e75] hover:bg-[#1e4e8c] text-white py-2 text-xs font-semibold disabled:opacity-50"
              >
                {pwdSaving ? "Updating..." : "Update Password & Continue"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
