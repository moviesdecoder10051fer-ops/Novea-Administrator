"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, FileText, Plus, Search, ShieldCheck, Trash2, Upload } from "lucide-react";
import { NoveaBrand } from "@/components/ui/NoveaBrand";

interface PublicMeta {
  public_apply_enabled: boolean;
  application_base_url: string;
  privacy_notice_text: string;
  job_openings: { id: number; title: string; code: string; department: number; department_name: string; designation: number; designation_title: string; vacancies: number }[];
  departments: { id: number; name: string; code: string }[];
  designations: { id: number; title: string; code: string }[];
}

interface TrackResult {
  reference_number: string;
  status: string;
  submitted_at: string;
  can_edit: boolean;
  department_name: string;
  designation_title: string;
  job_title: string;
  academic_summary: string;
  applicant: {
    full_name: string;
    date_of_birth: string;
    calculated_age: number | null;
    email: string;
    contact_number: string;
    present_address: string;
    permanent_address: string;
  };
  status_history: { id: number; to_status: string; note: string; created_at: string }[];
}

export default function PublicApplyPage() {
  const [tab, setTab] = useState<"apply" | "track">("apply");
  const [meta, setMeta] = useState<PublicMeta | null>(null);
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [ack, setAck] = useState<{ reference_number: string; tracking_token: string; status: string } | null>(null);

  // Form fields
  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("Male");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [presentAddress, setPresentAddress] = useState("");
  const [permanentAddress, setPermanentAddress] = useState("");
  const [jobOpeningId, setJobOpeningId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [desigId, setDesigId] = useState("");
  const [academicSummary, setAcademicSummary] = useState("");
  const [publicationsCount, setPublicationsCount] = useState("");
  const [consent, setConsent] = useState(false);
  const [websiteHp, setWebsiteHp] = useState("");

  const [qualifications, setQualifications] = useState([
    { degree_type: "mbbs", subject: "", year: "", college: "", university: "", reg_no: "", reg_date: "", council: "" },
  ]);
  const [experiences, setExperiences] = useState([
    { role_key: "asst_prof", department: "", institution: "", from_date: "", to_date: "", is_ongoing: false },
  ]);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [certFile, setCertFile] = useState<File | null>(null);

  // Track state
  const [trackRef, setTrackRef] = useState("");
  const [trackToken, setTrackToken] = useState("");
  const [trackData, setTrackData] = useState<TrackResult | null>(null);
  const [trackError, setTrackError] = useState("");
  const [editContact, setEditContact] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [trackSaved, setTrackSaved] = useState("");

  useEffect(() => {
    fetch("/api/v1/recruitment/public/meta/")
      .then((r) => r.json())
      .then((d: PublicMeta) => setMeta(d))
      .catch(() => {});
  }, []);

  const liveAge = useMemo(() => {
    if (!dob) return null;
    const d = new Date(dob);
    const today = new Date();
    if (Number.isNaN(d.getTime()) || d > today) return null;
    let age = today.getFullYear() - d.getFullYear();
    const m = today.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age -= 1;
    return Math.max(0, age);
  }, [dob]);

  const handleJobChange = (id: string) => {
    setJobOpeningId(id);
    const job = meta?.job_openings.find((j) => String(j.id) === id);
    if (job) {
      setDeptId(String(job.department));
      setDesigId(String(job.designation));
    }
  };

  const handleSubmit = async () => {
    setErrorMsg("");
    if (!consent) {
      setErrorMsg("Please accept the privacy notice and submission consent.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("full_name", fullName);
      fd.append("date_of_birth", dob);
      fd.append("gender", gender);
      fd.append("email", email);
      fd.append("contact_number", contact);
      fd.append("present_address", presentAddress);
      fd.append("permanent_address", permanentAddress || presentAddress);
      fd.append("preferred_department", deptId);
      fd.append("preferred_designation", desigId);
      if (jobOpeningId) fd.append("job_opening", jobOpeningId);
      fd.append("academic_summary", academicSummary);
      if (publicationsCount) fd.append("publications_count", publicationsCount);
      fd.append("consent_accepted", "true");
      fd.append("website_hp", websiteHp);
      fd.append(
        "qualifications",
        JSON.stringify(
          qualifications
            .filter((q) => q.subject || q.college || q.year)
            .map((q) => ({ ...q, year: q.year ? Number(q.year) : null, reg_date: q.reg_date || null }))
        )
      );
      fd.append(
        "experiences",
        JSON.stringify(
          experiences
            .filter((ex) => ex.institution || ex.from_date)
            .map((ex) => ({ ...ex, from_date: ex.from_date || null, to_date: ex.is_ongoing ? null : ex.to_date || null }))
        )
      );
      if (resumeFile) fd.append("resume", resumeFile);
      if (photoFile) fd.append("photo", photoFile);
      if (certFile) fd.append("certificate", certFile);

      const res = await fetch("/api/v1/recruitment/public/apply/", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || JSON.stringify(data));
      } else {
        setAck(data);
        setTrackRef(data.reference_number);
        setTrackToken(data.tracking_token);
      }
    } catch {
      setErrorMsg("Network error while submitting application.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async () => {
    setTrackError("");
    setTrackSaved("");
    try {
      const p = new URLSearchParams({ reference: trackRef.trim(), token: trackToken.trim() });
      const res = await fetch(`/api/v1/recruitment/public/track/?${p.toString()}`);
      const d = await res.json();
      if (!res.ok) {
        setTrackError(d.detail || "Unable to find application.");
        setTrackData(null);
      } else {
        setTrackData(d);
        setEditContact(d.applicant.contact_number);
        setEditAddress(d.applicant.present_address);
      }
    } catch {
      setTrackError("Network error while tracking application.");
    }
  };

  const handleUpdateTracked = async () => {
    setTrackSaved("");
    const res = await fetch("/api/v1/recruitment/public/track/", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reference: trackRef.trim(),
        token: trackToken.trim(),
        contact_number: editContact,
        present_address: editAddress,
      }),
    });
    if (res.ok) {
      setTrackSaved("Updated contact & address details.");
      handleTrack();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image src="/vmch-logo.svg" alt="VMCH Logo" width={44} height={44} unoptimized className="h-11 w-11" />
            <div>
              <h1 className="text-sm sm:text-base font-bold text-[#153e75]">
                VMCH
              </h1>
              <p className="text-xs text-slate-600">Internal Administration &amp; Automation System &bull; Recruitment Portal</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <NoveaBrand className="hidden sm:inline-flex" align="right" />
            <Link href="/login" className="text-xs font-semibold text-[#153e75] hover:underline">
              Staff Login
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <div className="flex gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setTab("apply")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === "apply" ? "bg-[#153e75] text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            New Application
          </button>
          <button
            type="button"
            onClick={() => setTab("track")}
            className={`rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === "track" ? "bg-[#153e75] text-white" : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            Track / Review Application
          </button>
        </div>

        {tab === "apply" ? (
          ack ? (
            <div className="rounded-xl border border-emerald-300 bg-white p-6 space-y-4 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
                <h2 className="text-lg font-bold">Application Submitted Successfully</h2>
              </div>
              <p className="text-xs text-slate-600">
                Save your reference number and tracking token below to review your application or track its status.
              </p>
              <div className="grid sm:grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
                <div>
                  <span className="text-slate-500">Reference Number</span>
                  <p className="font-mono font-bold text-sm text-[#153e75]">{ack.reference_number}</p>
                </div>
                <div>
                  <span className="text-slate-500">Secure Tracking Token</span>
                  <p className="font-mono font-bold text-xs break-all">{ack.tracking_token}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab("track");
                  handleTrack();
                }}
                className="rounded-lg bg-[#153e75] px-4 py-2 text-xs font-semibold text-white"
              >
                Track Application Status
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5 shadow-xs">
              {/* Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  [1, "1. Personal & Position"],
                  [2, "2. Qualifications"],
                  [3, "3. Experience & Academic"],
                  [4, "4. Documents & Submit"],
                ].map(([n, label]) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setStep(Number(n))}
                    className={`rounded-lg border px-3 py-2 text-left font-semibold ${
                      step === n ? "bg-[#153e75] text-white border-[#153e75]" : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Honeypot */}
              <input
                type="text"
                value={websiteHp}
                onChange={(e) => setWebsiteHp(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />

              {step === 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Full Name *</label>
                    <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Dr. / Mr. / Ms. Full Name" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">
                        Date of Birth * {liveAge !== null && <span className="text-[#153e75]">(Age: {liveAge} yrs)</span>}
                      </label>
                      <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Gender *</label>
                      <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Email *</label>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Contact Number *</label>
                    <input value={contact} onChange={(e) => setContact(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-semibold mb-1">Present Address *</label>
                    <textarea rows={2} value={presentAddress} onChange={(e) => setPresentAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </div>
                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold">Permanent Address</label>
                      <button
                        type="button"
                        onClick={() => setPermanentAddress(presentAddress)}
                        className="text-[11px] font-semibold text-[#153e75] hover:underline"
                      >
                        Copy Present Address
                      </button>
                    </div>
                    <textarea rows={2} value={permanentAddress} onChange={(e) => setPermanentAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Job Opening (Optional)</label>
                    <select value={jobOpeningId} onChange={(e) => handleJobChange(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                      <option value="">General Application</option>
                      {meta?.job_openings.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.code} — {j.title} ({j.department_name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold mb-1">Preferred Department *</label>
                      <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                        <option value="">Select Department</option>
                        {meta?.departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Preferred Designation *</label>
                      <select value={desigId} onChange={(e) => setDesigId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2">
                        <option value="">Select Designation</option>
                        {meta?.designations.map((g) => (
                          <option key={g.id} value={g.id}>{g.title}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-[#153e75]">Qualifications &amp; Medical Registration</h3>
                    <button
                      type="button"
                      onClick={() =>
                        setQualifications((p) => [
                          ...p,
                          { degree_type: "md_ms", subject: "", year: "", college: "", university: "", reg_no: "", reg_date: "", council: "" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#153e75] px-3 py-1.5 font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Row
                    </button>
                  </div>
                  {qualifications.map((q, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 rounded-lg border border-slate-200 p-3 bg-slate-50">
                      <select
                        value={q.degree_type}
                        onChange={(e) => {
                          const n = [...qualifications];
                          n[idx].degree_type = e.target.value;
                          setQualifications(n);
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5"
                      >
                        <option value="mbbs">MBBS</option>
                        <option value="md_ms">MD / MS</option>
                        <option value="dm_mch">DM / MCh</option>
                        <option value="phd">PhD</option>
                      </select>
                      <input placeholder="Subject / Discipline" value={q.subject} onChange={(e) => { const n = [...qualifications]; n[idx].subject = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="Passing Year" value={q.year} onChange={(e) => { const n = [...qualifications]; n[idx].year = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="College" value={q.college} onChange={(e) => { const n = [...qualifications]; n[idx].college = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="University" value={q.university} onChange={(e) => { const n = [...qualifications]; n[idx].university = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="Reg No" value={q.reg_no} onChange={(e) => { const n = [...qualifications]; n[idx].reg_no = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="State Medical Council" value={q.council} onChange={(e) => { const n = [...qualifications]; n[idx].council = e.target.value; setQualifications(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <button type="button" onClick={() => setQualifications((p) => p.filter((_, i) => i !== idx))} className="inline-flex items-center justify-center gap-1 rounded border border-rose-300 text-rose-600 px-2 py-1.5">
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-[#153e75]">Previous Employment &amp; Experience</h3>
                    <button
                      type="button"
                      onClick={() =>
                        setExperiences((p) => [
                          ...p,
                          { role_key: "asst_prof", department: "", institution: "", from_date: "", to_date: "", is_ongoing: false },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#153e75] px-3 py-1.5 font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Experience
                    </button>
                  </div>
                  {experiences.map((ex, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg border border-slate-200 p-3 bg-slate-50">
                      <select value={ex.role_key} onChange={(e) => { const n = [...experiences]; n[idx].role_key = e.target.value; setExperiences(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5">
                        <option value="jr">Junior Resident</option>
                        <option value="sr">Senior Resident</option>
                        <option value="tutor">Tutor</option>
                        <option value="asst_prof">Asst. Professor</option>
                        <option value="assoc_prof">Assoc. Professor</option>
                        <option value="professor">Professor</option>
                        <option value="other">Other</option>
                      </select>
                      <input placeholder="Department" value={ex.department} onChange={(e) => { const n = [...experiences]; n[idx].department = e.target.value; setExperiences(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input placeholder="Institution" value={ex.institution} onChange={(e) => { const n = [...experiences]; n[idx].institution = e.target.value; setExperiences(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input type="date" value={ex.from_date} onChange={(e) => { const n = [...experiences]; n[idx].from_date = e.target.value; setExperiences(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5" />
                      <input type="date" disabled={ex.is_ongoing} value={ex.to_date} onChange={(e) => { const n = [...experiences]; n[idx].to_date = e.target.value; setExperiences(n); }} className="rounded border border-slate-300 bg-white px-2 py-1.5 disabled:opacity-50" />
                      <label className="inline-flex items-center gap-2 px-2">
                        <input type="checkbox" checked={ex.is_ongoing} onChange={(e) => { const n = [...experiences]; n[idx].is_ongoing = e.target.checked; setExperiences(n); }} />
                        Currently Ongoing
                      </label>
                    </div>
                  ))}
                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block font-semibold mb-1">Academic &amp; Research Summary</label>
                      <textarea rows={2} value={academicSummary} onChange={(e) => setAcademicSummary(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Teaching interests, MET, conferences, awards..." />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Total Indexed Publications (Optional)</label>
                      <input type="number" min={0} value={publicationsCount} onChange={(e) => setPublicationsCount(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4 text-xs">
                  <div className="grid sm:grid-cols-3 gap-3">
                    <label className="rounded-lg border border-dashed border-slate-300 p-3 cursor-pointer hover:bg-slate-50">
                      <span className="font-semibold flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" /> Resume / CV (PDF/Image)</span>
                      <input type="file" accept=".pdf,image/png,image/jpeg" className="mt-2 block w-full text-[11px]" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} />
                    </label>
                    <label className="rounded-lg border border-dashed border-slate-300 p-3 cursor-pointer hover:bg-slate-50">
                      <span className="font-semibold flex items-center gap-1.5"><Upload className="h-3.5 w-3.5" /> Passport Photo (PNG/JPEG)</span>
                      <input type="file" accept="image/png,image/jpeg" className="mt-2 block w-full text-[11px]" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
                    </label>
                    <label className="rounded-lg border border-dashed border-slate-300 p-3 cursor-pointer hover:bg-slate-50">
                      <span className="font-semibold flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Certificates (PDF/Image)</span>
                      <input type="file" accept=".pdf,image/png,image/jpeg" className="mt-2 block w-full text-[11px]" onChange={(e) => setCertFile(e.target.files?.[0] || null)} />
                    </label>
                  </div>

                  {/* Preview Summary */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#153e75]">Application Preview</p>
                    <p><strong>Applicant:</strong> {fullName || "—"} (Age: {liveAge ?? "—"}) &bull; {email || "—"} &bull; {contact || "—"}</p>
                    <p><strong>Qualifications:</strong> {qualifications.filter((q) => q.subject || q.college).length} &bull; <strong>Experience Rows:</strong> {experiences.filter((e) => e.institution).length}</p>
                  </div>

                  <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 space-y-2">
                    <p className="font-semibold flex items-center gap-1.5 text-[#153e75]">
                      <ShieldCheck className="h-4 w-4" /> Privacy Notice &amp; Consent
                    </p>
                    <p className="text-[11px] text-slate-600">{meta?.privacy_notice_text}</p>
                    <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                      I confirm the information provided is accurate and consent to institutional recruitment processing.
                    </label>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMsg}</div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={step === 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold disabled:opacity-40"
                >
                  Previous
                </button>
                {step < 4 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(4, s + 1))}
                    className="rounded-lg bg-[#153e75] px-5 py-2 text-xs font-semibold text-white"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmit}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {submitting ? "Submitting..." : "Submit Application"}
                  </button>
                )}
              </div>
            </div>
          )
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs text-xs">
            <h2 className="text-sm font-bold text-[#153e75]">Track &amp; Review Application</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input placeholder="Reference Number (e.g. APP-2026-...)" value={trackRef} onChange={(e) => setTrackRef(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              <input placeholder="Tracking Token" value={trackToken} onChange={(e) => setTrackToken(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              <button type="button" onClick={handleTrack} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#153e75] px-4 py-2 font-semibold text-white">
                <Search className="h-3.5 w-3.5" /> Track Status
              </button>
            </div>
            {trackError && <p className="text-rose-600">{trackError}</p>}
            {trackData && (
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{trackData.applicant.full_name} ({trackData.reference_number})</p>
                    <p className="text-slate-500">{trackData.department_name} &bull; {trackData.designation_title}</p>
                  </div>
                  <span className="rounded-full bg-blue-100 text-[#153e75] px-3 py-1 font-bold">{trackData.status}</span>
                </div>
                {trackData.can_edit && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <p className="font-semibold">Update Contact / Address</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input value={editContact} onChange={(e) => setEditContact(e.target.value)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5" />
                      <input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5" />
                    </div>
                    <button type="button" onClick={handleUpdateTracked} className="rounded bg-[#153e75] px-3 py-1.5 font-semibold text-white">
                      Save Corrections
                    </button>
                    {trackSaved && <p className="text-emerald-700 font-semibold">{trackSaved}</p>}
                  </div>
                )}
                <div>
                  <p className="font-semibold mb-1.5">Status Timeline</p>
                  <ul className="space-y-1">
                    {trackData.status_history.map((h) => (
                      <li key={h.id} className="text-[11px] text-slate-600">
                        <strong>{h.to_status}</strong> — {new Date(h.created_at).toLocaleString()} {h.note ? `(${h.note})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
