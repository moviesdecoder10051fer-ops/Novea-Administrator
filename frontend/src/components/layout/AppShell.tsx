"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  FileBarChart,
  GraduationCap,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  UserCheck,
  UserPlus,
  Users,
  X,
  ZapOff,
} from "lucide-react";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

interface NavChild {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  children?: NavChild[];
}

const NAV_ITEMS: NavGroup[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
  {
    key: "employees",
    label: "Employee Management",
    icon: Users,
    children: [
      { label: "Employee Entry", href: "/employees/entry", icon: UserPlus },
      { label: "Employee Listing", href: "/employees", icon: Users },
      { label: "Employee Report", href: "/employees/reports", icon: FileBarChart },
    ],
  },
  {
    key: "students",
    label: "PG Student Management",
    icon: GraduationCap,
    children: [
      { label: "PG Student Joining", href: "/students/joining", icon: UserCheck },
      { label: "PG Student Listing", href: "/students", icon: GraduationCap },
      { label: "PG Student Report", href: "/students/reports", icon: FileBarChart },
    ],
  },
  { key: "auto-trigger", label: "Auto Trigger", icon: ZapOff, href: "/auto-trigger" },
  { key: "about", label: "About Us", icon: Info, href: "/about" },
  { key: "settings", label: "Settings", icon: Settings, href: "/settings" },
];

const ROUTE_TITLES: Record<string, { title: string; crumbs: string[] }> = {
  "/dashboard": { title: "Dashboard", crumbs: ["Home", "Dashboard"] },
  "/employees/entry": { title: "Employee Entry", crumbs: ["Home", "Employee Management", "Employee Entry"] },
  "/employees": { title: "Employee Listing", crumbs: ["Home", "Employee Management", "Employee Listing"] },
  "/employees/reports": { title: "Employee Report", crumbs: ["Home", "Employee Management", "Employee Report"] },
  "/students/joining": { title: "PG Student Joining", crumbs: ["Home", "PG Student Management", "PG Student Joining"] },
  "/students": { title: "PG Student Listing", crumbs: ["Home", "PG Student Management", "PG Student Listing"] },
  "/students/reports": { title: "PG Student Report", crumbs: ["Home", "PG Student Management", "PG Student Report"] },
  "/auto-trigger": { title: "Auto Trigger (Disabled)", crumbs: ["Home", "Auto Trigger"] },
  "/about": { title: "About Us", crumbs: ["Home", "About Us"] },
  "/settings": { title: "Settings", crumbs: ["Home", "Settings"] },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, branding, logout } = useAuth();
  const { toast } = useToast();
  const { theme, setTheme, resolvedTheme } = useTheme();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    employees: true,
    students: true,
  });
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
    setNotifOpen(false);
  }, [pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-[#1e3a5f] dark:border-slate-700 dark:border-t-blue-500" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  const routeMeta = ROUTE_TITLES[pathname] || {
    title: "Administration",
    crumbs: ["Home", pathname.replace("/", "")],
  };

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogout = async () => {
    await logout();
    setLogoutConfirmOpen(false);
    toast({ title: "Signed out", description: "Your session has been closed securely.", type: "info" });
    router.replace("/login");
  };

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Institution Brand */}
      <div className="flex h-16 items-center gap-3 px-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f] dark:bg-blue-600 text-white font-bold text-sm">
          <Building2 className="h-5 w-5" />
        </div>
        {(!collapsed || isMobile) && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {branding?.short_name || "VMCH"} Admin
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {branding?.institution_name || "Internal Administration"}
            </p>
          </div>
        )}
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          if (item.href) {
            const active = pathname === item.href;
            return (
              <Link
                key={item.key}
                href={item.href}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[#1e3a5f] text-white dark:bg-blue-600"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </Link>
            );
          }

          const isExpanded = expandedGroups[item.key];
          const hasActiveChild = item.children?.some((c) => pathname === c.href);

          return (
            <div key={item.key} className="space-y-1">
              <button
                type="button"
                onClick={() => (collapsed && !isMobile ? setCollapsed(false) : toggleGroup(item.key))}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  hasActiveChild
                    ? "text-[#1e3a5f] dark:text-blue-400 bg-slate-100/80 dark:bg-slate-800/70"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </span>
                {(!collapsed || isMobile) && (
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isExpanded ? "rotate-0" : "-rotate-90"
                    }`}
                  />
                )}
              </button>

              <AnimatePresence initial={false}>
                {isExpanded && (!collapsed || isMobile) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden pl-4 space-y-0.5"
                  >
                    {item.children?.map((child) => {
                      const ChildIcon = child.icon;
                      const active = pathname === child.href;
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                            active
                              ? "bg-[#1e3a5f] text-white dark:bg-blue-600"
                              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                          }`}
                        >
                          <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{child.label}</span>
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-3 shrink-0">
        <button
          type="button"
          onClick={() => setLogoutConfirmOpen(true)}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors duration-150"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 256 }}
        transition={{ duration: 0.2, ease: "easeInOut" }}
        className="hidden lg:block shrink-0 sticky top-0 h-screen z-30 no-print"
      >
        {sidebarContent(false)}
      </motion.aside>

      {/* Mobile Drawer */}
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
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 h-full w-64"
            >
              {sidebarContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>

            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                {routeMeta.crumbs.map((crumb, idx) => (
                  <React.Fragment key={crumb}>
                    {idx > 0 && <ChevronRight className="h-3 w-3" />}
                    <span className={idx === routeMeta.crumbs.length - 1 ? "font-medium text-slate-700 dark:text-slate-200" : ""}>
                      {crumb}
                    </span>
                  </React.Fragment>
                ))}
              </nav>
              <h1 className="truncate text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                {routeMeta.title}
              </h1>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {mounted && (
              <button
                type="button"
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Toggle theme"
                title="Toggle light/dark mode"
              >
                {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}

            <Link
              href="/settings"
              className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Settings"
              title="Settings"
            >
              <Settings className="h-4 w-4" />
            </Link>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600" />
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-lg z-40"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">System Notifications</p>
                    <div className="mt-2 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                        <p className="font-medium text-slate-800 dark:text-slate-200">Phase 1 Active</p>
                        <p className="mt-0.5">Auto Trigger module is intentionally disabled until Phase 2 approval.</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                        <p className="font-medium text-slate-800 dark:text-slate-200">Role: {user.role_display}</p>
                        <p className="mt-0.5">All API actions are audit-logged and server-verified.</p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1e3a5f] dark:bg-blue-600 text-xs font-semibold text-white">
                  {(user.full_name || user.username).slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden md:block">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                    {user.full_name || user.username}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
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
                    className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-lg z-40"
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
                      Settings & Preferences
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
                      Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Content with smooth transition */}
        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto"
        >
          {children}
        </motion.main>
      </div>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Confirm Sign Out"
        description="Are you sure you want to sign out of the Internal Administration System?"
        confirmLabel="Sign Out"
        variant="danger"
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
}
