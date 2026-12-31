"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import {
  DEFAULT_PALETTE_ID,
  applyPalette,
  getCurrentPaletteId,
  resolveValidPaletteId,
  subscribePalette,
} from "@/lib/theme";
import type { InstitutionSettings, User } from "@/types";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: "success" | "error" | "info";
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  branding: Pick<InstitutionSettings, "institution_name" | "short_name" | "logo_url" | "app_version"> | null;
  refreshUser: () => Promise<void>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  branding: null,
  refreshUser: async () => {},
  setUser: () => {},
  logout: async () => {},
});

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
});

interface AppearanceContextValue {
  paletteId: string;
  setPalette: (id: string) => void;
  setDisplayMode: (mode: string) => void;
}

const AppearanceContext = createContext<AppearanceContextValue>({
  paletteId: DEFAULT_PALETTE_ID,
  setPalette: () => {},
  setDisplayMode: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function useToast() {
  return useContext(ToastContext);
}

export function useAppearance() {
  return useContext(AppearanceContext);
}

function AppearanceProvider({
  user,
  children,
}: {
  user: User | null;
  children: React.ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const paletteId = useSyncExternalStore(
    subscribePalette,
    getCurrentPaletteId,
    () => DEFAULT_PALETTE_ID
  );
  const userTouchedRef = useRef(false);
  const loadedUserIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) {
      if (loadedUserIdRef.current !== null) {
        loadedUserIdRef.current = null;
        userTouchedRef.current = false;
        applyPalette(DEFAULT_PALETTE_ID);
      }
      return;
    }

    if (loadedUserIdRef.current === user.id) return;
    loadedUserIdRef.current = user.id;
    userTouchedRef.current = false;
    let active = true;

    apiFetch<{ column_widths?: { palette?: string; mode?: string } }>("/preferences/ui_appearance/")
      .then((pref) => {
        if (!active || userTouchedRef.current) return;
        const savedPalette = pref?.column_widths?.palette;
        if (savedPalette) {
          applyPalette(savedPalette);
        }
        const savedMode = pref?.column_widths?.mode;
        if (savedMode && ["light", "dark", "system"].includes(savedMode)) {
          setTheme(savedMode);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user, setTheme]);

  const persistAppearance = useCallback(
    (nextPalette: string, nextMode: string) => {
      if (!user) return;
      apiFetch("/preferences/ui_appearance/", {
        method: "PUT",
        body: JSON.stringify({
          column_widths: {
            palette: resolveValidPaletteId(nextPalette),
            mode: ["light", "dark", "system"].includes(nextMode) ? nextMode : "system",
          },
        }),
      }).catch(() => {});
    },
    [user]
  );

  const setPalette = useCallback(
    (id: string) => {
      userTouchedRef.current = true;
      const validId = applyPalette(id);
      persistAppearance(validId, theme || "system");
    },
    [persistAppearance, theme]
  );

  const setDisplayMode = useCallback(
    (mode: string) => {
      userTouchedRef.current = true;
      const validMode = ["light", "dark", "system"].includes(mode) ? mode : "system";
      setTheme(validMode);
      persistAppearance(getCurrentPaletteId(), validMode);
    },
    [persistAppearance, setTheme]
  );

  return (
    <AppearanceContext.Provider value={{ paletteId, setPalette, setDisplayMode }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [branding, setBranding] = useState<AuthContextValue["branding"]>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((item: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...item, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: User }>("/auth/me/");
      setUser(data.user);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => refreshUser());
    apiFetch<NonNullable<AuthContextValue["branding"]>>("/branding/")
      .then(setBranding)
      .catch(() => {});
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout/", { method: "POST" });
    } catch {
      // ignore
    }
    setUser(null);
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange={false}>
      <MotionConfig reducedMotion="user">
        <AuthContext.Provider value={{ user, loading, branding, refreshUser, setUser, logout }}>
          <AppearanceProvider user={user}>
            <ToastContext.Provider value={{ toast }}>
              {children}
            {/* Global Toast Container */}
            <div
              aria-live="polite"
              className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
            >
              <AnimatePresence>
                {toasts.map((t) => (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    className="pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 shadow-lg"
                  >
                    {t.type === "success" && (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    {t.type === "error" && (
                      <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    )}
                    {t.type === "info" && (
                      <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
                      {t.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded"
                      aria-label="Dismiss notification"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            </ToastContext.Provider>
          </AppearanceProvider>
        </AuthContext.Provider>
      </MotionConfig>
    </ThemeProvider>
  );
}
