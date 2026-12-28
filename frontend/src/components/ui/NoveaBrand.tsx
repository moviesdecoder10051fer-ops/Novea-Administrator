"use client";

import React from "react";

interface NoveaBrandProps {
  className?: string;
  align?: "left" | "right" | "center";
  inverted?: boolean;
}

export function NoveaBrand({ className = "", align = "right", inverted = false }: NoveaBrandProps) {
  const alignClass =
    align === "center"
      ? "items-center text-center"
      : align === "left"
      ? "items-start text-left"
      : "items-end text-right";

  return (
    <div className={`inline-flex flex-col ${alignClass} select-none ${className}`}>
      <div className="inline-flex items-center gap-1.5">
        <span
          className={`inline-flex h-5 w-5 items-center justify-center rounded-[5px] ${
            inverted ? "bg-white/15 border border-white/25" : "bg-[#153e75] dark:bg-blue-600"
          }`}
        >
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" aria-hidden="true">
            <path
              d="M3.5 12.5V3.5L12.5 12.5V3.5"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="12.5" cy="3.5" r="1.3" fill="#38BDF8" />
          </svg>
        </span>
        <span
          className={`text-xs font-extrabold tracking-[0.22em] leading-none ${
            inverted ? "text-white" : "text-[#0f172a] dark:text-slate-100"
          }`}
        >
          NOVEA
        </span>
      </div>
      <span
        className={`mt-0.5 text-[9.5px] leading-none font-medium tracking-wide ${
          inverted ? "text-blue-200/80" : "text-slate-500 dark:text-slate-400"
        }`}
      >
        Developed by Martin
      </span>
    </div>
  );
}
