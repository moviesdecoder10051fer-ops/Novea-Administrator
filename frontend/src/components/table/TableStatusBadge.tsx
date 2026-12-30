"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Clock, MinusCircle, XCircle } from "lucide-react";

interface TableStatusBadgeProps {
  status: string | null | undefined;
  compact?: boolean;
}

type Variant = "success" | "warning" | "danger" | "info" | "neutral";

function resolveVariant(status: string): Variant {
  const s = status.trim().toLowerCase();
  if (
    [
      "active",
      "working",
      "verified",
      "fulfilled",
      "approved",
      "selected",
      "offer accepted",
      "joining confirmed",
      "converted to employee",
      "present",
      "completed",
    ].includes(s)
  ) {
    return "success";
  }
  if (
    [
      "pending verification",
      "pending",
      "under review",
      "shortlisted",
      "interview scheduled",
      "interview completed",
      "waitlisted",
      "offer issued",
      "document verification",
      "on leave",
      "probation",
    ].includes(s)
  ) {
    return "warning";
  }
  if (
    [
      "rejected",
      "not fulfilled",
      "discontinued",
      "inactive",
      "relieved",
      "retired",
      "withdrawn",
      "absent",
      "locked",
      "disabled",
    ].includes(s)
  ) {
    return s === "inactive" || s === "relieved" || s === "retired" ? "neutral" : "danger";
  }
  if (["submitted", "regular", "permanent", "full-time"].includes(s)) {
    return "info";
  }
  return "neutral";
}

const VARIANT_CLASSES: Record<Variant, string> = {
  success:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
  warning:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  danger:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  info:
    "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
  neutral:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

function VariantIcon({ variant }: { variant: Variant }) {
  if (variant === "success") return <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />;
  if (variant === "warning") return <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />;
  if (variant === "danger") return <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />;
  if (variant === "info") return <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />;
  return <MinusCircle className="w-3 h-3 shrink-0" aria-hidden="true" />;
}

export function TableStatusBadge({ status, compact = true }: TableStatusBadgeProps) {
  const clean = (status || "").trim();
  if (!clean || clean === "—") {
    return <span className="text-[var(--table-muted-text)]">—</span>;
  }
  const variant = resolveVariant(clean);
  return (
    <span
      title={clean}
      className={`inline-flex items-center gap-1 rounded-full border font-medium leading-none whitespace-nowrap max-w-full ${
        compact ? "h-[20px] px-2 text-[11px]" : "h-[24px] px-2.5 text-[12px]"
      } ${VARIANT_CLASSES[variant]}`}
    >
      <VariantIcon variant={variant} />
      <span className="truncate">{clean}</span>
    </span>
  );
}
