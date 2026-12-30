"use client";

import React from "react";

export type FieldWidthPreset =
  | "full"
  | "half"
  | "third"
  | "quarter"
  | "fifth"
  | "firstName60"
  | "lastName40"
  | "dob"
  | "age"
  | "small"
  | "emailWide";

const PRESET_SPAN_CLASS: Record<FieldWidthPreset, string> = {
  full: "sm:col-span-12 lg:col-span-60",
  half: "sm:col-span-6 lg:col-span-30",
  third: "sm:col-span-6 lg:col-span-20",
  quarter: "sm:col-span-6 lg:col-span-15",
  fifth: "sm:col-span-4 lg:col-span-12",
  firstName60: "sm:col-span-7 lg:col-span-36",
  lastName40: "sm:col-span-5 lg:col-span-24",
  dob: "sm:col-span-7 lg:col-span-20",
  age: "sm:col-span-5 lg:col-span-10",
  small: "sm:col-span-4 lg:col-span-10",
  emailWide: "sm:col-span-12 lg:col-span-30",
};

export function DynamicFormGrid({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`vm-grid-60 ${className}`}>{children}</div>;
}

export function GridField({
  width = "third",
  children,
  className = "",
}: {
  width?: FieldWidthPreset;
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`${PRESET_SPAN_CLASS[width]} min-w-0 ${className}`}>{children}</div>;
}
