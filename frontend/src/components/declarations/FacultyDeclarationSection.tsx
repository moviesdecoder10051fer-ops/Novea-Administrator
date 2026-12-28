"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Eye, EyeOff, FileCheck2, Loader2, Plus, Save, Trash2, Upload } from "lucide-react";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";

type TriState = true | false | null;

interface QualificationRow {
  degree_type: string;
  subject: string;
  year: string;
  college: string;
  university: string;
  reg_no: string;
  reg_date: string;
  council: string;
}

interface ExperienceRow {
  role_key: string;
  department: string;
  institution: string;
  from_date: string;
  to_date: string;
  is_ongoing: boolean;
}

interface InspectionRow {
  designation: string;
  subject: string;
  college: string;
  dates: string;
}

interface SessionRow {
  session_date: string;
  session_type: string;
  topic: string;
}

const DOC_CHECKLIST_ITEMS = [
  { key: "photo", label: "Recent Passport size photo" },
  { key: "photo_id", label: "Govt Photo ID (PAN/Aadhaar/Passport/Voter ID)" },
  { key: "appointment_order", label: "Certified copy of Appointment Order" },
  { key: "joining_report", label: "Joining Report at present institute" },
  { key: "experience_certs", label: "Experience certificates (all prior posts)" },
  { key: "relieving_order", label: "Relieving order from previous institution" },
  { key: "form16", label: "Form 16 / 16A (TRACES)" },
  { key: "form26as", label: "Form 26AS" },
  { key: "ug_teacher_letter", label: "University UG teacher recognition letter" },
  { key: "pg_teacher_letter", label: "University PG teacher recognition letter" },
  { key: "residence_proof", label: "Proof of Residence" },
  { key: "degrees", label: "MBBS / PG / PhD Degree certificates" },
  { key: "registrations", label: "Medical Council Registration certificates" },
  { key: "pan_aadhaar", label: "Copy of PAN & Aadhaar card" },
  { key: "letterhead", label: "Practice letterhead (if practicing)" },
  { key: "met_certs", label: "MET Certificates (rBCW/BCME/CISP/ACME)" },
  { key: "allotment_letter", label: "Hostel / Quarters Allotment Letter" },
];

const MONTHS_FY = [
  ["apr", "April"], ["may", "May"], ["jun", "June"],
  ["jul", "July"], ["aug", "August"], ["sep", "September"],
  ["oct", "October"], ["nov", "November"], ["dec", "December"],
  ["jan", "January"], ["feb", "February"], ["mar", "March"],
];

function TriStateSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TriState;
  onChange: (v: TriState) => void;
}) {
  const strVal = value === true ? "yes" : value === false ? "no" : "";
  return (
    <div>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      <select
        value={strVal}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === "yes" ? true : v === "no" ? false : null);
        }}
        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
      >
        <option value="">Not recorded</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </div>
  );
}

const TABS = [
  { key: "contact", label: "Contact & IDs" },
  { key: "appointment", label: "Appointment" },
  { key: "qualifications", label: "Qualifications" },
  { key: "experience", label: "Teaching Experience" },
  { key: "assessment", label: "Prev. Emp & Assessment" },
  { key: "publications", label: "Publications & Teaching" },
  { key: "salary", label: "Salary & Tax" },
  { key: "documents", label: "Supporting Docs" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export function FacultyDeclarationSection({ employeeId }: { employeeId: number }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("contact");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completenessPct, setCompletenessPct] = useState<number | null>(null);

  // Profile fields
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [maskedIds, setMaskedIds] = useState<Record<string, string>>({});
  const [revealSensitive, setRevealSensitive] = useState(false);
  const [sensitiveInputs, setSensitiveInputs] = useState({ aebas_id: "", pan: "", aadhaar: "", hpr_id: "", abha_id: "" });
  const [hasPhoto, setHasPhoto] = useState(false);

  // Repeatable tables
  const [qualifications, setQualifications] = useState<QualificationRow[]>([]);
  const [experiences, setExperiences] = useState<ExperienceRow[]>([]);
  const [inspections, setInspections] = useState<InspectionRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);

  // Salary year
  const [salaryFy, setSalaryFy] = useState("2026-27");
  const [salaryAy, setSalaryAy] = useState("2027-28");
  const [form16Fy, setForm16Fy] = useState("");
  const [form16Ay, setForm16Ay] = useState("");
  const [monthlySalary, setMonthlySalary] = useState<Record<string, { amount: string; tds: string }>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [profRes, compRes] = await Promise.all([
        apiFetch<{
          profile: Record<string, unknown> & { masked_identifiers?: Record<string, string>; has_photo?: boolean };
          qualifications: Array<Record<string, unknown>>;
          experience_periods: Array<Record<string, unknown>>;
          inspection_records: InspectionRow[];
          teaching_sessions: SessionRow[];
          salary_years: Array<{
            financial_year: string;
            assessment_year: string;
            form16_fy: string;
            form16_ay: string;
            monthly_data: Record<string, { amount: string; tds: string }>;
          }>;
        }>(`/declarations/employees/${employeeId}/profile/`),
        apiFetch<{ completeness: { percentage: number } }>(
          `/declarations/employees/${employeeId}/completeness/`
        ),
      ]);

      setProfile(profRes.profile || {});
      setMaskedIds(profRes.profile?.masked_identifiers || {});
      setHasPhoto(Boolean(profRes.profile?.has_photo));
      setCompletenessPct(compRes.completeness?.percentage ?? null);

      setQualifications(
        (profRes.qualifications || []).map((q) => ({
          degree_type: String(q.degree_type || "mbbs"),
          subject: String(q.subject || ""),
          year: q.year ? String(q.year) : "",
          college: String(q.college || ""),
          university: String(q.university || ""),
          reg_no: String(q.reg_no || ""),
          reg_date: String(q.reg_date || ""),
          council: String(q.council || ""),
        }))
      );
      setExperiences(
        (profRes.experience_periods || []).map((x) => ({
          role_key: String(x.role_key || "asst_prof"),
          department: String(x.department || ""),
          institution: String(x.institution || ""),
          from_date: String(x.from_date || ""),
          to_date: String(x.to_date || ""),
          is_ongoing: Boolean(x.is_ongoing),
        }))
      );
      setInspections(profRes.inspection_records || []);
      setSessions(profRes.teaching_sessions || []);

      if (profRes.salary_years && profRes.salary_years.length > 0) {
        const s0 = profRes.salary_years[0];
        setSalaryFy(s0.financial_year || "2026-27");
        setSalaryAy(s0.assessment_year || "");
        setForm16Fy(s0.form16_fy || "");
        setForm16Ay(s0.form16_ay || "");
        setMonthlySalary(s0.monthly_data || {});
      }
    } catch {
      // May be forbidden for unauthorized operators; silently keep collapsed
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleRevealToggle = async () => {
    if (revealSensitive) {
      setRevealSensitive(false);
      return;
    }
    try {
      const res = await apiFetch<{ sensitive?: { aebas_id: string; pan: string; aadhaar: string; hpr_id: string; abha_id: string } }>(
        `/declarations/employees/${employeeId}/profile/?reveal_sensitive=true`
      );
      if (res.sensitive) {
        setSensitiveInputs(res.sensitive);
        setRevealSensitive(true);
      }
    } catch {
      toast({ title: "Access denied", description: "Cannot reveal sensitive identifiers.", type: "error" });
    }
  };

  const handlePhotoUpload = async (file: File) => {
    try {
      const token = await ensureCsrfToken();
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch(`/api/v1/declarations/employees/${employeeId}/photo/`, {
        method: "POST",
        headers: token ? { "X-CSRFToken": token } : {},
        credentials: "include",
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new ApiError(err.detail || "Upload failed", res.status, err);
      }
      setHasPhoto(true);
      toast({ title: "Photo uploaded securely", type: "success" });
    } catch (err) {
      toast({ title: "Photo upload error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const handleSaveDeclarations = async () => {
    setSaving(true);
    try {
      const profPayload: Record<string, unknown> = { ...profile };
      if (sensitiveInputs.aebas_id) profPayload.aebas_id = sensitiveInputs.aebas_id;
      if (sensitiveInputs.pan) profPayload.pan = sensitiveInputs.pan;
      if (sensitiveInputs.aadhaar) profPayload.aadhaar = sensitiveInputs.aadhaar;
      if (sensitiveInputs.hpr_id) profPayload.hpr_id = sensitiveInputs.hpr_id;
      if (sensitiveInputs.abha_id) profPayload.abha_id = sensitiveInputs.abha_id;

      await apiFetch(`/declarations/employees/${employeeId}/profile/`, {
        method: "PUT",
        body: JSON.stringify({
          profile: profPayload,
          qualifications: qualifications.map((q) => ({
            ...q,
            year: q.year ? Number(q.year) : null,
            reg_date: q.reg_date || null,
          })),
          experience_periods: experiences.map((x) => ({
            ...x,
            from_date: x.from_date || null,
            to_date: x.is_ongoing ? null : x.to_date || null,
          })),
          inspection_records: inspections,
          teaching_sessions: sessions.map((s) => ({
            ...s,
            session_date: s.session_date || null,
          })),
          salary_years: [
            {
              financial_year: salaryFy,
              assessment_year: salaryAy,
              form16_fy: form16Fy,
              form16_ay: form16Ay,
              monthly_data: monthlySalary,
            },
          ],
        }),
      });
      toast({ title: "Declaration details saved", type: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: "Failed to save declaration details",
        description: err instanceof ApiError ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const setP = (k: string, v: unknown) => setProfile((prev) => ({ ...prev, [k]: v }));
  const docs = (profile.documents_checklist as Record<string, TriState>) || {};

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-left"
      >
        <div className="flex items-center gap-2.5">
          <FileCheck2 className="h-4 w-4 text-[#153e75] dark:text-blue-400" />
          <span className="text-sm font-bold text-[#153e75] dark:text-blue-400">
            Faculty Declaration Details (Optional for General Employees)
          </span>
          {completenessPct !== null && (
            <span className="rounded-full bg-blue-100 dark:bg-blue-950 px-2.5 py-0.5 text-[11px] font-semibold text-[#153e75] dark:text-blue-300">
              {completenessPct}% Complete
            </span>
          )}
        </div>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-0" : "-rotate-90"}`} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="p-5 space-y-4"
          >
            {loading ? (
              <p className="text-xs text-slate-500">Loading declaration profile...</p>
            ) : (
              <>
                {/* Tab Bar */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  {TABS.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        activeTab === t.key
                          ? "bg-[#153e75] text-white dark:bg-blue-600"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Tab 1: Contact & IDs */}
                {activeTab === "contact" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Present Address</label>
                      <textarea
                        rows={2}
                        value={String(profile.present_address || "")}
                        onChange={(e) => setP("present_address", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Permanent Address</label>
                      <textarea
                        rows={2}
                        value={String(profile.permanent_address || "")}
                        onChange={(e) => setP("permanent_address", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Hostel Room (for Residents)</label>
                      <input
                        type="text"
                        value={String(profile.hostel_room || "")}
                        onChange={(e) => setP("hostel_room", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <TriStateSelect
                      label="Residence Proof Verified"
                      value={(profile.residence_proof_verified as TriState) ?? null}
                      onChange={(v) => setP("residence_proof_verified", v)}
                    />
                    <div>
                      <label className="block font-semibold mb-1">Office Phone (with STD)</label>
                      <input
                        type="text"
                        value={String(profile.office_phone || "")}
                        onChange={(e) => setP("office_phone", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Residence Phone (with STD)</label>
                      <input
                        type="text"
                        value={String(profile.home_phone || "")}
                        onChange={(e) => setP("home_phone", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>

                    {/* Sensitive Identifiers */}
                    <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-800/30">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Encrypted Identity Numbers (Masked by Default)</span>
                        <button
                          type="button"
                          onClick={handleRevealToggle}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold"
                        >
                          {revealSensitive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {revealSensitive ? "Hide" : "Reveal / Edit"}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block font-semibold mb-1">PAN ({maskedIds.pan || "Not set"})</label>
                          <input
                            type="text"
                            placeholder="Enter PAN to update"
                            value={sensitiveInputs.pan}
                            onChange={(e) => setSensitiveInputs({ ...sensitiveInputs, pan: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Aadhaar ({maskedIds.aadhaar || "Not set"})</label>
                          <input
                            type="text"
                            placeholder="Enter Aadhaar to update"
                            value={sensitiveInputs.aadhaar}
                            onChange={(e) => setSensitiveInputs({ ...sensitiveInputs, aadhaar: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">AEBAS ID ({maskedIds.aebas_id || "Optional"})</label>
                          <input
                            type="text"
                            placeholder="Externally assigned AEBAS ID"
                            value={sensitiveInputs.aebas_id}
                            onChange={(e) => setSensitiveInputs({ ...sensitiveInputs, aebas_id: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">HPR ID ({maskedIds.hpr_id || "Optional"})</label>
                          <input
                            type="text"
                            placeholder="Stored only (not printed)"
                            value={sensitiveInputs.hpr_id}
                            onChange={(e) => setSensitiveInputs({ ...sensitiveInputs, hpr_id: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">ABHA ID ({maskedIds.abha_id || "Optional"})</label>
                          <input
                            type="text"
                            placeholder="Stored only (not printed)"
                            value={sensitiveInputs.abha_id}
                            onChange={(e) => setSensitiveInputs({ ...sensitiveInputs, abha_id: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Private Photo Upload */}
                    <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                      <div>
                        <p className="font-semibold">Passport Photo (Private PNG/JPEG, max 2 MB)</p>
                        <p className="text-[11px] text-slate-500">
                          Status: {hasPhoto ? "Uploaded (stored privately)" : "Not uploaded"}
                        </p>
                      </div>
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
                        <Upload className="h-3.5 w-3.5" />
                        Upload Photo
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handlePhotoUpload(f);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Tab 2: Appointment */}
                {activeTab === "appointment" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Appointment Type</label>
                      <select
                        value={String(profile.appointment_type || "")}
                        onChange={(e) => setP("appointment_type", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      >
                        <option value="">Not recorded</option>
                        <option value="Regular">Regular</option>
                        <option value="Contractual">Contractual</option>
                        <option value="Ad-hoc">Ad-hoc</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Time Type</label>
                      <select
                        value={String(profile.time_type || "")}
                        onChange={(e) => setP("time_type", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      >
                        <option value="">Not recorded</option>
                        <option value="Full time">Full time</option>
                        <option value="Part time">Part time</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Working Hours From (AM)</label>
                      <input
                        type="text"
                        placeholder="e.g. 08:30"
                        value={String(profile.work_from || "")}
                        onChange={(e) => setP("work_from", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Working Hours To (PM)</label>
                      <input
                        type="text"
                        placeholder="e.g. 04:00"
                        value={String(profile.work_to || "")}
                        onChange={(e) => setP("work_to", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <TriStateSelect
                      label="Appointment Order Attached"
                      value={(profile.appointment_order_attached as TriState) ?? null}
                      onChange={(v) => setP("appointment_order_attached", v)}
                    />
                    <TriStateSelect
                      label="Joining Report Verified"
                      value={(profile.joining_report_verified as TriState) ?? null}
                      onChange={(v) => setP("joining_report_verified", v)}
                    />
                    <div>
                      <label className="block font-semibold mb-1">Private Practice Status</label>
                      <select
                        value={String(profile.private_practice_type || "")}
                        onChange={(e) => setP("private_practice_type", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      >
                        <option value="">Not recorded</option>
                        <option value="Without Private practice">Without Private practice</option>
                        <option value="With Private practice">With Private practice</option>
                      </select>
                    </div>
                    <TriStateSelect
                      label="Retired from Govt Medical College"
                      value={(profile.retired_govt as TriState) ?? null}
                      onChange={(v) => setP("retired_govt", v)}
                    />
                  </div>
                )}

                {/* Tab 3: Qualifications */}
                {activeTab === "qualifications" && (
                  <div className="space-y-3 text-xs">
                    <div className="flex justify-between items-center">
                      <p className="font-semibold">Degree &amp; Registration Rows</p>
                      <button
                        type="button"
                        onClick={() =>
                          setQualifications((prev) => [
                            ...prev,
                            { degree_type: "mbbs", subject: "", year: "", college: "", university: "", reg_no: "", reg_date: "", council: "" },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Qualification
                      </button>
                    </div>
                    {qualifications.map((q, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-7 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 items-center">
                        <select
                          value={q.degree_type}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, degree_type: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        >
                          <option value="mbbs">MBBS</option>
                          <option value="md_ms">MD/MS</option>
                          <option value="dm_mch">DM/MCh</option>
                          <option value="phd">PhD</option>
                        </select>
                        <input
                          placeholder="Subject"
                          value={q.subject}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, subject: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          type="number"
                          placeholder="Year"
                          value={q.year}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, year: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          placeholder="College"
                          value={q.college}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, college: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          placeholder="University"
                          value={q.university}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, university: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          placeholder="Reg No"
                          value={q.reg_no}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, reg_no: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
                        />
                        <input
                          placeholder="Medical Council"
                          value={q.council}
                          onChange={(e) => {
                            const next = [...qualifications];
                            next[idx] = { ...q, council: e.target.value };
                            setQualifications(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <button
                          type="button"
                          onClick={() => setQualifications((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 justify-self-end"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 4: Teaching Experience */}
                {activeTab === "experience" && (
                  <div className="space-y-3 text-xs">
                    <div className="flex justify-between items-center">
                      <p className="font-semibold">Previous &amp; Current Teaching / Residency Posts</p>
                      <button
                        type="button"
                        onClick={() =>
                          setExperiences((prev) => [
                            ...prev,
                            { role_key: "asst_prof", department: "", institution: "", from_date: "", to_date: "", is_ongoing: false },
                          ])
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3 py-1.5 font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Experience Row
                      </button>
                    </div>
                    {experiences.map((x, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-7 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 items-center">
                        <select
                          value={x.role_key}
                          onChange={(e) => {
                            const next = [...experiences];
                            next[idx] = { ...x, role_key: e.target.value };
                            setExperiences(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        >
                          <option value="jr">Junior Resident</option>
                          <option value="jr1">Junior Resident 1</option>
                          <option value="jr2">Junior Resident 2</option>
                          <option value="jr3">Junior Resident 3</option>
                          <option value="sr">Senior Resident</option>
                          <option value="tutor">Tutor</option>
                          <option value="asst_prof">Asst. Professor</option>
                          <option value="assoc_prof">Assoc. Professor</option>
                          <option value="professor">Professor</option>
                          <option value="other">Other</option>
                        </select>
                        <input
                          placeholder="Department"
                          value={x.department}
                          onChange={(e) => {
                            const next = [...experiences];
                            next[idx] = { ...x, department: e.target.value };
                            setExperiences(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          placeholder="Institution"
                          value={x.institution}
                          onChange={(e) => {
                            const next = [...experiences];
                            next[idx] = { ...x, institution: e.target.value };
                            setExperiences(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          type="date"
                          value={x.from_date}
                          onChange={(e) => {
                            const next = [...experiences];
                            next[idx] = { ...x, from_date: e.target.value };
                            setExperiences(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                        />
                        <input
                          type="date"
                          disabled={x.is_ongoing}
                          value={x.to_date}
                          onChange={(e) => {
                            const next = [...experiences];
                            next[idx] = { ...x, to_date: e.target.value };
                            setExperiences(next);
                          }}
                          className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 disabled:opacity-50"
                        />
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={x.is_ongoing}
                            onChange={(e) => {
                              const next = [...experiences];
                              next[idx] = { ...x, is_ongoing: e.target.checked };
                              setExperiences(next);
                            }}
                          />
                          <span>Ongoing</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setExperiences((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 justify-self-end"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 5: Prev Emp & Assessment */}
                {activeTab === "assessment" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Last NMC Assessment Date</label>
                      <input
                        type="date"
                        value={String(profile.last_assessment_date || "")}
                        onChange={(e) => setP("last_assessment_date", e.target.value || null)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Assessment Level (UG / PG)</label>
                      <input
                        type="text"
                        value={String(profile.last_assessment_level || "")}
                        onChange={(e) => setP("last_assessment_level", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <TriStateSelect
                      label="Basic Course Workshop (MET) Attended"
                      value={(profile.met_attended as TriState) ?? null}
                      onChange={(v) => setP("met_attended", v)}
                    />
                    <div>
                      <label className="block font-semibold mb-1">Previous Employer Institution</label>
                      <input
                        type="text"
                        value={String(profile.prev_institution || "")}
                        onChange={(e) => setP("prev_institution", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>
                )}

                {/* Tab 6: Publications & Teaching */}
                {activeTab === "publications" && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {[
                      ["pub_international", "International Journals"],
                      ["pub_national", "National Journals"],
                      ["pub_state", "State Journals"],
                      ["pub_books", "Books Published"],
                      ["pub_chapters", "Book Chapters"],
                      ["pub_asst_prof", "Pubs as Asst. Prof"],
                      ["pub_assoc_prof", "Pubs as Assoc. Prof"],
                      ["pub_professor", "Pubs as Professor"],
                    ].map(([k, lbl]) => (
                      <div key={k}>
                        <label className="block font-semibold mb-1">{lbl}</label>
                        <input
                          type="number"
                          min={0}
                          placeholder="Blank if N/A"
                          value={profile[k] === null || profile[k] === undefined ? "" : String(profile[k])}
                          onChange={(e) => setP(k, e.target.value === "" ? null : Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Tab 7: Salary & Tax */}
                {activeTab === "salary" && (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Financial Year</label>
                        <input
                          type="text"
                          placeholder="e.g. 2026-27"
                          value={salaryFy}
                          onChange={(e) => setSalaryFy(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Assessment Year</label>
                        <input
                          type="text"
                          placeholder="e.g. 2027-28"
                          value={salaryAy}
                          onChange={(e) => setSalaryAy(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Form 16 FY</label>
                        <input
                          type="text"
                          value={form16Fy}
                          onChange={(e) => setForm16Fy(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Form 16 AY</label>
                        <input
                          type="text"
                          value={form16Ay}
                          onChange={(e) => setForm16Ay(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-1">
                      {MONTHS_FY.map(([mKey, mLabel]) => {
                        const row = monthlySalary[mKey] || { amount: "", tds: "" };
                        return (
                          <div key={mKey} className="rounded border border-slate-200 dark:border-slate-800 p-2 space-y-1">
                            <p className="font-semibold">{mLabel}</p>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                step="0.01"
                                placeholder="Amount INR"
                                value={row.amount}
                                onChange={(e) =>
                                  setMonthlySalary((prev) => ({
                                    ...prev,
                                    [mKey]: { ...row, amount: e.target.value },
                                  }))
                                }
                                className="w-1/2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                              />
                              <input
                                type="number"
                                step="0.01"
                                placeholder="TDS"
                                value={row.tds}
                                onChange={(e) =>
                                  setMonthlySalary((prev) => ({
                                    ...prev,
                                    [mKey]: { ...row, tds: e.target.value },
                                  }))
                                }
                                className="w-1/2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Tab 8: Supporting Documents Checklist */}
                {activeTab === "documents" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {DOC_CHECKLIST_ITEMS.map((item) => (
                      <TriStateSelect
                        key={item.key}
                        label={item.label}
                        value={docs[item.key] ?? null}
                        onChange={(v) =>
                          setP("documents_checklist", {
                            ...docs,
                            [item.key]: v,
                          })
                        }
                      />
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveDeclarations}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] hover:bg-[#0f2d56] dark:bg-blue-600 dark:hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    {saving ? "Saving..." : "Save Declaration Details"}
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
