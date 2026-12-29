"use client";

import PalettePicker from "@/components/ui/PalettePicker";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Lock, ShieldCheck, User as UserIcon, UserCheck } from "lucide-react";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import { NoveaBrand } from "@/components/ui/NoveaBrand";
import type { User } from "@/types";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { user, branding, setUser } = useAuth();
  const { toast } = useToast();

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showResetInfo, setShowResetInfo] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  useEffect(() => {
    ensureCsrfToken().catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [user, router]);

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const data = await apiFetch<{ user: User }>("/auth/login/", {
        method: "POST",
        body: JSON.stringify(values),
      });
      setUser(data.user);
      toast({
        title: `Welcome, ${data.user.full_name || data.user.username}`,
        description: `Signed in as ${data.user.role_display}`,
        type: "success",
      });
      router.replace("/dashboard");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Unable to sign in. Please try again.";
      setServerError(msg);
    }
  };

  return (
    <div className="vm-login min-h-screen flex flex-col bg-[#0b2242] relative overflow-hidden">
      {/* Full-screen institutional backdrop + overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/campus-backdrop.svg')" }}
      />
      <div
        aria-hidden="true"
        className="vm-wash fixed inset-0 bg-gradient-to-br from-[#081a33]/80 via-[#153e75]/65 to-[#0b2242]/85"
      />

      {/* White Institutional Header */}
      <header className="relative z-10 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Image
              src="/vmch-logo.svg"
              alt="VMCH Emblem"
              width={48}
              height={48}
              unoptimized
              className="h-11 w-11 sm:h-12 sm:w-12 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm sm:text-lg font-bold tracking-tight text-[#153e75]">
                {branding?.institution_name || "VMCH"}
              </h1>
              <p className="truncate text-[11px] sm:text-xs font-medium text-slate-600">
                Internal Administration &amp; Automation System
              </p>
            </div>
          </div>

          <PalettePicker />
          <div className="hidden sm:flex items-center shrink-0">
            <NoveaBrand align="right" />
          </div>
        </div>
      </header>

      {/* Main Content Area: Right-aligned login panel on desktop, centered on mobile */}
      <main className="relative z-10 flex-1 flex items-center justify-center lg:justify-end max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-10">
        {/* Left Institutional Motto (Desktop) */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.3 }}
          className="hidden lg:block flex-1 pr-16 text-white"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3.5 py-1 text-xs font-semibold tracking-wide text-blue-100">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            Authorized Internal Portal
          </span>
          <h2 className="mt-4 text-3xl xl:text-4xl font-bold leading-tight text-white">
            Enter data once.
            <br />
            <span className="text-sky-300">Reuse it everywhere.</span>
          </h2>
          <p className="mt-3 max-w-lg text-sm text-blue-100/85 leading-relaxed">
            Centralized administration for Employee Management, Postgraduate Student Joining, standardized A4 reporting, and secure institutional exports.
          </p>
        </motion.div>

        {/* Right White Login Panel */}
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25 }}
          className="vm-card w-full max-w-[420px] rounded-2xl bg-white border border-slate-200/90 shadow-2xl p-7 sm:p-8 text-slate-900"
        >
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#153e75] text-white shadow-sm">
              <UserCheck className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#153e75]">Administration Login</h2>
            <p className="mt-1 text-xs text-slate-500">
              Sign in with your institutional credentials to continue
            </p>
          </div>

          <AnimatePresence>
            {serverError && (
              <motion.div
                initial={{ opacity: 0, y: -6, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                role="alert"
              >
                {serverError}
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username or Email
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter username or email"
                  suppressHydrationWarning
                  {...register("username")}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#153e75] focus:ring-2 focus:ring-[#153e75]/15 focus:outline-none transition-all"
                />
              </div>
              {errors.username && (
                <p className="mt-1 text-xs text-rose-600">{errors.username.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  suppressHydrationWarning
                  {...register("password")}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#153e75] focus:ring-2 focus:ring-[#153e75]/15 focus:outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>

            <motion.button
              type="submit"
              disabled={isSubmitting}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              className="w-full rounded-lg bg-[#153e75] hover:bg-[#0f2d56] py-2.5 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Signing In...
                </>
              ) : (
                "Sign In"
              )}
            </motion.button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Session Protected
            </span>
            <button
              type="button"
              onClick={() => setShowResetInfo((s) => !s)}
              className="font-medium text-[#153e75] hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <AnimatePresence>
            {showResetInfo && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-3 overflow-hidden rounded-lg bg-slate-100 p-3 text-xs text-slate-600"
              >
                Password resets are handled by your System Administrator in Settings &rarr; User Management. Public self-registration is disabled.
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </main>

      <footer className="relative z-10 py-3 px-4 text-center text-[11px] text-blue-100/80 flex flex-col items-center gap-1">
        <span>
          {branding?.institution_name || "VMCH"} &bull; Internal Administration &amp; Automation System &bull; Version {branding?.app_version || "1.5.0"}
        </span>
        <span className="text-[9.5px] text-blue-200/75">
          NOVEA &bull; Developed by Martin
        </span>
      </footer>
    </div>
  );
}
