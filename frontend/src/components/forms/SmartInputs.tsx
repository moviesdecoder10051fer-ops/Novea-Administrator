"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, Eye, EyeOff } from "lucide-react";
import {
  calculateAgeFromDob,
  calculateCalendarDuration,
  normalizeMobileNumber,
  validateEmailAddress,
  validateMobileNumber,
  validatePersonName,
  validateSegmentedDate,
} from "@/lib/validators";

interface BaseFieldProps {
  label: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  htmlFor?: string;
}

export function SmartFieldWrapper({
  label,
  required,
  error,
  hint,
  htmlFor,
  children,
}: BaseFieldProps & { children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="block text-[13.5px] font-semibold text-slate-800 dark:text-slate-200 leading-snug"
      >
        {label}
        {required && (
          <span className="text-red-600 dark:text-red-400 ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

const INPUT_BASE_CLS =
  "w-full h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-[14.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60";

export function SmartTextInput({
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  maxLength,
  disabled,
  readOnly,
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
}) {
  return (
    <SmartFieldWrapper label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={Boolean(error)}
        className={`${INPUT_BASE_CLS} ${error ? "border-red-500 dark:border-red-500" : ""}`}
      />
    </SmartFieldWrapper>
  );
}

export function AlphabetInput({
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  maxLength = 150,
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  id?: string;
}) {
  const inlineErr = error || validatePersonName(value, label);
  return (
    <SmartFieldWrapper label={label} required={required} error={inlineErr} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={Boolean(inlineErr)}
        className={`${INPUT_BASE_CLS} ${inlineErr ? "border-red-500 dark:border-red-500" : ""}`}
      />
    </SmartFieldWrapper>
  );
}

export function NumericInput({
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder,
  maxLength,
  allowDecimal = false,
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  allowDecimal?: boolean;
  id?: string;
}) {
  const handleChange = (raw: string) => {
    const cleaned = allowDecimal ? raw.replace(/[^0-9.]/g, "") : raw.replace(/[^0-9]/g, "");
    onChange(maxLength ? cleaned.slice(0, maxLength) : cleaned);
  };
  return (
    <SmartFieldWrapper label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="text"
        inputMode={allowDecimal ? "decimal" : "numeric"}
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        className={`${INPUT_BASE_CLS} ${error ? "border-red-500 dark:border-red-500" : ""}`}
      />
    </SmartFieldWrapper>
  );
}

export function PhoneInput({
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder = "10-digit mobile or +91...",
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  id?: string;
}) {
  const inlineErr = error || validateMobileNumber(value, label);
  return (
    <SmartFieldWrapper label={label} required={required} error={inlineErr} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onChange(normalizeMobileNumber(value))}
        placeholder={placeholder}
        maxLength={18}
        aria-invalid={Boolean(inlineErr)}
        className={`${INPUT_BASE_CLS} ${inlineErr ? "border-red-500 dark:border-red-500" : ""}`}
      />
    </SmartFieldWrapper>
  );
}

export function EmailInput({
  label,
  value,
  onChange,
  required,
  error,
  hint,
  placeholder = "name@institution.edu",
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  id?: string;
}) {
  const inlineErr = error || validateEmailAddress(value);
  return (
    <SmartFieldWrapper label={label} required={required} error={inlineErr} hint={hint} htmlFor={id}>
      <input
        id={id}
        type="email"
        inputMode="email"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(inlineErr)}
        className={`${INPUT_BASE_CLS} ${inlineErr ? "border-red-500 dark:border-red-500" : ""}`}
      />
    </SmartFieldWrapper>
  );
}

export function SegmentedDateInput({
  label,
  value,
  onChange,
  required,
  allowFuture = false,
  error: externalError,
  id,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  required?: boolean;
  allowFuture?: boolean;
  error?: string | null;
  id?: string;
}) {
  const parseIso = (iso: string): [string, string, string] => {
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return [iso.slice(8, 10), iso.slice(5, 7), iso.slice(0, 4)];
    }
    return ["", "", ""];
  };

  const [dd, setDd] = useState(() => parseIso(value)[0]);
  const [mm, setMm] = useState(() => parseIso(value)[1]);
  const [yyyy, setYyyy] = useState(() => parseIso(value)[2]);
  const [localError, setLocalError] = useState<string | null>(null);

  const ddRef = useRef<HTMLInputElement>(null);
  const mmRef = useRef<HTMLInputElement>(null);
  const yyyyRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [nd, nm, ny] = parseIso(value);
      const t = setTimeout(() => {
        setDd(nd);
        setMm(nm);
        setYyyy(ny);
        setLocalError(null);
      }, 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [value]);

  const commitSegments = (nextD: string, nextM: string, nextY: string) => {
    if (!nextD && !nextM && !nextY) {
      setLocalError(null);
      onChange("");
      return;
    }
    if (nextD.length === 2 && nextM.length === 2 && nextY.length === 4) {
      const res = validateSegmentedDate(nextD, nextM, nextY, { allowFuture, label });
      setLocalError(res.error);
      onChange(res.iso || "");
    } else {
      setLocalError(null);
      if (value) onChange("");
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").trim();
    const dmy = pasted.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
    const ymd = pasted.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
    if (dmy || ymd) {
      e.preventDefault();
      const nd = (dmy ? dmy[1] : ymd![3]).padStart(2, "0");
      const nm = (dmy ? dmy[2] : ymd![2]).padStart(2, "0");
      const ny = dmy ? dmy[3] : ymd![1];
      setDd(nd);
      setMm(nm);
      setYyyy(ny);
      commitSegments(nd, nm, ny);
    }
  };

  const segCls =
    "h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center text-[14.5px] font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";
  const shownError = externalError || localError;

  return (
    <SmartFieldWrapper label={label} required={required} error={shownError} htmlFor={id}>
      <div className="flex items-center gap-1.5 flex-nowrap">
        <input
          id={id}
          ref={ddRef}
          type="text"
          inputMode="numeric"
          placeholder="DD"
          aria-label={`${label} Day`}
          maxLength={2}
          value={dd}
          onPaste={handlePaste}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
            setDd(v);
            commitSegments(v, mm, yyyy);
            if (v.length === 2) mmRef.current?.focus();
          }}
          className={`${segCls} w-[50px] ${shownError ? "border-red-500" : ""}`}
        />
        <span className="text-slate-400 font-bold select-none">/</span>
        <input
          ref={mmRef}
          type="text"
          inputMode="numeric"
          placeholder="MM"
          aria-label={`${label} Month`}
          maxLength={2}
          value={mm}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !mm) ddRef.current?.focus();
          }}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
            setMm(v);
            commitSegments(dd, v, yyyy);
            if (v.length === 2) yyyyRef.current?.focus();
          }}
          className={`${segCls} w-[50px] ${shownError ? "border-red-500" : ""}`}
        />
        <span className="text-slate-400 font-bold select-none">/</span>
        <input
          ref={yyyyRef}
          type="text"
          inputMode="numeric"
          placeholder="YYYY"
          aria-label={`${label} Year`}
          maxLength={4}
          value={yyyy}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !yyyy) mmRef.current?.focus();
          }}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
            setYyyy(v);
            commitSegments(dd, mm, v);
          }}
          className={`${segCls} w-[80px] ${shownError ? "border-red-500" : ""}`}
        />
        <div className="relative">
          <input
            ref={nativeRef}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={value || ""}
            onChange={(e) => {
              const iso = e.target.value;
              if (iso) {
                const [nd, nm, ny] = parseIso(iso);
                setDd(nd);
                setMm(nm);
                setYyyy(ny);
                commitSegments(nd, nm, ny);
              } else {
                setDd("");
                setMm("");
                setYyyy("");
                commitSegments("", "", "");
              }
            }}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => nativeRef.current?.showPicker?.() ?? nativeRef.current?.click()}
            aria-label={`Open calendar for ${label}`}
            className="h-[42px] w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>
      </div>
    </SmartFieldWrapper>
  );
}

export function CalculatedAgeField({ dob }: { dob: string }) {
  const age = calculateAgeFromDob(dob);
  return (
    <SmartFieldWrapper label="Age">
      <div className="flex items-center gap-2">
        <input
          type="text"
          readOnly
          value={age !== null ? String(age) : ""}
          placeholder="—"
          aria-label="Calculated Age"
          className="w-[74px] h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 text-center text-[15px] font-bold text-slate-900 dark:text-slate-100"
        />
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Years</span>
      </div>
    </SmartFieldWrapper>
  );
}

export function CalculatedExperienceField({
  label = "Calculated Experience",
  fromDate,
  toDate,
}: {
  label?: string;
  fromDate?: string;
  toDate?: string;
}) {
  const dur = calculateCalendarDuration(fromDate, toDate);
  return (
    <SmartFieldWrapper label={label}>
      <input
        type="text"
        readOnly
        value={fromDate ? dur.display : "—"}
        aria-label={label}
        className="w-full h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 text-[13.5px] font-semibold text-slate-900 dark:text-slate-100"
      />
    </SmartFieldWrapper>
  );
}

export function AddressInput({
  label,
  value,
  onChange,
  required,
  error,
  placeholder,
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  error?: string | null;
  placeholder?: string;
  id?: string;
}) {
  return (
    <SmartFieldWrapper label={label} required={required} error={error} htmlFor={id}>
      <textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[14.5px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </SmartFieldWrapper>
  );
}

export function MasterDropdown({
  label,
  value,
  onChange,
  options,
  required,
  error,
  placeholder = "Select...",
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  error?: string | null;
  placeholder?: string;
  id?: string;
}) {
  return (
    <SmartFieldWrapper label={label} required={required} error={error} htmlFor={id}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        className={`${INPUT_BASE_CLS} ${error ? "border-red-500 dark:border-red-500" : ""}`}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </SmartFieldWrapper>
  );
}

export function SecureIdentifierInput({
  label,
  value,
  onChange,
  uppercase = false,
  error,
  hint,
  placeholder,
  maxLength,
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  uppercase?: boolean;
  error?: string | null;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  id?: string;
}) {
  const [reveal, setReveal] = useState(false);
  return (
    <SmartFieldWrapper label={label} error={error} hint={hint} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          type={reveal ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(uppercase ? e.target.value.toUpperCase() : e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          className={`${INPUT_BASE_CLS} pr-10 ${error ? "border-red-500" : ""}`}
        />
        <button
          type="button"
          onClick={() => setReveal((r) => !r)}
          aria-label={reveal ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </SmartFieldWrapper>
  );
}
