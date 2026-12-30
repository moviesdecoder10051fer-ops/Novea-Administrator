"use client";

import React, { useState } from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { MasterDropdown, SegmentedDateInput, SmartTextInput } from "./SmartInputs";
import { SearchableCombobox, type ComboboxOption } from "./MasterSelectors";

export interface ExperienceItem {
  institution: string;
  institution_code?: string;
  institution_location?: string;
  department: string;
  designation: string;
  role_key: string;
  from_date: string;
  to_date: string;
  is_ongoing: boolean;
  appointment_type?: string;
  is_teaching?: boolean;
  pg_residency_type?: string;
  verification_status?: string;
  is_verified_eligible?: boolean | null;
  certificate_document_id?: number | null;
  remarks?: string;
}

export interface ExperienceRowCalc {
  index: number;
  years: number;
  months: number;
  days: number;
  display: string;
}

interface ExperienceEditorProps {
  experiences: ExperienceItem[];
  onChange: (next: ExperienceItem[]) => void;
  departments: { id?: number; name: string }[];
  institutionOptions: ComboboxOption[];
  onInstitutionSearch?: (query: string) => void;
  onInstitutionSelected?: (label: string, option?: ComboboxOption) => void;
  rowCalcs?: ExperienceRowCalc[];
  defaultDepartment?: string;
  addButtonLabel?: string;
  showPgResidency?: boolean;
  showVerificationColumn?: boolean;
  onValidateServer?: (candidateList: ExperienceItem[]) => Promise<string | null>;
}

const ROLE_OPTIONS = [
  { value: "jr", label: "Junior Resident" },
  { value: "sr", label: "Senior Resident" },
  { value: "tutor", label: "Tutor" },
  { value: "demonstrator", label: "Demonstrator" },
  { value: "asst_prof", label: "Assistant Professor" },
  { value: "assoc_prof", label: "Associate Professor" },
  { value: "professor", label: "Professor" },
  { value: "other", label: "Other" },
];

const ROLE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((r) => [r.value, r.label])
);

function fmtDmy(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function fmtDots(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}

function nextDayDmy(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + 1);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function validateExperienceRowClient(
  row: ExperienceItem,
  existing: ExperienceItem[],
  excludeIdx: number | null
): string | null {
  const todayIso = new Date().toISOString().slice(0, 10);
  if (!row.institution.trim()) {
    return "Institution / Hospital is required.";
  }
  if (!row.from_date || !/^\d{4}-\d{2}-\d{2}$/.test(row.from_date)) {
    return "From Date is required (DD/MM/YYYY).";
  }
  if (row.from_date > todayIso) {
    return `From Date (${fmtDmy(row.from_date)}) cannot be in the future.`;
  }

  let effTo = todayIso;
  if (!row.is_ongoing) {
    if (!row.to_date || !/^\d{4}-\d{2}-\d{2}$/.test(row.to_date)) {
      return "To Date is required unless 'Currently Working' is checked.";
    }
    if (row.to_date > todayIso) {
      return `To Date (${fmtDmy(row.to_date)}) cannot be in the future.`;
    }
    if (row.to_date < row.from_date) {
      return `To Date (${fmtDmy(row.to_date)}) cannot be earlier than From Date (${fmtDmy(row.from_date)}).`;
    }
    effTo = row.to_date;
  }

  for (let i = 0; i < existing.length; i++) {
    if (excludeIdx !== null && i === excludeIdx) continue;
    const prev = existing[i];
    if (!prev.from_date) continue;

    if (row.is_ongoing && prev.is_ongoing) {
      return `Only one 'Currently Working' appointment is allowed. An active ${prev.designation || prev.role_key} appointment at ${prev.institution} (from ${fmtDmy(prev.from_date)}) already exists.`;
    }
    if (prev.from_date === row.from_date) {
      if (prev.is_ongoing === row.is_ongoing && prev.to_date === row.to_date) {
        return `Duplicate employment period: ${prev.designation || prev.role_key} at ${prev.institution} already covers ${fmtDmy(prev.from_date)} to ${prev.is_ongoing ? "Currently Working" : fmtDmy(prev.to_date)}.`;
      }
      return `Duplicate start date (${fmtDmy(row.from_date)}): conflicts with ${prev.designation || prev.role_key} at ${prev.institution}.`;
    }

    const prevEffTo = prev.is_ongoing ? todayIso : prev.to_date || todayIso;
    if (row.from_date <= prevEffTo && effTo >= prev.from_date) {
      if (prev.is_ongoing) {
        return `This employment period overlaps an active ${prev.designation || prev.role_key} appointment at ${prev.institution} starting ${fmtDmy(prev.from_date)}. Close that appointment before adding overlapping dates.`;
      }
      return `This employment period overlaps an existing ${prev.designation || prev.role_key} appointment at ${prev.institution} from ${fmtDmy(prev.from_date)} to ${fmtDmy(prevEffTo)}. The next available date after this appointment is ${nextDayDmy(prevEffTo)}.`;
    }
  }
  return null;
}

export function ExperienceEditor({
  experiences,
  onChange,
  departments,
  institutionOptions,
  onInstitutionSearch,
  onInstitutionSelected,
  rowCalcs,
  defaultDepartment = "",
  addButtonLabel = "Add Teaching Experience",
  showPgResidency = true,
  showVerificationColumn = true,
  onValidateServer,
}: ExperienceEditorProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [savingRow, setSavingRow] = useState(false);

  const createBlankRow = (): ExperienceItem => ({
    institution: "",
    institution_code: "",
    institution_location: "",
    department: defaultDepartment,
    designation: "Junior Resident",
    role_key: "jr",
    from_date: "",
    to_date: "",
    is_ongoing: false,
    appointment_type: "Regular",
    is_teaching: true,
    pg_residency_type: "",
    verification_status: "Pending",
    is_verified_eligible: null,
    remarks: "",
  });

  const [draftRow, setDraftRow] = useState<ExperienceItem>(createBlankRow);

  function openFreshAdd() {
    setEditingIdx(null);
    setDraftRow(createBlankRow());
    setEditorError(null);
    setEditorOpen(true);
  }

  function openEdit(idx: number) {
    setEditingIdx(idx);
    setDraftRow({ ...experiences[idx] });
    setEditorError(null);
    setEditorOpen(true);
  }

  async function handleSaveRow() {
    const cleanRow: ExperienceItem = {
      ...draftRow,
      to_date: draftRow.is_ongoing ? "" : draftRow.to_date,
    };
    const clientErr = validateExperienceRowClient(cleanRow, experiences, editingIdx);
    if (clientErr) {
      setEditorError(clientErr);
      return;
    }

    const nextList =
      editingIdx !== null
        ? experiences.map((item, i) => (i === editingIdx ? cleanRow : item))
        : [...experiences, cleanRow];

    if (onValidateServer) {
      setSavingRow(true);
      const serverErr = await onValidateServer(nextList);
      setSavingRow(false);
      if (serverErr) {
        setEditorError(serverErr);
        return;
      }
    }

    onChange(nextList);
    setEditorOpen(false);
    setEditingIdx(null);
    setDraftRow(createBlankRow());
    setEditorError(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1">
        <h2 className="text-[14.5px] font-bold">Teaching &amp; Professional Experience History</h2>
        <button
          type="button"
          data-testid="add-teaching-exp-btn"
          onClick={openFreshAdd}
          className="inline-flex items-center gap-1 rounded-[6px] bg-[#153e75] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0f2d56]"
        >
          <Plus className="h-3.5 w-3.5" /> {addButtonLabel}
        </button>
      </div>

      {experiences.length === 0 ? (
        <p className="text-xs text-slate-500">No experience periods added yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse border border-slate-200 dark:border-slate-700">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-left">
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">Sl.</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">Designation</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">Department</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">Institution</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">From</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">To</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700 text-center">Y</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700 text-center">M</th>
                <th className="p-1.5 border border-slate-200 dark:border-slate-700 text-center">D</th>
                {showVerificationColumn && (
                  <th className="p-1.5 border border-slate-200 dark:border-slate-700">Verification</th>
                )}
                <th className="p-1.5 border border-slate-200 dark:border-slate-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {experiences.map((ex, idx) => {
                const rc = rowCalcs?.[idx];
                return (
                  <tr key={`${ex.role_key}-${ex.from_date}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700">{idx + 1}</td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700 font-medium">
                      {ex.designation || ROLE_LABEL_MAP[ex.role_key] || ex.role_key}
                    </td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700">{ex.department || "—"}</td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700">{ex.institution || "—"}</td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700">{fmtDots(ex.from_date)}</td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700">
                      {ex.is_ongoing ? "Currently Working" : fmtDots(ex.to_date)}
                    </td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700 text-center font-semibold">
                      {rc ? rc.years : "—"}
                    </td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700 text-center font-semibold">
                      {rc ? rc.months : "—"}
                    </td>
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700 text-center font-semibold">
                      {rc ? rc.days : "—"}
                    </td>
                    {showVerificationColumn && (
                      <td className="p-1.5 border border-slate-200 dark:border-slate-700">
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                          {ex.verification_status || "Pending"}
                        </span>
                      </td>
                    )}
                    <td className="p-1.5 border border-slate-200 dark:border-slate-700 space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(idx)}
                        className="text-[#153e75] dark:text-blue-400 font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm("Remove this experience entry?")) {
                            onChange(experiences.filter((_, i) => i !== idx));
                            if (editingIdx === idx) {
                              setEditorOpen(false);
                              setEditingIdx(null);
                            }
                          }
                        }}
                        className="text-red-600 font-semibold inline-flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editorOpen && (
        <div
          data-testid="experience-editor-panel"
          className="rounded-[6px] border border-[#153e75]/40 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5"
        >
          <div className="flex justify-between items-center text-xs">
            <strong>{editingIdx !== null ? `Editing Experience #${editingIdx + 1}` : "New Experience Entry"}</strong>
            <button
              type="button"
              onClick={() => {
                setEditorOpen(false);
                setEditingIdx(null);
                setEditorError(null);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>

          {editorError && (
            <div
              role="alert"
              data-testid="experience-editor-error"
              className="rounded-[6px] border border-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{editorError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <MasterDropdown
              label="Designation"
              required
              value={draftRow.role_key}
              onChange={(v) =>
                setDraftRow((r) => ({ ...r, role_key: v, designation: ROLE_LABEL_MAP[v] || v }))
              }
              options={ROLE_OPTIONS}
            />

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
              <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                Department -
              </span>
              <SearchableCombobox
                ariaLabel="Experience Department"
                value={draftRow.department}
                onChange={(v) => setDraftRow((r) => ({ ...r, department: v }))}
                options={departments.map((d) => ({ value: d.name, label: d.name }))}
                placeholder="Select department..."
                allowCustomFallback
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
              <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                Institution * -
              </span>
              <SearchableCombobox
                inputId="exp-institution-select"
                ariaLabel="Experience Institution"
                value={draftRow.institution}
                onSearchChange={onInstitutionSearch}
                onChange={(v, opt) => {
                  setDraftRow((r) => ({
                    ...r,
                    institution: opt?.label || v,
                    institution_location: opt?.sublabel || r.institution_location,
                  }));
                  onInstitutionSelected?.(opt?.label || v, opt);
                }}
                options={institutionOptions}
                placeholder="Search hospital / institution..."
                allowCustomFallback
                customFallbackLabel="Other / Institution Not Listed"
              />
            </div>

            <SegmentedDateInput
              label="From Date"
              required
              value={draftRow.from_date}
              onChange={(v) => setDraftRow((r) => ({ ...r, from_date: v }))}
            />

            <SegmentedDateInput
              label="To Date"
              required={!draftRow.is_ongoing}
              disabled={draftRow.is_ongoing}
              value={draftRow.is_ongoing ? "" : draftRow.to_date}
              onChange={(v) => setDraftRow((r) => ({ ...r, to_date: v }))}
            />

            <label className="inline-flex items-center gap-2 text-xs font-semibold h-[35px] cursor-pointer">
              <input
                type="checkbox"
                data-testid="exp-currently-working"
                checked={draftRow.is_ongoing}
                onChange={(e) =>
                  setDraftRow((r) => ({
                    ...r,
                    is_ongoing: e.target.checked,
                    to_date: e.target.checked ? "" : r.to_date,
                  }))
                }
                className="h-4 w-4 rounded border-slate-400"
              />
              Currently Working
            </label>

            <MasterDropdown
              label="Employment Type"
              value={draftRow.appointment_type || "Regular"}
              onChange={(v) => setDraftRow((r) => ({ ...r, appointment_type: v }))}
              options={["Regular", "Contractual", "Ad-hoc", "Visiting"].map((t) => ({ value: t, label: t }))}
            />

            <MasterDropdown
              label="Classification"
              value={draftRow.is_teaching === false ? "Non-Teaching" : "Teaching"}
              onChange={(v) => setDraftRow((r) => ({ ...r, is_teaching: v === "Teaching" }))}
              options={[
                { value: "Teaching", label: "Teaching" },
                { value: "Non-Teaching", label: "Non-Teaching" },
              ]}
            />

            {showPgResidency && (
              <MasterDropdown
                label="PG Residency"
                value={draftRow.pg_residency_type || ""}
                onChange={(v) => setDraftRow((r) => ({ ...r, pg_residency_type: v }))}
                options={[
                  { value: "", label: "Not Applicable" },
                  { value: "PG Residency (MD/MS)", label: "PG Residency (MD/MS)" },
                  { value: "PG Residency (DNB)", label: "PG Residency (DNB)" },
                  { value: "Non-PG JR", label: "Non-PG Junior Resident" },
                ]}
              />
            )}

            <div className="md:col-span-2">
              <SmartTextInput
                label="Remarks"
                value={draftRow.remarks || ""}
                onChange={(v) => setDraftRow((r) => ({ ...r, remarks: v }))}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="exp-save-row-btn"
                disabled={savingRow}
                onClick={handleSaveRow}
                className="rounded-[6px] bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {savingRow ? "Validating..." : editingIdx !== null ? "Update Experience" : "Save Experience"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
