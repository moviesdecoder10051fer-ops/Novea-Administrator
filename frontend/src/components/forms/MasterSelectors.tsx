"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MapPin, Plus, X } from "lucide-react";
import { apiFetch } from "@/lib/api";

export interface ComboboxOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableComboboxProps {
  value: string;
  onChange: (value: string, option?: ComboboxOption) => void;
  options: ComboboxOption[];
  placeholder?: string;
  emptyMessage?: string;
  error?: string | null;
  onRetry?: () => void;
  disabled?: boolean;
  loading?: boolean;
  inputId?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  preserveOrder?: boolean;
  allowCustomFallback?: boolean;
  customFallbackLabel?: string;
  onSearchChange?: (query: string) => void;
  className?: string;
}

export function SearchableCombobox({
  value,
  onChange,
  options,
  placeholder = "Select...",
  emptyMessage = "No matching options",
  error = null,
  onRetry,
  disabled = false,
  loading = false,
  inputId,
  ariaLabel,
  allowClear = true,
  preserveOrder = false,
  allowCustomFallback = false,
  customFallbackLabel = "Other / Not Listed",
  onSearchChange,
  className = "",
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const sortedOptions = useMemo(() => {
    if (preserveOrder) return options;
    return [...options].sort((a, b) => a.label.localeCompare(b.label));
  }, [options, preserveOrder]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || onSearchChange) return sortedOptions;
    return sortedOptions.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.sublabel && o.sublabel.toLowerCase().includes(q))
    );
  }, [sortedOptions, query, onSearchChange]);

  const selectedOption = useMemo(
    () => sortedOptions.find((o) => o.value === value || o.label === value),
    [sortedOptions, value]
  );

  const displayValue = selectedOption ? selectedOption.label : value;
  const isHistorical = Boolean(value && !selectedOption && !loading);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 10);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open]);

  function closeMenu() {
    setOpen(false);
    setQuery("");
    setActiveIdx(0);
  }

  function handleQueryChange(next: string) {
    setQuery(next);
    setActiveIdx(0);
    onSearchChange?.(next);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!disabled) setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = filtered[activeIdx];
      if (chosen) {
        onChange(chosen.value, chosen);
        closeMenu();
      } else if (allowCustomFallback && query.trim()) {
        onChange(query.trim());
        closeMenu();
      }
    }
  }

  return (
    <div ref={containerRef} className={`relative w-full ${className}`} onKeyDown={handleKeyDown}>
      <button
        id={inputId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => !disabled && setOpen((o) => !o)}
        className="w-full h-[35px] px-2.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] text-left text-[14px] text-[var(--text-primary)] flex items-center justify-between gap-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--accent)] disabled:opacity-60 disabled:cursor-not-allowed transition"
      >
        <span className={`truncate ${displayValue ? "" : "text-[var(--text-muted)]"}`}>
          {displayValue || placeholder}
          {isHistorical && (
            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              Historical
            </span>
          )}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)]" />}
          {allowClear && value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={`Clear ${ariaLabel || "selection"}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              className="p-0.5 rounded hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute z-50 left-0 right-0 mt-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] shadow-lg overflow-hidden"
        >
          <div className="border-b border-[var(--border)] bg-[var(--bg-subtle)]/40">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Type to search..."
              className="w-full px-2.5 py-2 bg-transparent text-[13px] text-[var(--text-primary)] focus:outline-none"
            />
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {loading && filtered.length === 0 ? (
              <div className="px-3 py-2 text-[12px] text-[var(--text-muted)] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...
              </div>
            ) : error && filtered.length === 0 ? (
              <div role="alert" className="px-3 py-2 text-[12px] text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
                <span>{error}</span>
                {onRetry && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRetry();
                    }}
                    className="px-2 py-0.5 rounded border border-red-300 dark:border-red-700 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                  >
                    Retry
                  </button>
                )}
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-2 text-[12px] text-[var(--text-muted)]">{emptyMessage}</div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value || opt.label === value;
                const isActive = idx === activeIdx;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onChange(opt.value, opt);
                      setOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 text-left text-[13px] flex items-center justify-between gap-2 ${
                      isActive
                        ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="truncate">
                      {opt.label}
                      {opt.sublabel && (
                        <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">{opt.sublabel}</span>
                      )}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </button>
                );
              })
            )}

            {allowCustomFallback && query.trim() && !filtered.some((o) => o.label.toLowerCase() === query.trim().toLowerCase()) && (
              <button
                type="button"
                onClick={() => {
                  onChange(query.trim());
                  setOpen(false);
                }}
                className="w-full px-2.5 py-1.5 text-left text-[12px] border-t border-[var(--border)] text-[var(--accent)] hover:bg-[var(--accent)]/10 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {customFallbackLabel}: &ldquo;{query.trim()}&rdquo;
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export interface LanguageSelection {
  code?: string;
  name: string;
  read?: boolean;
  write?: boolean;
  speak?: boolean;
}

interface LanguagesMultiSelectProps {
  value: LanguageSelection[];
  onChange: (next: LanguageSelection[]) => void;
  options: { code: string; name: string }[];
  showProficiency?: boolean;
}

export function LanguagesMultiSelect({
  value,
  onChange,
  options,
  showProficiency = true,
}: LanguagesMultiSelectProps) {
  const [adding, setAdding] = useState(false);

  const selectedNames = useMemo(() => new Set(value.map((v) => v.name.toLowerCase())), [value]);
  const availableOptions = useMemo<ComboboxOption[]>(
    () =>
      options
        .filter((o) => !selectedNames.has(o.name.toLowerCase()))
        .map((o) => ({ value: o.name, label: o.name })),
    [options, selectedNames]
  );

  function addLanguage(name: string) {
    if (!name || selectedNames.has(name.toLowerCase())) return;
    const matched = options.find((o) => o.name.toLowerCase() === name.toLowerCase());
    onChange([
      ...value,
      { code: matched?.code || "", name: matched?.name || name, read: true, write: true, speak: true },
    ]);
    setAdding(false);
  }

  function removeLanguage(name: string) {
    onChange(value.filter((v) => v.name.toLowerCase() !== name.toLowerCase()));
  }

  function toggleSkill(name: string, skill: "read" | "write" | "speak") {
    onChange(
      value.map((v) =>
        v.name.toLowerCase() === name.toLowerCase() ? { ...v, [skill]: !v[skill] } : v
      )
    );
  }

  return (
    <div className="w-full space-y-1.5">
      <div className="min-h-[35px] px-2 py-1 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] flex flex-wrap items-center gap-1.5">
        {value.map((lang) => (
          <span
            key={lang.name}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[var(--accent)]/10 border border-[var(--accent)]/25 text-[12px] text-[var(--text-primary)]"
          >
            <span className="font-medium">{lang.name}</span>
            {showProficiency && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--text-muted)] ml-0.5">
                {(["read", "write", "speak"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    title={`Toggle ${k}`}
                    onClick={() => toggleSkill(lang.name, k)}
                    className={`px-1 rounded uppercase ${
                      lang[k]
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                    }`}
                  >
                    {k[0]}
                  </button>
                ))}
              </span>
            )}
            <button
              type="button"
              aria-label={`Remove ${lang.name}`}
              onClick={() => removeLanguage(lang.name)}
              className="ml-0.5 text-[var(--text-muted)] hover:text-red-600"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        {adding ? (
          <div className="w-48">
            <SearchableCombobox
              value=""
              onChange={(val) => addLanguage(val)}
              options={availableOptions}
              placeholder="Choose language..."
              allowClear={false}
              ariaLabel="Add language"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] border border-dashed border-[var(--border)] text-[12px] text-[var(--accent)] hover:bg-[var(--accent)]/5"
          >
            <Plus className="w-3 h-3" /> Add
          </button>
        )}
      </div>
    </div>
  );
}

export interface LocationValue {
  country_id?: number | null;
  country_name?: string;
  state_id?: number | null;
  state_name?: string;
  district_id?: number | null;
  district_name?: string;
  city_id?: number | null;
  city_name?: string;
  is_custom?: boolean;
  custom_location?: string;
}

interface CountryDto {
  id: number;
  code: string;
  name: string;
  has_districts: boolean;
}

interface StateDto {
  id: number;
  country_id: number;
  name: string;
  location_type: string;
}

interface DistrictDto {
  id: number;
  state_id: number | null;
  name: string;
}

interface CityDto {
  id: number;
  name: string;
  location_type: string;
  district_id: number | null;
  district_name: string;
  state_id: number | null;
  state_name: string;
}

interface CascadingLocationSelectorProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  prefix?: string;
  disabled?: boolean;
  showCity?: boolean;
  apiBase?: string;
  autoDefault?: boolean;
}

export function CascadingLocationSelector({
  value,
  onChange,
  prefix = "loc",
  disabled = false,
  showCity = true,
  apiBase = "",
  autoDefault = false,
}: CascadingLocationSelectorProps) {
  const [countries, setCountries] = useState<CountryDto[]>([]);
  const [states, setStates] = useState<StateDto[]>([]);
  const [districts, setDistricts] = useState<DistrictDto[]>([]);
  const [cities, setCities] = useState<CityDto[]>([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [countryError, setCountryError] = useState<string | null>(null);
  const [stateError, setStateError] = useState<string | null>(null);
  const [districtError, setDistrictError] = useState<string | null>(null);
  const [cityError, setCityError] = useState<string | null>(null);
  const [countryTick, setCountryTick] = useState(0);
  const [stateTick, setStateTick] = useState(0);
  const [districtTick, setDistrictTick] = useState(0);
  const [cityTick, setCityTick] = useState(0);
  const [countryQuery, setCountryQuery] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const defaultAppliedRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const trimmed = countryQuery.trim();
    const timer = setTimeout(() => {
      setCountryError(null);
      apiFetch<CountryDto[]>(`${apiBase}/locations/countries/?search=${encodeURIComponent(trimmed)}`, trimmed ? { signal: controller.signal } : {})
        .then(async (list) => {
          if (cancelled) return;
          let finalCountries = list;
          if (
            !trimmed &&
            autoDefault &&
            !defaultAppliedRef.current &&
            !value.country_id &&
            !value.state_id &&
            !value.city_id &&
            !value.city_name &&
            !value.state_name
          ) {
            let ind = list.find((c) => c.code === "IN") || list.find((c) => c.name.toLowerCase() === "india");
            if (!ind) {
              try {
                const indList = await apiFetch<CountryDto[]>(`${apiBase}/locations/countries/?search=India`);
                if (cancelled) return;
                ind = indList.find((c) => c.code === "IN") || indList.find((c) => c.name.toLowerCase() === "india");
                if (ind && !list.some((c) => c.id === ind!.id)) {
                  finalCountries = [ind, ...list];
                }
              } catch {
                // ignore lookup failure
              }
            }
            setCountries(finalCountries);
            if (ind) {
              onChange({
                ...value,
                country_id: ind.id,
                country_name: ind.name,
              });
            }
            return;
          }
          setCountries(finalCountries);
        })
        .catch((err: unknown) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
          setCountryError("Unable to load countries. Please retry.");
        });
    }, trimmed ? 220 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, autoDefault, countryQuery, countryTick]);

  // Load states when country_id changes
  useEffect(() => {
    if (!value.country_id) return;
    let cancelled = false;
    apiFetch<StateDto[]>(`${apiBase}/locations/states/?country_id=${value.country_id}`)
      .then((list) => {
        if (cancelled) return;
        setStateError(null);
        setStates(list);
        if (
          autoDefault &&
          !defaultAppliedRef.current &&
          !value.state_id &&
          !value.state_name &&
          !value.city_id &&
          !value.city_name
        ) {
          const tn = list.find((s) => s.name.toLowerCase() === "tamil nadu");
          if (tn) {
            defaultAppliedRef.current = true;
            onChange({
              ...value,
              state_id: tn.id,
              state_name: tn.name,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStates([]);
          setStateError("Unable to load states. Please retry.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStates(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase, value.country_id, autoDefault, stateTick]);

  // Load districts when state_id changes
  useEffect(() => {
    if (!value.state_id) return;
    let cancelled = false;
    apiFetch<DistrictDto[]>(`${apiBase}/locations/districts/?state_id=${value.state_id}`)
      .then((list) => {
        if (!cancelled) {
          setDistrictError(null);
          setDistricts(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDistricts([]);
          setDistrictError("Unable to load districts. Please retry.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, value.state_id, districtTick]);

  // Load paginated cities with 280ms debounce and cancellation when district_id / state_id / search changes
  useEffect(() => {
    if (!showCity) return;
    if (!value.district_id && !value.state_id && !value.country_id) return;
    const controller = new AbortController();
    let cancelled = false;
    const trimmed = cityQuery.trim();
    const timer = setTimeout(() => {
      setLoadingCities(true);
      setCityError(null);
      const params = new URLSearchParams({ page_size: "50" });
      if (value.district_id) params.set("district_id", String(value.district_id));
      else if (value.state_id) params.set("state_id", String(value.state_id));
      else if (value.country_id) params.set("country_id", String(value.country_id));
      if (trimmed) params.set("search", trimmed);

      apiFetch<{ results: CityDto[] }>(
        `${apiBase}/locations/cities/?${params.toString()}`,
        trimmed ? { signal: controller.signal } : {}
      )
        .then(async (res) => {
          if (cancelled) return;
          let rows = res.results || [];
          // If state-scoped city search returns nothing (e.g., Karaikal in Puducherry when default is Tamil Nadu),
          // automatically search across all states in the selected country.
          if (rows.length === 0 && trimmed.length >= 3 && value.state_id && !value.district_id && value.country_id) {
            const fallbackParams = new URLSearchParams({
              page_size: "50",
              country_id: String(value.country_id),
              all_states: "1",
              search: trimmed,
            });
            const fallback = await apiFetch<{ results: CityDto[] }>(
              `${apiBase}/locations/cities/?${fallbackParams.toString()}`,
              { signal: controller.signal }
            );
            if (cancelled) return;
            rows = fallback.results || [];
          }
          setCities(rows);
        })
        .catch((err: unknown) => {
          if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
          setCities([]);
          setCityError("Unable to load cities. Please retry.");
        })
        .finally(() => {
          if (!cancelled) setLoadingCities(false);
        });
    }, trimmed ? 280 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [apiBase, showCity, value.district_id, value.state_id, value.country_id, cityQuery, cityTick]);

  const countryOptions = useMemo<ComboboxOption[]>(
    () => countries.map((c) => ({ value: String(c.id), label: c.name, sublabel: c.code })),
    [countries]
  );
  const stateOptions = useMemo<ComboboxOption[]>(
    () => (value.country_id ? states : []).map((s) => ({ value: String(s.id), label: s.name, sublabel: s.location_type })),
    [value.country_id, states]
  );
  const districtOptions = useMemo<ComboboxOption[]>(
    () => (value.state_id ? districts : []).map((d) => ({ value: String(d.id), label: d.name })),
    [value.state_id, districts]
  );
  const cityOptions = useMemo<ComboboxOption[]>(
    () =>
      (value.district_id || value.state_id || value.country_id ? cities : []).map((c) => ({
        value: String(c.id),
        label: c.name,
        sublabel: !value.district_id
          ? [c.district_name, c.state_name].filter(Boolean).join(" — ")
          : c.location_type,
      })),
    [value.district_id, value.state_id, value.country_id, cities]
  );

  return (
    <div className="space-y-2 w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <SearchableCombobox
          inputId={`${prefix}-country`}
          ariaLabel="Country"
          disabled={disabled}
          error={countryError}
          onRetry={() => setCountryTick((t) => t + 1)}
          value={value.country_id ? String(value.country_id) : value.country_name || ""}
          options={countryOptions}
          placeholder="Country..."
          onSearchChange={(q) => setCountryQuery(q)}
          onChange={(val, opt) => {
            const cid = val && /^\d+$/.test(val) ? Number(val) : null;
            onChange({
              country_id: cid,
              country_name: opt?.label || val,
              state_id: null,
              state_name: "",
              district_id: null,
              district_name: "",
              city_id: null,
              city_name: "",
              is_custom: value.is_custom,
              custom_location: value.custom_location,
            });
          }}
        />

        <SearchableCombobox
          inputId={`${prefix}-state`}
          ariaLabel="State or Union Territory"
          disabled={disabled || (!value.country_id && states.length === 0)}
          loading={loadingStates}
          error={stateError}
          onRetry={() => setStateTick((t) => t + 1)}
          value={value.state_id ? String(value.state_id) : value.state_name || ""}
          options={stateOptions}
          placeholder="State / UT..."
          onChange={(val, opt) => {
            const sid = val && /^\d+$/.test(val) ? Number(val) : null;
            onChange({
              ...value,
              state_id: sid,
              state_name: opt?.label || val,
              district_id: null,
              district_name: "",
              city_id: null,
              city_name: "",
            });
          }}
        />

        <SearchableCombobox
          inputId={`${prefix}-district`}
          ariaLabel="District"
          disabled={disabled || !value.state_id}
          loading={loadingDistricts}
          error={districtError}
          onRetry={() => setDistrictTick((t) => t + 1)}
          value={value.district_id ? String(value.district_id) : value.district_name || ""}
          options={districtOptions}
          placeholder={districts.length === 0 && value.state_id ? "No districts" : "District..."}
          onChange={(val, opt) => {
            const did = val && /^\d+$/.test(val) ? Number(val) : null;
            onChange({
              ...value,
              district_id: did,
              district_name: opt?.label || val,
              city_id: null,
              city_name: "",
            });
          }}
        />

        {showCity && (
          <SearchableCombobox
            inputId={`${prefix}-city`}
            ariaLabel="City, Town, or Village"
            disabled={disabled || (!value.district_id && !value.state_id && !value.country_id)}
            loading={loadingCities}
            error={cityError}
            onRetry={() => setCityTick((t) => t + 1)}
            value={value.city_id ? String(value.city_id) : value.city_name || ""}
            options={cityOptions}
            placeholder="Select City / Town / Village..."
            preserveOrder
            allowCustomFallback
            customFallbackLabel="Use unlisted place"
            onSearchChange={(q) => setCityQuery(q)}
            onChange={(val, opt) => {
              const cid = val && /^\d+$/.test(val) ? Number(val) : null;
              const matchedCity = cid ? cities.find((c) => c.id === cid) : null;
              onChange({
                ...value,
                city_id: cid,
                city_name: matchedCity?.name || opt?.label || val,
                district_id: matchedCity?.district_id ?? value.district_id ?? null,
                district_name: matchedCity?.district_name || value.district_name || "",
                state_id: matchedCity?.state_id ?? value.state_id ?? null,
                state_name: matchedCity?.state_name || value.state_name || "",
                is_custom: !cid && Boolean(val),
                custom_location: !cid ? val : "",
              });
            }}
          />
        )}
      </div>

      {value.is_custom && (
        <div className="flex items-center gap-2 text-[12px] text-amber-700 dark:text-amber-300">
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>Custom / unlisted location:</span>
          <input
            type="text"
            value={value.custom_location || value.city_name || ""}
            disabled={disabled}
            onChange={(e) =>
              onChange({
                ...value,
                custom_location: e.target.value,
                city_name: e.target.value,
              })
            }
            placeholder="Enter historical or unlisted place"
            className="h-[30px] px-2 rounded border border-[var(--border)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] flex-1"
          />
        </div>
      )}
    </div>
  );
}
