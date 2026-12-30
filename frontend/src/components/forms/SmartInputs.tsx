"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, Eye, EyeOff } from "lucide-react";
import {
  calculateAgeFromDob,
  calculateCalendarDuration,
  normalizeMobileNumber,
  stripDuplicateTitle,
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
  alignTop?: boolean;
}

export function SmartFieldWrapper({
  label,
  required,
  error,
  hint,
  htmlFor,
  alignTop = false,
  children,
}: BaseFieldProps & { children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div
        className={`flex flex-col sm:flex-row ${
          alignTop ? "sm:items-start" : "sm:items-center"
        } gap-1 sm:gap-1.5`}
      >
        <label
          htmlFor={htmlFor}
          className={`shrink-0 text-[13px] font-semibold text-slate-800 dark:text-slate-200 leading-tight whitespace-nowrap ${
            alignTop ? "sm:pt-2" : ""
          }`}
        >
          {label}
          {required && (
            <span className="text-red-600 dark:text-red-400 ml-0.5" aria-hidden="true">
              *
            </span>
          )}
          <span className="ml-1 text-slate-500 dark:text-slate-400 font-normal" aria-hidden="true">
            -
          </span>
        </label>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
      {error && (
        <p role="alert" className="mt-0.5 text-[11.5px] font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {!error && hint && (
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
      )}
    </div>
  );
}

const INPUT_BASE_CLS =
  "w-full h-[35px] rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60";

export const DEFAULT_TITLES = ["None", "Mr.", "Mrs.", "Ms.", "Dr.", "Prof.", "Prof. Dr."];

export function TitleFirstNameInput({
  title,
  firstName,
  onTitleChange,
  onFirstNameChange,
  titleOptions = DEFAULT_TITLES,
  required = true,
  id = "emp-first-name",
}: {
  title: string;
  firstName: string;
  onTitleChange: (val: string) => void;
  onFirstNameChange: (val: string) => void;
  titleOptions?: string[];
  required?: boolean;
  id?: string;
}) {
  const cleanTitle = title || "None";
  const nameErr = validatePersonName(firstName, "First name");
  const dupTitleErr =
    cleanTitle !== "None" &&
    firstName.trim().toLowerCase().startsWith(cleanTitle.toLowerCase() + " ")
      ? `Title "${cleanTitle}" is already selected in the Title dropdown.`
      : null;
  const shownErr = nameErr || dupTitleErr;

  return (
    <SmartFieldWrapper label="First Name" required={required} error={shownErr} htmlFor={id}>
      <div
        className={`flex items-center h-[35px] rounded-[6px] border bg-white dark:bg-slate-900 focus-within:ring-2 focus-within:ring-blue-500 overflow-hidden ${
          shownErr
            ? "border-red-500 dark:border-red-500"
            : "border-slate-300 dark:border-slate-700"
        }`}
      >
        <select
          aria-label="Title"
          data-testid="title-select"
          value={cleanTitle}
          onChange={(e) => {
            const nextTitle = e.target.value === "None" ? "" : e.target.value;
            onTitleChange(nextTitle);
            if (nextTitle) {
              const stripped = stripDuplicateTitle(nextTitle, firstName);
              if (stripped !== firstName) onFirstNameChange(stripped);
            }
          }}
          className="h-full w-[82px] shrink-0 bg-slate-50 dark:bg-slate-800 px-1.5 text-[13.5px] font-medium text-slate-900 dark:text-slate-100 border-r border-slate-300 dark:border-slate-700 focus:outline-none rounded-l-[5px]"
        >
          {titleOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <input
          id={id}
          type="text"
          aria-label="First Name"
          value={firstName}
          onChange={(e) => {
            const v = e.target.value;
            const cleaned = cleanTitle !== "None" ? stripDuplicateTitle(cleanTitle, v) : v;
            onFirstNameChange(cleaned);
          }}
          placeholder="First Name (English / Tamil)"
          maxLength={100}
          aria-invalid={Boolean(shownErr)}
          className="flex-1 min-w-0 h-full bg-transparent px-2.5 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none rounded-r-[5px]"
        />
      </div>
    </SmartFieldWrapper>
  );
}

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
  placeholder = "10-digit mobile",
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
  disabled = false,
  error: externalError,
  id,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  required?: boolean;
  allowFuture?: boolean;
  disabled?: boolean;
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
    if (!value) {
      const t = setTimeout(() => {
        setDd("");
        setMm("");
        setYyyy("");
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
    "h-[35px] rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center text-[14px] font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500";
  const shownError = externalError || localError;

  return (
    <SmartFieldWrapper label={label} required={required} error={shownError} htmlFor={id}>
      <div className="flex items-center gap-1 flex-nowrap">
        <input
          id={id}
          ref={ddRef}
          type="text"
          inputMode="numeric"
          placeholder="DD"
          aria-label={`${label} Day`}
          maxLength={2}
          disabled={disabled}
          value={dd}
          onPaste={handlePaste}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
            setDd(v);
            commitSegments(v, mm, yyyy);
            if (v.length === 2) mmRef.current?.focus();
          }}
          className={`${segCls} w-[44px] ${shownError ? "border-red-500" : ""}`}
        />
        <span className="text-slate-400 font-bold select-none">/</span>
        <input
          ref={mmRef}
          type="text"
          inputMode="numeric"
          placeholder="MM"
          aria-label={`${label} Month`}
          maxLength={2}
          disabled={disabled}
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
          className={`${segCls} w-[44px] ${shownError ? "border-red-500" : ""}`}
        />
        <span className="text-slate-400 font-bold select-none">/</span>
        <input
          ref={yyyyRef}
          type="text"
          inputMode="numeric"
          placeholder="YYYY"
          aria-label={`${label} Year`}
          maxLength={4}
          disabled={disabled}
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
          className={`${segCls} w-[72px] ${shownError ? "border-red-500" : ""}`}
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
            className="h-[35px] w-[34px] inline-flex items-center justify-center rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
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
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          readOnly
          value={age !== null ? String(age) : ""}
          placeholder="—"
          aria-label="Calculated Age"
          className="w-[60px] h-[35px] rounded-[6px] border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 text-center text-[14px] font-bold text-slate-900 dark:text-slate-100"
        />
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Years</span>
      </div>
    </SmartFieldWrapper>
  );
}

export function CalculatedExperienceField({
  label = "VMCH Exp",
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
        className="w-full h-[35px] rounded-[6px] border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 text-[13px] font-semibold text-slate-900 dark:text-slate-100"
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
    <SmartFieldWrapper label={label} required={required} error={error} htmlFor={id} alignTop>
      <textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
  disabled = false,
  error,
  placeholder = "Select...",
  id,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
  placeholder?: string;
  id?: string;
}) {
  return (
    <SmartFieldWrapper label={label} required={required} error={error} htmlFor={id}>
      <select
        id={id}
        disabled={disabled}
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
          className={`${INPUT_BASE_CLS} pr-9 ${error ? "border-red-500" : ""}`}
        />
        <button
          type="button"
          onClick={() => setReveal((r) => !r)}
          aria-label={reveal ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
    </SmartFieldWrapper>
  );
}
