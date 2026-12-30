"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import { apiFetch, ApiError, ensureCsrfToken } from "@/lib/api";
import { DynamicFormGrid, GridField } from "@/components/forms/DynamicFormGrid";
import { ExperienceEditor, type ExperienceItem } from "@/components/forms/ExperienceEditor";
import {
  CascadingLocationSelector,
  LanguagesMultiSelect,
  SearchableCombobox,
  type LanguageSelection,
  type LocationValue,
} from "@/components/forms/MasterSelectors";
import {
  AddressInput,
  AlphabetInput,
  CalculatedAgeField,
  DEFAULT_TITLES,
  EmailInput,
  MasterDropdown,
  NumericInput,
  PhoneInput,
  SegmentedDateInput,
  SmartTextInput,
  TitleFirstNameInput,
} from "@/components/forms/SmartInputs";
import { composeFullName, validatePinCode } from "@/lib/validators";

interface JobOpeningDto {
  id: number;
  title: string;
  code: string;
  department: number;
  department_name: string;
  designation: number;
  designation_title: string;
  employment_type: string;
  vacancies: number;
  qualifications_required: string;
  require_dob?: boolean;
  require_email?: boolean;
  require_resume?: boolean;
}

interface QualRow {
  degree_type: string;
  subject: string;
  year: string;
  college: string;
  university: string;
  reg_no: string;
  reg_date: string;
}

interface InstDto {
  id: number;
  official_name: string;
  institution_type: string;
  affiliated_university: string;
  location_label: string;
}

interface MasterItemDto {
  id: number;
  code: string;
  name: string;
  metadata?: { qualifications?: string[] };
}

const STEPS = [
  { num: 1, label: "1. Personal Details" },
  { num: 2, label: "2. Qualification & Experience" },
  { num: 3, label: "3. Employment & Position" },
  { num: 4, label: "4. Documents" },
  { num: 5, label: "5. Review & Submit" },
];

function PublicApplyInner() {
  const searchParams = useSearchParams();
  const jobParam = searchParams.get("job") || "";
  const sourceParam = searchParams.get("source") || "";
  const draftParam = searchParams.get("draft") || "";

  const [tab, setTab] = useState<"apply" | "track">("apply");
  const [step, setStep] = useState(1);

  const [meta, setMeta] = useState<{
    public_apply_enabled: boolean;
    privacy_notice_text: string;
    job_openings: JobOpeningDto[];
    requested_job_status?: { requested: string; found: boolean; closed: boolean; job?: { title: string; code: string } };
    departments: { id: number; name: string; code: string }[];
    designations: { id: number; title: string; code: string }[];
  } | null>(null);

  const [publicMasters, setPublicMasters] = useState<Record<string, MasterItemDto[]>>({});
  const [mastersError, setMastersError] = useState<string | null>(null);
  const [indiaStates, setIndiaStates] = useState<{ id: number; name: string }[]>([]);
  const [institutionsDir, setInstitutionsDir] = useState<InstDto[]>([]);

  // Step 1 — Personal
  const [salutation, setSalutation] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("");
  const [motherTongue, setMotherTongue] = useState("");
  const [languagesKnown, setLanguagesKnown] = useState<LanguageSelection[]>([]);
  const [nationality, setNationality] = useState("Indian");
  const [showOptionalFamily, setShowOptionalFamily] = useState(false);
  const [fatherName, setFatherName] = useState("");
  const [motherName, setMotherName] = useState("");
  const [mobile, setMobile] = useState("");
  const [altMobile, setAltMobile] = useState("");
  const [email, setEmail] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("");
  const [guardianContact, setGuardianContact] = useState("");

  const [presentLocation, setPresentLocation] = useState<LocationValue>({});
  const [presentAddress, setPresentAddress] = useState("");
  const [presentPin, setPresentPin] = useState("");
  const [sameAsPresent, setSameAsPresent] = useState(false);
  const [permanentLocation, setPermanentLocation] = useState<LocationValue>({});
  const [permanentAddress, setPermanentAddress] = useState("");
  const [permanentPin, setPermanentPin] = useState("");
  const [birthLocation, setBirthLocation] = useState<LocationValue>({});

  // Step 2 — Qualification & Experience
  const [profession, setProfession] = useState("");
  const [highestQualification, setHighestQualification] = useState("");
  const [specialisation, setSpecialisation] = useState("");
  const [medicalCouncil, setMedicalCouncil] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [regState, setRegState] = useState("");
  const [regDate, setRegDate] = useState("");
  const [regValidUntil, setRegValidUntil] = useState("");
  const [qualifications, setQualifications] = useState<QualRow[]>([]);
  const [experienceType, setExperienceType] = useState<"Fresher" | "Experienced" | "">("");
  const [experiences, setExperiences] = useState<ExperienceItem[]>([]);

  // Step 3 — Employment & Applying Position
  const [jobOpeningId, setJobOpeningId] = useState("");
  const [preferredDept, setPreferredDept] = useState("");
  const [preferredDesig, setPreferredDesig] = useState("");
  const [noticePeriod, setNoticePeriod] = useState("");
  const [availableJoiningDate, setAvailableJoiningDate] = useState("");
  const [academicSummary, setAcademicSummary] = useState("");

  // Step 4 — Documents
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [certFile, setCertFile] = useState<File | null>(null);

  // Step 5 — Consent, Draft & Submission
  const [infoConfirmed, setInfoConfirmed] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [draftToken, setDraftToken] = useState(draftParam);
  const [draftSavedNotice, setDraftSavedNotice] = useState("");

  const [submitted, setSubmitted] = useState<{
    reference_number: string;
    tracking_token: string;
    status: string;
    submitted_at: string;
    candidate_name: string;
    position_label: string;
  } | null>(null);

  // Track Application
  const [trackRef, setTrackRef] = useState("");
  const [trackToken, setTrackToken] = useState("");
  const [trackResult, setTrackResult] = useState<{
    reference_number: string;
    status: string;
    department_name: string;
    designation_title: string;
    submitted_at: string;
    timeline?: { to_status: string; note: string; created_at: string }[];
    status_history?: { to_status: string; note: string; created_at: string }[];
  } | null>(null);
  const [trackError, setTrackError] = useState("");

  const loadPublicMasters = () => {
    setMastersError(null);
    apiFetch<{ masters: Record<string, MasterItemDto[]> }>("/public/masters/")
      .then((res) => {
        setMastersError(null);
        setPublicMasters(res.masters || {});
      })
      .catch(() => setMastersError("Unable to load qualifications. Please retry."));
  };

  // Load public metadata, masters, states, and institutions
  useEffect(() => {
    const metaQs = jobParam ? `?job=${encodeURIComponent(jobParam)}` : "";
    apiFetch<typeof meta>(`/recruitment/public/meta/${metaQs}`)
      .then((res) => {
        setMeta(res);
        if (jobParam && res?.job_openings) {
          const matched = res.job_openings.find(
            (j) => j.code.toLowerCase() === jobParam.toLowerCase() || String(j.id) === jobParam
          );
          if (matched) {
            setJobOpeningId(String(matched.id));
            setPreferredDept(String(matched.department));
            setPreferredDesig(String(matched.designation));
          }
        }
      })
      .catch(() => {});

    apiFetch<{ masters: Record<string, MasterItemDto[]> }>("/public/masters/")
      .then((res) => {
        setMastersError(null);
        setPublicMasters(res.masters || {});
      })
      .catch(() => setMastersError("Unable to load qualifications. Please retry."));

    apiFetch<{ id: number; name: string }[]>("/public/locations/states/?country_code=IN")
      .then(setIndiaStates)
      .catch(() => {});

    apiFetch<InstDto[]>("/public/institutions/")
      .then(setInstitutionsDir)
      .catch(() => {});
  }, [jobParam]);

  // Resume draft if ?draft=<token>
  useEffect(() => {
    if (!draftParam) return;
    apiFetch<{ draft_token: string; current_step: number; payload: Record<string, unknown> }>(
      `/recruitment/public/drafts/${encodeURIComponent(draftParam)}/`
    )
      .then((res) => {
        const p = res.payload || {};
        if (typeof p.salutation === "string") setSalutation(p.salutation);
        if (typeof p.firstName === "string") setFirstName(p.firstName);
        if (typeof p.lastName === "string") setLastName(p.lastName);
        if (typeof p.dob === "string") setDob(p.dob);
        if (typeof p.gender === "string") setGender(p.gender);
        if (typeof p.mobile === "string") setMobile(p.mobile);
        if (typeof p.email === "string") setEmail(p.email);
        if (typeof p.motherTongue === "string") setMotherTongue(p.motherTongue);
        if (Array.isArray(p.languagesKnown)) setLanguagesKnown(p.languagesKnown as LanguageSelection[]);
        if (typeof p.presentAddress === "string") setPresentAddress(p.presentAddress);
        if (typeof p.highestQualification === "string") setHighestQualification(p.highestQualification);
        if (typeof p.experienceType === "string") setExperienceType(p.experienceType as "Fresher" | "Experienced");
        if (Array.isArray(p.experiences)) setExperiences(p.experiences as ExperienceItem[]);
        if (Array.isArray(p.qualifications)) setQualifications(p.qualifications as QualRow[]);
        setDraftToken(res.draft_token);
        setStep(res.current_step || 1);
      })
      .catch(() => {});
  }, [draftParam]);

  const selectedJob = useMemo(
    () => meta?.job_openings.find((j) => String(j.id) === jobOpeningId) || null,
    [meta, jobOpeningId]
  );

  const handleJobChange = (val: string) => {
    setJobOpeningId(val);
    const j = meta?.job_openings.find((o) => String(o.id) === val);
    if (j) {
      setPreferredDept(String(j.department));
      setPreferredDesig(String(j.designation));
    }
  };

  const handleSameAddress = (checked: boolean) => {
    setSameAsPresent(checked);
    if (checked) {
      setPermanentLocation({ ...presentLocation });
      setPermanentAddress(presentAddress);
      setPermanentPin(presentPin);
    }
  };

  const missingMandatory = useMemo(() => {
    const missing: string[] = [];
    if (!firstName.trim()) missing.push("First Name");
    if (!mobile.trim()) missing.push("Mobile Number");
    if (!presentLocation.state_name && !presentAddress.trim()) missing.push("Current State");
    if (!presentLocation.city_name && !presentAddress.trim()) missing.push("Current City / Town");
    if (selectedJob?.require_dob && !dob) missing.push("Date of Birth");
    if (selectedJob?.require_email && !email.trim()) missing.push("Email");
    if (!highestQualification.trim()) missing.push("Highest Qualification");
    if (!experienceType) missing.push("Fresher / Experienced selection");
    if (experienceType === "Experienced" && experiences.length === 0) missing.push("At least one Experience entry");
    if (!preferredDept) missing.push("Preferred Department");
    if (!preferredDesig) missing.push("Preferred Designation");
    if (selectedJob?.require_resume && !resumeFile) missing.push("Resume / CV");
    return missing;
  }, [
    firstName,
    mobile,
    presentLocation,
    presentAddress,
    selectedJob,
    dob,
    email,
    highestQualification,
    experienceType,
    experiences.length,
    preferredDept,
    preferredDesig,
    resumeFile,
  ]);

  const handleSaveDraft = useCallback(async () => {
    try {
      const res = await apiFetch<{ draft_token: string }>("/recruitment/public/drafts/", {
        method: "POST",
        body: JSON.stringify({
          draft_token: draftToken || undefined,
          current_step: step,
          payload: {
            salutation,
            firstName,
            lastName,
            dob,
            gender,
            mobile,
            email,
            motherTongue,
            languagesKnown,
            presentAddress,
            highestQualification,
            experienceType,
            experiences,
            qualifications,
          },
        }),
      });
      setDraftToken(res.draft_token);
      setDraftSavedNotice(`${window.location.origin}/apply?draft=${res.draft_token}`);
    } catch {
      setSubmitError("Unable to save draft right now.");
    }
  }, [
    draftToken,
    step,
    salutation,
    firstName,
    lastName,
    dob,
    gender,
    mobile,
    email,
    motherTongue,
    languagesKnown,
    presentAddress,
    highestQualification,
    experienceType,
    experiences,
    qualifications,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (missingMandatory.length > 0) {
      setSubmitError(`Please complete required fields: ${missingMandatory.join(", ")}`);
      return;
    }
    if (!infoConfirmed || !consentAccepted) {
      setSubmitError("Please confirm both accuracy and privacy consent checkboxes.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const csrf = await ensureCsrfToken();
      const fd = new FormData();
      fd.append("salutation", salutation === "None" ? "" : salutation);
      fd.append("first_name", firstName.trim());
      fd.append("last_name", lastName.trim());
      fd.append("full_name", composeFullName(salutation, firstName, lastName));
      if (dob) fd.append("date_of_birth", dob);
      if (gender) fd.append("gender", gender);
      fd.append("contact_number", mobile.trim());
      if (altMobile.trim()) fd.append("alternate_mobile", altMobile.trim());
      if (email.trim()) fd.append("email", email.trim());
      if (fatherName.trim()) fd.append("father_name", fatherName.trim());
      if (motherName.trim()) fd.append("mother_name", motherName.trim());
      if (guardianName.trim()) fd.append("guardian_name", guardianName.trim());
      if (guardianRelationship.trim()) fd.append("guardian_relationship", guardianRelationship.trim());
      if (motherTongue.trim()) fd.append("mother_tongue", motherTongue.trim());
      fd.append("languages_known", JSON.stringify(languagesKnown));

      const builtPresent =
        presentAddress.trim() ||
        [presentLocation.city_name, presentLocation.district_name, presentLocation.state_name, presentLocation.country_name]
          .filter(Boolean)
          .join(", ");
      const builtPerm = sameAsPresent
        ? builtPresent
        : permanentAddress.trim() ||
          [permanentLocation.city_name, permanentLocation.district_name, permanentLocation.state_name, permanentLocation.country_name]
            .filter(Boolean)
            .join(", ");

      fd.append("present_address", builtPresent);
      fd.append("permanent_address", builtPerm);
      fd.append("present_location", JSON.stringify(presentLocation));
      fd.append("permanent_location", JSON.stringify(sameAsPresent ? presentLocation : permanentLocation));
      fd.append("birth_location", JSON.stringify(birthLocation));

      if (jobOpeningId) fd.append("job_opening", jobOpeningId);
      fd.append("preferred_department", preferredDept);
      fd.append("preferred_designation", preferredDesig);
      fd.append("application_source", sourceParam === "qr" ? "QR Code" : "Website");
      fd.append("experience_type", experienceType || "Fresher");
      fd.append("highest_qualification", highestQualification);
      if (specialisation) fd.append("specialisation", specialisation);
      if (medicalCouncil) fd.append("medical_council_name", medicalCouncil);
      if (regNumber) fd.append("medical_council_reg_no", regNumber);
      if (regState) fd.append("registration_state", regState);
      fd.append("academic_summary", academicSummary || `${highestQualification} ${specialisation}`.trim());
      fd.append("extra_payload", JSON.stringify({ profession, notice_period: noticePeriod, available_joining_date: availableJoiningDate, guardian_contact: guardianContact, nationality }));
      fd.append("qualifications", JSON.stringify(qualifications));
      fd.append("experiences", JSON.stringify(experienceType === "Experienced" ? experiences : []));
      fd.append("consent_accepted", "true");
      if (resumeFile) fd.append("resume", resumeFile);
      if (photoFile) fd.append("photo", photoFile);
      if (certFile) fd.append("certificate", certFile);

      const res = await fetch("/api/v1/recruitment/public/apply/", {
        method: "POST",
        headers: csrf ? { "X-CSRFToken": csrf } : {},
        body: fd,
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) {
        const firstKey = Object.keys(data)[0];
        const firstVal = firstKey ? data[firstKey] : "Submission failed.";
        throw new Error(typeof data.detail === "string" ? data.detail : Array.isArray(firstVal) ? String(firstVal[0]) : String(firstVal));
      }

      const deptName = meta?.departments.find((d) => String(d.id) === preferredDept)?.name || "";
      const desigTitle = meta?.designations.find((d) => String(d.id) === preferredDesig)?.title || "";
      setSubmitted({
        ...data,
        candidate_name: composeFullName(salutation, firstName, lastName),
        position_label: selectedJob ? `${selectedJob.title} (${deptName})` : `${desigTitle} (${deptName})`,
      });
      setTrackRef(data.reference_number);
      setTrackToken(data.tracking_token);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to submit application.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError("");
    setTrackResult(null);
    try {
      const data = await apiFetch<typeof trackResult>(
        `/recruitment/public/track/?reference=${encodeURIComponent(trackRef.trim())}&token=${encodeURIComponent(trackToken.trim())}`
      );
      setTrackResult(data);
    } catch (err) {
      setTrackError(err instanceof ApiError ? err.message : "Invalid reference or tracking token.");
    }
  };

  const downloadAcknowledgement = () => {
    if (!submitted) return;
    const text = [
      "VMCH — RECRUITMENT APPLICATION ACKNOWLEDGEMENT",
      "==============================================",
      `Application Reference : ${submitted.reference_number}`,
      `Tracking Token        : ${submitted.tracking_token}`,
      `Candidate Name        : ${submitted.candidate_name}`,
      `Applied Position      : ${submitted.position_label}`,
      `Status                : ${submitted.status}`,
      `Submitted At          : ${new Date(submitted.submitted_at).toLocaleString()}`,
      "",
      "Keep your Reference Number and Tracking Token safe to check status on /apply.",
      "NOVEA – Developed by Martin",
    ].join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${submitted.reference_number}_Acknowledgement.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ongoingExp = experiences.find((x) => x.is_ongoing);
  const jobClosedBanner = meta?.requested_job_status?.found && meta?.requested_job_status?.closed;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Institutional VMCH Header with high-contrast NOVEA branding */}
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border)] shadow-sm">
        <div className="w-[95%] max-w-[1440px] mx-auto px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/vmch-logo.svg" alt="VMCH Logo" className="h-10 w-10 object-contain shrink-0" />
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[#153e75] dark:text-blue-400 leading-tight">
                VMCH
              </h1>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Internal Administration &amp; Automation System · Recruitment Portal
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-900 text-white text-[11px]">
              <span className="font-bold tracking-wider">NOVEA</span>
              <span className="text-slate-300">Developed by Martin</span>
            </div>
            <button
              type="button"
              onClick={() => setTab("apply")}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition ${
                tab === "apply"
                  ? "bg-[#153e75] text-white"
                  : "border border-[var(--border)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              New Application
            </button>
            <button
              type="button"
              onClick={() => setTab("track")}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-semibold transition ${
                tab === "track"
                  ? "bg-[#153e75] text-white"
                  : "border border-[var(--border)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              Track / Review Application
            </button>
            <Link
              href="/login"
              className="px-3 py-1.5 rounded-[6px] border border-[var(--border)] text-xs font-semibold hover:bg-[var(--bg-subtle)]"
            >
              Staff Login
            </Link>
          </div>
        </div>
      </header>

      <main className="w-[95%] max-w-[1440px] mx-auto px-3 py-3 flex-1">
        {jobClosedBanner && (
          <div className="mb-3 rounded-[6px] border border-red-300 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              The requested vacancy (<strong>{meta?.requested_job_status?.job?.title || jobParam}</strong>) is closed or no longer accepting online applications. You may choose another active opening below.
            </span>
          </div>
        )}

        {tab === "track" ? (
          <div className="max-w-2xl mx-auto rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-4 space-y-4">
            <h2 className="text-sm font-bold text-[#153e75] dark:text-blue-400">Track Application Status</h2>
            <form onSubmit={handleTrack} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <input
                required
                placeholder="Reference (e.g. VMCH-APP-...)"
                value={trackRef}
                onChange={(e) => setTrackRef(e.target.value)}
                className="h-[36px] px-2.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)]"
              />
              <input
                required
                placeholder="Tracking Token"
                value={trackToken}
                onChange={(e) => setTrackToken(e.target.value)}
                className="h-[36px] px-2.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] font-mono"
              />
              <button
                type="submit"
                className="h-[36px] inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#153e75] text-white font-semibold"
              >
                <Search className="w-3.5 h-3.5" /> Check Status
              </button>
            </form>
            {trackError && <p className="text-xs text-red-600">{trackError}</p>}
            {trackResult && (
              <div className="rounded-[6px] border border-[var(--border)] p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{trackResult.reference_number}</strong>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#153e75] font-semibold">
                    {trackResult.status}
                  </span>
                </div>
                <p className="text-[var(--text-muted)]">
                  {trackResult.department_name} · {trackResult.designation_title}
                </p>
                <div className="space-y-1 pt-2 border-t border-[var(--border)]">
                  {(trackResult.timeline || trackResult.status_history || []).map((t, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span>
                        <strong>{t.to_status}</strong> {t.note ? `— ${t.note}` : ""}
                      </span>
                      <span className="text-[var(--text-muted)] shrink-0">
                        {new Date(t.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : submitted ? (
          <div className="max-w-2xl mx-auto rounded-[6px] border border-emerald-300 bg-[var(--bg-surface)] p-5 space-y-4 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
              Application Submitted Successfully
            </h2>
            <div className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3 text-xs text-left space-y-1.5">
              <p><strong>Reference Number:</strong> <span className="font-mono">{submitted.reference_number}</span></p>
              <p><strong>Tracking Token:</strong> <span className="font-mono break-all">{submitted.tracking_token}</span></p>
              <p><strong>Candidate Name:</strong> {submitted.candidate_name}</p>
              <p><strong>Applied Position:</strong> {submitted.position_label}</p>
              <p><strong>Submission Date:</strong> {new Date(submitted.submitted_at).toLocaleString()}</p>
              <p><strong>Current Status:</strong> {submitted.status}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 text-xs">
              <button
                type="button"
                onClick={downloadAcknowledgement}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-3 py-2 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Download Acknowledgement
              </button>
              <button
                type="button"
                onClick={() => setTab("track")}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#153e75] text-white px-3 py-2 font-semibold"
              >
                <Search className="w-3.5 h-3.5" /> Track Application
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(null);
                  setStep(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-3 py-2 font-semibold"
              >
                Return to Home
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {/* 5-Step Progress Navigation */}
            <nav aria-label="Application steps" className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {STEPS.map((s) => {
                const active = step === s.num;
                const done = step > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    data-testid={`apply-step-${s.num}`}
                    onClick={() => setStep(s.num)}
                    className={`flex items-center gap-2 rounded-[6px] border px-2.5 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "border-[#153e75] bg-[#153e75] text-white"
                        : done
                        ? "border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                        : "border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold bg-black/10 shrink-0">
                      {done ? <Check className="w-3 h-3" /> : s.num}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </button>
                );
              })}
            </nav>

            {step === 1 && (
              <div className="space-y-2.5">
                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section A — Basic Information
                  </h2>
                  <DynamicFormGrid>
                    <GridField width="firstName60">
                      <TitleFirstNameInput
                        title={salutation}
                        firstName={firstName}
                        titleOptions={DEFAULT_TITLES}
                        required
                        onTitleChange={setSalutation}
                        onFirstNameChange={setFirstName}
                      />
                    </GridField>
                    <GridField width="lastName40">
                      <AlphabetInput label="Last Name" value={lastName} onChange={setLastName} placeholder="Surname / Initial" />
                    </GridField>
                    <GridField width="dob">
                      <SegmentedDateInput label="DOB" required={Boolean(selectedJob?.require_dob)} value={dob} onChange={setDob} />
                    </GridField>
                    <GridField width="age">
                      <CalculatedAgeField dob={dob} />
                    </GridField>
                    <GridField width="quarter">
                      <MasterDropdown
                        label="Gender"
                        value={gender}
                        onChange={setGender}
                        options={["Male", "Female", "Other"].map((g) => ({ value: g, label: g }))}
                      />
                    </GridField>
                    <GridField width="quarter">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Mother Tongue -</span>
                        <SearchableCombobox
                          ariaLabel="Mother Tongue"
                          value={motherTongue}
                          onChange={setMotherTongue}
                          options={(publicMasters.language || []).map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="quarter">
                      <SmartTextInput label="Nationality" value={nationality} onChange={setNationality} />
                    </GridField>
                    <GridField width="full">
                      <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0 sm:pt-1.5">Languages Known -</span>
                        <LanguagesMultiSelect
                          value={languagesKnown}
                          onChange={setLanguagesKnown}
                          options={(publicMasters.language || []).map((m) => ({ code: m.code, name: m.name }))}
                        />
                      </div>
                    </GridField>
                  </DynamicFormGrid>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOptionalFamily((v) => !v)}
                      className="text-xs font-semibold text-[#153e75] dark:text-blue-400"
                    >
                      {showOptionalFamily ? "Hide" : "+ Add"} Optional Family Details (Father / Mother)
                    </button>
                    {showOptionalFamily && (
                      <div className="mt-2">
                        <DynamicFormGrid>
                          <GridField width="half">
                            <AlphabetInput label="Father's Name" value={fatherName} onChange={setFatherName} />
                          </GridField>
                          <GridField width="half">
                            <AlphabetInput label="Mother's Name" value={motherName} onChange={setMotherName} />
                          </GridField>
                        </DynamicFormGrid>
                      </div>
                    )}
                  </div>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section B — Contact Information
                  </h2>
                  <DynamicFormGrid>
                    <GridField width="third">
                      <PhoneInput label="Mobile Number" required value={mobile} onChange={setMobile} />
                    </GridField>
                    <GridField width="third">
                      <PhoneInput label="Alternate Mobile" value={altMobile} onChange={setAltMobile} />
                    </GridField>
                    <GridField width="third">
                      <EmailInput label="Email" required={Boolean(selectedJob?.require_email)} value={email} onChange={setEmail} />
                    </GridField>
                    <GridField width="third">
                      <AlphabetInput label="Guardian Name" value={guardianName} onChange={setGuardianName} />
                    </GridField>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Relationship -</span>
                        <SearchableCombobox
                          ariaLabel="Guardian Relationship"
                          value={guardianRelationship}
                          onChange={setGuardianRelationship}
                          options={(publicMasters.relationship || []).map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="third">
                      <PhoneInput label="Guardian Contact" value={guardianContact} onChange={setGuardianContact} />
                    </GridField>
                  </DynamicFormGrid>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section C — Present Address
                  </h2>
                  <DynamicFormGrid>
                    <GridField width="full">
                      <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0 sm:pt-1.5">Location * -</span>
                        <CascadingLocationSelector
                          prefix="apply-present"
                          apiBase="/public"
                          autoDefault={!draftParam}
                          value={presentLocation}
                          onChange={setPresentLocation}
                        />
                      </div>
                    </GridField>
                    <GridField width="half">
                      <AddressInput label="Address" value={presentAddress} onChange={setPresentAddress} />
                    </GridField>
                    <GridField width="small">
                      <NumericInput
                        label="PIN Code"
                        maxLength={6}
                        value={presentPin}
                        error={validatePinCode(presentPin, presentLocation.country_name || "India")}
                        onChange={setPresentPin}
                      />
                    </GridField>
                  </DynamicFormGrid>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-1">
                    <h2 className="text-[14.5px] font-bold">Section D — Permanent Address</h2>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameAsPresent}
                        onChange={(e) => handleSameAddress(e.target.checked)}
                        className="h-3.5 w-3.5"
                      />
                      Same as Present Address
                    </label>
                  </div>
                  <DynamicFormGrid>
                    <GridField width="full">
                      <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0 sm:pt-1.5">Location -</span>
                        <CascadingLocationSelector
                          prefix="apply-perm"
                          apiBase="/public"
                          autoDefault={!draftParam}
                          disabled={sameAsPresent}
                          value={sameAsPresent ? presentLocation : permanentLocation}
                          onChange={setPermanentLocation}
                        />
                      </div>
                    </GridField>
                    <GridField width="half">
                      <AddressInput
                        label="Address"
                        value={sameAsPresent ? presentAddress : permanentAddress}
                        onChange={setPermanentAddress}
                      />
                    </GridField>
                    <GridField width="small">
                      <NumericInput
                        label="PIN Code"
                        maxLength={6}
                        value={sameAsPresent ? presentPin : permanentPin}
                        onChange={setPermanentPin}
                      />
                    </GridField>
                  </DynamicFormGrid>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section E — Place of Birth (Optional)
                  </h2>
                  <CascadingLocationSelector
                    prefix="apply-pob"
                    apiBase="/public"
                    autoDefault={!draftParam}
                    value={birthLocation}
                    onChange={setBirthLocation}
                  />
                </section>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-2.5">
                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section A — Professional Information
                  </h2>
                  <DynamicFormGrid>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Profession -</span>
                        <SearchableCombobox
                          ariaLabel="Profession"
                          value={profession}
                          onChange={setProfession}
                          options={(publicMasters.profession || []).map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Highest Qualification * -</span>
                        <SearchableCombobox
                          inputId="apply-qual-select"
                          ariaLabel="Highest Qualification"
                          value={highestQualification}
                          onChange={setHighestQualification}
                          error={mastersError}
                          onRetry={loadPublicMasters}
                          options={(publicMasters.qualification || []).map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Specialisation -</span>
                        <SearchableCombobox
                          ariaLabel="Specialisation"
                          value={specialisation}
                          onChange={setSpecialisation}
                          options={(publicMasters.specialization || [])
                            .filter((m) => {
                              const allowed = m.metadata?.qualifications;
                              if (!highestQualification || !allowed || allowed.length === 0) return true;
                              return allowed.some((a) => a.toLowerCase() === highestQualification.toLowerCase());
                            })
                            .map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Medical Council -</span>
                        <SearchableCombobox
                          ariaLabel="Medical Council"
                          value={medicalCouncil}
                          onChange={setMedicalCouncil}
                          options={(publicMasters.medical_council || []).map((m) => ({ value: m.name, label: m.name }))}
                          placeholder="Select..."
                        />
                      </div>
                    </GridField>
                    <GridField width="third">
                      <SmartTextInput label="Registration No." value={regNumber} onChange={setRegNumber} />
                    </GridField>
                    <GridField width="third">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                        <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">Registration State -</span>
                        <SearchableCombobox
                          ariaLabel="Registration State"
                          value={regState}
                          onChange={setRegState}
                          options={indiaStates.map((s) => ({ value: s.name, label: s.name }))}
                          placeholder="Select state..."
                        />
                      </div>
                    </GridField>
                    <GridField width="dob">
                      <SegmentedDateInput label="Reg. Date" value={regDate} onChange={setRegDate} />
                    </GridField>
                    <GridField width="dob">
                      <SegmentedDateInput label="Valid Until" allowFuture value={regValidUntil} onChange={setRegValidUntil} />
                    </GridField>
                  </DynamicFormGrid>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-1">
                    <h2 className="text-[14.5px] font-bold">Section B — Educational Qualifications</h2>
                    <button
                      type="button"
                      onClick={() =>
                        setQualifications((q) => [
                          ...q,
                          { degree_type: "md_ms", subject: "", year: "", college: "", university: "", reg_no: "", reg_date: "" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-[6px] bg-[#153e75] px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Qualification
                    </button>
                  </div>
                  {qualifications.map((q, idx) => (
                    <div key={idx} className="rounded-[6px] border border-[var(--border)] p-2.5 space-y-2">
                      <div className="flex justify-between text-xs">
                        <strong>Qualification #{idx + 1}</strong>
                        <button
                          type="button"
                          onClick={() => setQualifications((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                      <DynamicFormGrid>
                        <GridField width="third">
                          <MasterDropdown
                            label="Degree"
                            value={q.degree_type}
                            onChange={(v) => setQualifications((p) => p.map((r, i) => (i === idx ? { ...r, degree_type: v } : r)))}
                            options={[
                              { value: "mbbs", label: "MBBS" },
                              { value: "md_ms", label: "MD / MS" },
                              { value: "dm_mch", label: "DM / MCh" },
                              { value: "phd", label: "PhD" },
                            ]}
                          />
                        </GridField>
                        <GridField width="third">
                          <SmartTextInput
                            label="Specialisation"
                            value={q.subject}
                            onChange={(v) => setQualifications((p) => p.map((r, i) => (i === idx ? { ...r, subject: v } : r)))}
                          />
                        </GridField>
                        <GridField width="small">
                          <NumericInput
                            label="Year"
                            maxLength={4}
                            value={q.year}
                            onChange={(v) => setQualifications((p) => p.map((r, i) => (i === idx ? { ...r, year: v } : r)))}
                          />
                        </GridField>
                        <GridField width="half">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                            <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">College -</span>
                            <SearchableCombobox
                              ariaLabel={`Qualification ${idx + 1} College`}
                              value={q.college}
                              onChange={(v, opt) => {
                                const m = institutionsDir.find((inst) => inst.official_name === (opt?.label || v));
                                setQualifications((p) =>
                                  p.map((r, i) =>
                                    i === idx
                                      ? { ...r, college: opt?.label || v, university: m?.affiliated_university || r.university }
                                      : r
                                  )
                                );
                              }}
                              options={institutionsDir
                                .filter((i) => i.institution_type !== "University")
                                .map((i) => ({ value: i.official_name, label: i.official_name, sublabel: i.location_label }))}
                              placeholder="Search college..."
                              allowCustomFallback
                              customFallbackLabel="Other / Institution Not Listed"
                            />
                          </div>
                        </GridField>
                        <GridField width="half">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 w-full">
                            <span className="text-[13px] font-semibold whitespace-nowrap shrink-0">University -</span>
                            <SearchableCombobox
                              ariaLabel={`Qualification ${idx + 1} University`}
                              value={q.university}
                              onChange={(v, opt) =>
                                setQualifications((p) => p.map((r, i) => (i === idx ? { ...r, university: opt?.label || v } : r)))
                              }
                              options={institutionsDir
                                .filter((i) => i.institution_type === "University")
                                .map((i) => ({ value: i.official_name, label: i.official_name, sublabel: i.location_label }))}
                              placeholder="Search university..."
                              allowCustomFallback
                            />
                          </div>
                        </GridField>
                      </DynamicFormGrid>
                    </div>
                  ))}
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section C — Experience Type *
                  </h2>
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    {(["Fresher", "Experienced"] as const).map((t) => (
                      <label
                        key={t}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-[6px] border cursor-pointer ${
                          experienceType === t ? "border-[#153e75] bg-[#153e75]/10 text-[#153e75]" : "border-[var(--border)]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="experienceType"
                          checked={experienceType === t}
                          onChange={() => setExperienceType(t)}
                        />
                        {t}
                      </label>
                    ))}
                  </div>
                </section>

                {experienceType === "Experienced" && (
                  <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                    <ExperienceEditor
                      experiences={experiences}
                      onChange={setExperiences}
                      departments={meta?.departments || []}
                      institutionOptions={institutionsDir.map((i) => ({
                        value: i.official_name,
                        label: i.official_name,
                        sublabel: i.location_label,
                      }))}
                      showPgResidency
                      showVerificationColumn={false}
                      addButtonLabel="Add Experience"
                      onValidateServer={async (candidateList) => {
                        try {
                          await apiFetch("/recruitment/public/validate-experience/", {
                            method: "POST",
                            body: JSON.stringify({ experiences: candidateList }),
                          });
                          return null;
                        } catch (err) {
                          return err instanceof Error ? err.message : "Invalid experience dates.";
                        }
                      }}
                    />
                  </section>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-2.5">
                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Section A — Applying Position
                  </h2>
                  <DynamicFormGrid>
                    <GridField width="third">
                      <MasterDropdown
                        label="Job Opening"
                        value={jobOpeningId}
                        onChange={handleJobChange}
                        options={[
                          { value: "", label: "General Application" },
                          ...(meta?.job_openings || []).map((j) => ({
                            value: String(j.id),
                            label: `${j.title} (${j.department_name})`,
                          })),
                        ]}
                      />
                    </GridField>
                    <GridField width="third">
                      <MasterDropdown
                        label="Department"
                        required
                        disabled={Boolean(selectedJob)}
                        value={preferredDept}
                        onChange={setPreferredDept}
                        options={(meta?.departments || []).map((d) => ({ value: String(d.id), label: d.name }))}
                      />
                    </GridField>
                    <GridField width="third">
                      <MasterDropdown
                        label="Designation"
                        required
                        disabled={Boolean(selectedJob)}
                        value={preferredDesig}
                        onChange={setPreferredDesig}
                        options={(meta?.designations || []).map((d) => ({ value: String(d.id), label: d.title }))}
                      />
                    </GridField>
                    <GridField width="full">
                      <SmartTextInput
                        label="Academic Summary"
                        value={academicSummary}
                        onChange={setAcademicSummary}
                        placeholder="Brief summary of publications, teaching & clinical background"
                      />
                    </GridField>
                  </DynamicFormGrid>
                </section>

                {experienceType === "Experienced" && (
                  <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2">
                    <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                      Section B &amp; C — Current Employment &amp; Career Progression
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="rounded border border-[var(--border)] p-2">
                        <span className="text-[var(--text-muted)] block">Current Designation</span>
                        <strong>{ongoingExp?.designation || "Not currently working"}</strong>
                      </div>
                      <div className="rounded border border-[var(--border)] p-2">
                        <span className="text-[var(--text-muted)] block">Current Institution</span>
                        <strong>{ongoingExp?.institution || "—"}</strong>
                      </div>
                      <div className="rounded border border-[var(--border)] p-2">
                        <span className="text-[var(--text-muted)] block">Current Department</span>
                        <strong>{ongoingExp?.department || "—"}</strong>
                      </div>
                    </div>
                    <DynamicFormGrid>
                      <GridField width="third">
                        <SmartTextInput label="Notice Period" value={noticePeriod} onChange={setNoticePeriod} placeholder="e.g. 30 Days" />
                      </GridField>
                      <GridField width="dob">
                        <SegmentedDateInput label="Available From" allowFuture value={availableJoiningDate} onChange={setAvailableJoiningDate} />
                      </GridField>
                    </DynamicFormGrid>
                  </section>
                )}
              </div>
            )}

            {step === 4 && (
              <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-3">
                <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                  Supporting Documents (PDF / PNG / JPEG, max 5 MB each)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {[
                    {
                      label: `Resume / CV ${selectedJob?.require_resume ? "*" : "(Optional)"}`,
                      file: resumeFile,
                      setFile: setResumeFile,
                      accept: ".pdf,.png,.jpg,.jpeg",
                    },
                    {
                      label: "Profile Photograph (Optional)",
                      file: photoFile,
                      setFile: setPhotoFile,
                      accept: ".png,.jpg,.jpeg",
                    },
                    {
                      label: "Qualification / Registration Certificates (Optional)",
                      file: certFile,
                      setFile: setCertFile,
                      accept: ".pdf,.png,.jpg,.jpeg",
                    },
                  ].map((doc, i) => (
                    <div key={i} className="rounded-[6px] border border-[var(--border)] p-3 space-y-2">
                      <p className="font-semibold flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#153e75]" /> {doc.label}
                      </p>
                      <label className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 py-1.5 cursor-pointer hover:bg-[var(--bg-subtle)]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{doc.file ? "Replace File" : "Choose File"}</span>
                        <input
                          type="file"
                          accept={doc.accept}
                          className="hidden"
                          onChange={(e) => doc.setFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      {doc.file && (
                        <div className="flex items-center justify-between gap-2 text-[11px] bg-[var(--bg-subtle)] px-2 py-1 rounded">
                          <span className="truncate">{doc.file.name} ({Math.round(doc.file.size / 1024)} KB)</span>
                          <button type="button" onClick={() => doc.setFile(null)} className="text-red-600 font-semibold">
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {step === 5 && (
              <div className="space-y-2.5">
                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
                  <h2 className="text-[14.5px] font-bold border-b border-[var(--border)] pb-1">
                    Application Summary &amp; Submission
                  </h2>
                  {missingMandatory.length > 0 && (
                    <div className="rounded-[6px] border border-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-amber-800 dark:text-amber-300">
                      <strong>Missing mandatory fields:</strong> {missingMandatory.join(", ")}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="rounded border border-[var(--border)] p-2.5 space-y-1">
                      <div className="flex justify-between">
                        <strong>Personal &amp; Contact</strong>
                        <button type="button" onClick={() => setStep(1)} className="text-[#153e75] font-semibold inline-flex items-center gap-1">
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      </div>
                      <p>Name: {composeFullName(salutation, firstName, lastName) || "—"}</p>
                      <p>Mobile: {mobile || "—"} | Email: {email || "—"}</p>
                      <p>Location: {[presentLocation.city_name, presentLocation.state_name, presentLocation.country_name].filter(Boolean).join(", ") || presentAddress || "—"}</p>
                    </div>
                    <div className="rounded border border-[var(--border)] p-2.5 space-y-1">
                      <div className="flex justify-between">
                        <strong>Qualification &amp; Experience</strong>
                        <button type="button" onClick={() => setStep(2)} className="text-[#153e75] font-semibold inline-flex items-center gap-1">
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      </div>
                      <p>Highest Qualification: {highestQualification || "—"} {specialisation ? `(${specialisation})` : ""}</p>
                      <p>Experience Type: {experienceType || "—"} ({experiences.length} periods)</p>
                      <p>Qualifications Added: {qualifications.length}</p>
                    </div>
                  </div>
                </section>

                <section className="rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
                  <p className="text-[var(--text-muted)]">{meta?.privacy_notice_text}</p>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input type="checkbox" checked={infoConfirmed} onChange={(e) => setInfoConfirmed(e.target.checked)} />
                    I confirm that the information provided is accurate to the best of my knowledge.
                  </label>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input type="checkbox" checked={consentAccepted} onChange={(e) => setConsentAccepted(e.target.checked)} />
                    I consent to the institution processing my information for recruitment purposes.
                  </label>
                  {submitError && <p className="text-red-600 font-semibold">{submitError}</p>}
                  {draftSavedNotice && (
                    <p className="text-emerald-700 dark:text-emerald-400">
                      Draft saved securely! Resume URL: <span className="font-mono break-all">{draftSavedNotice}</span>
                    </p>
                  )}
                </section>
              </div>
            )}

            {/* Bottom Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-subtle)]"
              >
                <BookmarkCheck className="w-3.5 h-3.5" /> Save &amp; Continue Later
              </button>

              <div className="flex items-center gap-2">
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s - 1)}
                    className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Previous
                  </button>
                )}
                {step < 5 ? (
                  <button
                    type="button"
                    data-testid="apply-next-btn"
                    onClick={() => setStep((s) => s + 1)}
                    className="inline-flex items-center gap-1 rounded-[6px] bg-[#153e75] px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Next <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    data-testid="apply-submit-btn"
                    disabled={submitting || missingMandatory.length > 0 || !infoConfirmed || !consentAccepted}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    <Send className="w-3.5 h-3.5" /> {submitting ? "Submitting..." : "Submit Application"}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

export default function PublicApplyPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs">Loading Recruitment Portal...</div>}>
      <PublicApplyInner />
    </Suspense>
  );
}
