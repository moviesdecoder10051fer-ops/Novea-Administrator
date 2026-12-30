"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import { DocumentUploadChecklist, type EmployeeDocItem } from "@/components/forms/DocumentUploadChecklist";
import { DynamicFormGrid, GridField } from "@/components/forms/DynamicFormGrid";
import { EmployeeSummaryPreview } from "@/components/forms/EmployeeSummaryPreview";
import { PromotionTimeline, type PromotionRecord } from "@/components/forms/PromotionTimeline";
import { FacultyDeclarationSection } from "@/components/declarations/FacultyDeclarationSection";
import {
  AddressInput,
  AlphabetInput,
  CalculatedAgeField,
  CalculatedExperienceField,
  DEFAULT_TITLES,
  EmailInput,
  MasterDropdown,
  NumericInput,
  PhoneInput,
  SecureIdentifierInput,
  SegmentedDateInput,
  SmartTextInput,
  TitleFirstNameInput,
} from "@/components/forms/SmartInputs";
import { apiFetch } from "@/lib/api";
import {
  calculateCalendarDuration,
  composeFullName,
  stripDuplicateTitle,
  validateAadhaar,
  validateAbha,
  validateEmailAddress,
  validateMobileNumber,
  validatePan,
  validatePersonName,
  validatePinCode,
} from "@/lib/validators";
import type { Department, DepartmentUnit, Designation, Employee } from "@/types";

interface QualificationRow {
  degree_type: string;
  subject: string;
  passing_year: string;
  college_name: string;
  university_name: string;
}

interface ExperienceRow {
  institution: string;
  department: string;
  designation: string;
  role_key: string;
  from_date: string;
  to_date: string;
  is_ongoing: boolean;
}

interface RegistrationPayload {
  personal: {
    salutation: string;
    first_name: string;
    last_name: string;
    full_name: string;
    father_name: string;
    mother_name: string;
    spouse_name: string;
    date_of_birth: string;
    gender: string;
    blood_group: string;
    marital_status: string;
    nationality: string;
    religion: string;
    mother_tongue: string;
    place_of_birth: string;
    languages_known: string;
  };
  contact: {
    contact_number: string;
    alternate_mobile: string;
    email: string;
    emergency_contact_name: string;
    emergency_relationship: string;
    emergency_mobile: string;
  };
  address: {
    present_address: string;
    present_city: string;
    present_district: string;
    present_state: string;
    present_pin: string;
    present_country: string;
    same_as_present: boolean;
    permanent_address: string;
    permanent_city: string;
    permanent_district: string;
    permanent_state: string;
    permanent_pin: string;
    permanent_country: string;
  };
  profession: {
    profession: string;
    highest_qualification: string;
    specialisation: string;
    medical_council_name: string;
    medical_council_reg_no: string;
    registration_state: string;
    registration_date: string;
    registration_validity: string;
    registration_status: string;
  };
  qualifications: QualificationRow[];
  experiences: ExperienceRow[];
  employment: {
    employee_id: string;
    department: string;
    designation: string;
    unit: string;
    employee_category: string;
    nature_of_employment: string;
    employment_type: string;
    full_part_time: string;
    employment_status: string;
    is_teaching: boolean;
    date_of_joining: string;
    current_position_joining_date: string;
    reporting_officer: string;
    appointment_order_no: string;
    appointment_order_date: string;
    relieving_date: string;
    retirement_date: string;
    reason_for_leaving: string;
    nmc_teq_status: string;
    faculty_category: string;
    report_eligible: boolean;
  };
  identifiers: {
    aebas_id: string;
    hpr_id: string;
    abha_id: string;
    pan: string;
    aadhaar: string;
    other_id_type: string;
  };
  declaration: {
    academic_year: string;
    financial_year: string;
    met_training: string;
    publications_count: string;
    remarks: string;
  };
}

interface DraftSummary {
  id: number;
  draft_ref: string;
  current_step: number;
  payload: Partial<RegistrationPayload>;
  reviewed_confirmed: boolean;
  version: number;
  updated_at: string;
}

const STEPS = [
  { num: 1, short: "1. Personal Details" },
  { num: 2, short: "2. Profession & Exp" },
  { num: 3, short: "3. Designation & Promotion" },
  { num: 4, short: "4. Documents & IDs" },
  { num: 5, short: "5. Summary & PDF" },
];

const EMPTY_PAYLOAD = (): RegistrationPayload => ({
  personal: {
    salutation: "",
    first_name: "",
    last_name: "",
    full_name: "",
    father_name: "",
    mother_name: "",
    spouse_name: "",
    date_of_birth: "",
    gender: "",
    blood_group: "",
    marital_status: "",
    nationality: "Indian",
    religion: "",
    mother_tongue: "",
    place_of_birth: "",
    languages_known: "",
  },
  contact: {
    contact_number: "",
    alternate_mobile: "",
    email: "",
    emergency_contact_name: "",
    emergency_relationship: "",
    emergency_mobile: "",
  },
  address: {
    present_address: "",
    present_city: "",
    present_district: "",
    present_state: "Puducherry",
    present_pin: "",
    present_country: "India",
    same_as_present: false,
    permanent_address: "",
    permanent_city: "",
    permanent_district: "",
    permanent_state: "Puducherry",
    permanent_pin: "",
    permanent_country: "India",
  },
  profession: {
    profession: "Medical Faculty",
    highest_qualification: "",
    specialisation: "",
    medical_council_name: "",
    medical_council_reg_no: "",
    registration_state: "",
    registration_date: "",
    registration_validity: "",
    registration_status: "Active",
  },
  qualifications: [],
  experiences: [],
  employment: {
    employee_id: "",
    department: "",
    designation: "",
    unit: "",
    employee_category: "Teaching",
    nature_of_employment: "Permanent",
    employment_type: "Permanent",
    full_part_time: "Full-Time",
    employment_status: "Active",
    is_teaching: true,
    date_of_joining: "",
    current_position_joining_date: "",
    reporting_officer: "",
    appointment_order_no: "",
    appointment_order_date: "",
    relieving_date: "",
    retirement_date: "",
    reason_for_leaving: "",
    nmc_teq_status: "Pending Verification",
    faculty_category: "",
    report_eligible: true,
  },
  identifiers: {
    aebas_id: "",
    hpr_id: "",
    abha_id: "",
    pan: "",
    aadhaar: "",
    other_id_type: "",
  },
  declaration: {
    academic_year: "",
    financial_year: "",
    met_training: "Not recorded",
    publications_count: "",
    remarks: "",
  },
});

function EmployeeEntryWizard() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const editIdParam = searchParams.get("id");
  const fromAppParam = searchParams.get("from_application");
  const editEmpId = editIdParam ? Number(editIdParam) : null;
  const sourceAppId = fromAppParam ? Number(fromAppParam) : null;
  const isEditMode = Boolean(editEmpId);

  const [step, setStep] = useState(1);
  const [payload, setPayload] = useState<RegistrationPayload>(EMPTY_PAYLOAD);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [titleOptions, setTitleOptions] = useState<string[]>(DEFAULT_TITLES);
  const [extraRequired, setExtraRequired] = useState<string[]>([]);

  const [draftId, setDraftId] = useState<number | null>(null);
  const [draftRef, setDraftRef] = useState<string>("");
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [availableDrafts, setAvailableDrafts] = useState<DraftSummary[]>([]);
  const [draftsMenuOpen, setDraftsMenuOpen] = useState(false);
  const draftsMenuRef = useRef<HTMLDivElement>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [reviewedConfirmed, setReviewedConfirmed] = useState(false);

  const [documents, setDocuments] = useState<EmployeeDocItem[]>([]);
  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);
  const [showDeclGroup, setShowDeclGroup] = useState(false);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!draftsMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (draftsMenuRef.current && !draftsMenuRef.current.contains(e.target as Node)) {
        setDraftsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [draftsMenuOpen]);

  const loadDocuments = useCallback(async (empId: number | null, dId: number | null) => {
    if (!empId && !dId) return;
    const qs = empId ? `employee=${empId}` : `draft=${dId}`;
    apiFetch<EmployeeDocItem[]>(`/employees/documents/?${qs}`)
      .then(setDocuments)
      .catch(() => {});
  }, []);

  const loadPromotions = useCallback(async (empId: number | null) => {
    if (!empId) return;
    apiFetch<PromotionRecord[]>(`/employees/${empId}/promotions/`)
      .then(setPromotions)
      .catch(() => {});
  }, []);

  const refreshDraftsList = useCallback(() => {
    if (editEmpId || sourceAppId) return;
    apiFetch<DraftSummary[]>("/employees/drafts/")
      .then(setAvailableDrafts)
      .catch(() => {});
  }, [editEmpId, sourceAppId]);

  useEffect(() => {
    apiFetch<{ results: Department[] } | Department[]>("/departments/")
      .then((d) => setDepartments(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{ results: DepartmentUnit[] } | DepartmentUnit[]>("/units/")
      .then((d) => setUnits(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{ results: Designation[] } | Designation[]>("/designations/")
      .then((d) => setDesignations(Array.isArray(d) ? d : d.results || []))
      .catch(() => {});
    apiFetch<{
      configs?: { form_field_config?: { employee_required_fields?: string[] } };
      masters?: Record<string, { name: string }[]>;
    }>("/masters/options/")
      .then((res) => {
        setExtraRequired(res.configs?.form_field_config?.employee_required_fields || []);
        const salOpts = (res.masters?.salutation || res.masters?.title || []).map((m) => m.name);
        if (salOpts.length > 0) {
          const merged = Array.from(new Set(["None", ...salOpts, ...DEFAULT_TITLES.slice(1)]));
          setTitleOptions(merged);
        }
      })
      .catch(() => {});
    refreshDraftsList();
  }, [refreshDraftsList]);

  useEffect(() => {
    if (!editEmpId) return;
    apiFetch<Employee>(`/employees/${editEmpId}/`)
      .then((emp) => {
        const sal = emp.salutation || "";
        const fName = emp.first_name || stripDuplicateTitle(sal, emp.full_name || "");
        const lName = emp.last_name || "";
        setPayload((prev) => ({
          ...prev,
          personal: {
            ...prev.personal,
            salutation: sal,
            first_name: fName,
            last_name: lName,
            full_name: emp.full_name || composeFullName(sal, fName, lName),
            date_of_birth: emp.date_of_birth || "",
            gender: emp.gender || "",
          },
          contact: {
            ...prev.contact,
            contact_number: emp.contact_number || "",
            email: emp.email || "",
          },
          address: {
            ...prev.address,
            present_address: emp.address || "",
          },
          profession: {
            ...prev.profession,
            highest_qualification: emp.qualification || "",
            specialisation: emp.specialization || "",
            medical_council_name: emp.medical_council_name || "",
            medical_council_reg_no: emp.medical_council_reg_no || "",
            registration_date: emp.registration_date || "",
            registration_validity: emp.registration_validity || "",
          },
          employment: {
            ...prev.employment,
            employee_id: emp.employee_id || "",
            department: emp.department ? String(emp.department) : "",
            designation: emp.designation ? String(emp.designation) : "",
            unit: emp.unit ? String(emp.unit) : "",
            employee_category: emp.employee_category || "Teaching",
            nature_of_employment: emp.nature_of_employment || "",
            employment_type: emp.employment_type || "Permanent",
            full_part_time: emp.full_part_time || "Full-Time",
            employment_status: emp.employment_status || "Active",
            is_teaching: emp.is_teaching ?? true,
            date_of_joining: emp.date_of_joining || "",
            current_position_joining_date: emp.current_position_joining_date || "",
            relieving_date: emp.relieving_date || "",
            retirement_date: emp.retirement_date || "",
            nmc_teq_status: emp.nmc_teq_status || "Pending Verification",
            faculty_category: emp.faculty_category || "",
            report_eligible: emp.report_eligible ?? true,
          },
          declaration: {
            ...prev.declaration,
            remarks: emp.remarks || "",
          },
        }));
        loadDocuments(editEmpId, null);
        loadPromotions(editEmpId);
      })
      .catch(() => {
        toast({ title: "Unable to load employee record", type: "error" });
      });
  }, [editEmpId, loadDocuments, loadPromotions, toast]);

  useEffect(() => {
    if (!sourceAppId) return;
    apiFetch<{
      applicant_name?: string;
      applicant_email?: string;
      applicant_contact?: string;
      preferred_department?: number;
      preferred_designation?: number;
    }>(`/recruitment/applications/${sourceAppId}/`)
      .then((app) => {
        setPayload((prev) => ({
          ...prev,
          personal: {
            ...prev.personal,
            first_name: app.applicant_name || "",
            full_name: app.applicant_name || "",
          },
          contact: {
            ...prev.contact,
            contact_number: app.applicant_contact || "",
            email: app.applicant_email || "",
          },
          employment: {
            ...prev.employment,
            department: app.preferred_department ? String(app.preferred_department) : "",
            designation: app.preferred_designation ? String(app.preferred_designation) : "",
          },
        }));
      })
      .catch(() => {});
  }, [sourceAppId]);

  const updateSection = <K extends keyof RegistrationPayload>(
    section: K,
    patch: Partial<RegistrationPayload[K]>
  ) => {
    setDirty(true);
    setReviewedConfirmed(false);
    setPayload((prev) => {
      const nextSec = { ...(prev[section] as object), ...(patch as object) } as RegistrationPayload[K];
      if (section === "personal") {
        const p = nextSec as RegistrationPayload["personal"];
        p.full_name = composeFullName(p.salutation, p.first_name, p.last_name);
      }
      return { ...prev, [section]: nextSec };
    });
  };

  const handleSameAddressToggle = (checked: boolean) => {
    setDirty(true);
    setPayload((prev) => {
      if (checked) {
        return {
          ...prev,
          address: {
            ...prev.address,
            same_as_present: true,
            permanent_address: prev.address.present_address,
            permanent_city: prev.address.present_city,
            permanent_district: prev.address.present_district,
            permanent_state: prev.address.present_state,
            permanent_pin: prev.address.present_pin,
            permanent_country: prev.address.present_country,
          },
        };
      }
      return { ...prev, address: { ...prev.address, same_as_present: false } };
    });
  };

  const saveDraft = useCallback(
    async (silent = false): Promise<number | null> => {
      setSavingDraft(true);
      try {
        if (draftId) {
          const updated = await apiFetch<DraftSummary>(`/employees/drafts/${draftId}/`, {
            method: "PATCH",
            body: JSON.stringify({
              current_step: step,
              payload,
              reviewed_confirmed: reviewedConfirmed,
              version: draftVersion,
            }),
          });
          setDraftVersion(updated.version);
          setLastSavedAt(new Date().toLocaleTimeString());
          setDirty(false);
          refreshDraftsList();
          if (!silent) toast({ title: "Draft saved", description: updated.draft_ref, type: "success" });
          return updated.id;
        } else {
          const created = await apiFetch<DraftSummary>("/employees/drafts/", {
            method: "POST",
            body: JSON.stringify({
              current_step: step,
              payload,
              target_employee: editEmpId || undefined,
              source_application: sourceAppId || undefined,
            }),
          });
          setDraftId(created.id);
          setDraftRef(created.draft_ref);
          setDraftVersion(created.version);
          setLastSavedAt(new Date().toLocaleTimeString());
          setDirty(false);
          refreshDraftsList();
          if (!silent) toast({ title: "Draft saved", description: created.draft_ref, type: "success" });
          return created.id;
        }
      } catch (err) {
        if (!silent) {
          toast({ title: "Draft save failed", description: err instanceof Error ? err.message : "", type: "error" });
        }
        return null;
      } finally {
        setSavingDraft(false);
      }
    },
    [draftId, step, payload, reviewedConfirmed, draftVersion, editEmpId, sourceAppId, refreshDraftsList, toast]
  );

  const resumeDraft = (d: DraftSummary) => {
    const base = EMPTY_PAYLOAD();
    const pData = d.payload?.personal;
    const sal = pData?.salutation || "";
    const fName = pData?.first_name || stripDuplicateTitle(sal, pData?.full_name || "");
    const lName = pData?.last_name || "";
    setPayload({
      ...base,
      ...(d.payload || {}),
      personal: {
        ...base.personal,
        ...(pData || {}),
        first_name: fName,
        last_name: lName,
        full_name: composeFullName(sal, fName, lName),
      },
      contact: { ...base.contact, ...(d.payload?.contact || {}) },
      address: { ...base.address, ...(d.payload?.address || {}) },
      profession: { ...base.profession, ...(d.payload?.profession || {}) },
      qualifications: d.payload?.qualifications || [],
      experiences: d.payload?.experiences || [],
      employment: { ...base.employment, ...(d.payload?.employment || {}) },
      identifiers: { ...base.identifiers, ...(d.payload?.identifiers || {}) },
      declaration: { ...base.declaration, ...(d.payload?.declaration || {}) },
    });
    setDraftId(d.id);
    setDraftRef(d.draft_ref);
    setDraftVersion(d.version);
    setStep(d.current_step || 1);
    setDraftsMenuOpen(false);
    loadDocuments(null, d.id);
    toast({ title: "Draft resumed", description: d.draft_ref, type: "info" });
  };

  const discardDraft = async (idToDiscard?: number) => {
    const targetId = idToDiscard || draftId;
    if (!targetId) return;
    await apiFetch(`/employees/drafts/${targetId}/`, { method: "DELETE" }).catch(() => {});
    if (targetId === draftId) {
      setDraftId(null);
      setDraftRef("");
      setPayload(EMPTY_PAYLOAD());
      setDocuments([]);
      setDirty(false);
      setStep(1);
    }
    refreshDraftsList();
    toast({ title: "Draft discarded", type: "info" });
  };

  const missingMandatory = useMemo(() => {
    const missing: string[] = [];
    if (!payload.personal.first_name.trim() && !payload.personal.full_name.trim()) missing.push("First Name");
    if (!payload.personal.date_of_birth) missing.push("Date of Birth");
    if (!payload.employment.department) missing.push("Department");
    if (!payload.employment.designation) missing.push("Designation");
    if (!payload.employment.date_of_joining) missing.push("Date of Joining");
    if (extraRequired.includes("contact_number") && !payload.contact.contact_number.trim()) {
      missing.push("Mobile");
    }
    if (extraRequired.includes("email") && !payload.contact.email.trim()) {
      missing.push("Email");
    }
    return missing;
  }, [payload, extraRequired]);

  const requiredTotal = 5 + extraRequired.filter((f) => f === "contact_number" || f === "email").length;
  const requiredCompleted = requiredTotal - missingMandatory.length;

  const optionalCompleted = useMemo(() => {
    let cnt = 0;
    if (payload.personal.father_name) cnt++;
    if (payload.personal.gender) cnt++;
    if (payload.personal.blood_group) cnt++;
    if (payload.contact.email) cnt++;
    if (payload.address.present_address) cnt++;
    if (payload.profession.medical_council_reg_no) cnt++;
    if (payload.qualifications.length > 0) cnt++;
    if (payload.experiences.length > 0) cnt++;
    return cnt;
  }, [payload]);

  const validateCurrentStep = (): string | null => {
    if (step === 1) {
      const nameErr =
        validatePersonName(payload.personal.first_name, "First name") ||
        validatePersonName(payload.personal.last_name, "Last name") ||
        validatePersonName(payload.personal.father_name, "Father's Name") ||
        validatePersonName(payload.personal.mother_name, "Mother's Name") ||
        validatePersonName(payload.personal.spouse_name, "Spouse Name");
      if (nameErr) return nameErr;
      if (!payload.personal.first_name.trim()) return "First Name is required.";
      if (!payload.personal.date_of_birth) return "Valid Date of Birth is required.";
      const mobErr = validateMobileNumber(payload.contact.contact_number, "Mobile");
      if (mobErr) return mobErr;
      const emailErr = validateEmailAddress(payload.contact.email);
      if (emailErr) return emailErr;
      const pinErr = validatePinCode(payload.address.present_pin, payload.address.present_country);
      if (pinErr) return pinErr;
    }
    if (step === 3) {
      if (!payload.employment.department) return "Department is required.";
      if (!payload.employment.designation) return "Designation is required.";
      if (!payload.employment.date_of_joining) return "Date of Joining is required.";
    }
    if (step === 4) {
      const idErr =
        validatePan(payload.identifiers.pan) ||
        validateAadhaar(payload.identifiers.aadhaar) ||
        validateAbha(payload.identifiers.abha_id);
      if (idErr) return idErr;
    }
    return null;
  };

  const goToStep = async (nextStep: number) => {
    if (nextStep > step && !isEditMode) {
      const err = validateCurrentStep();
      if (err) {
        toast({ title: "Please check this page", description: err, type: "error" });
        return;
      }
    }
    if (dirty && !isEditMode) {
      await saveDraft(true);
    }
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFinalize = async () => {
    if (missingMandatory.length > 0) {
      toast({ title: "Missing mandatory fields", description: missingMandatory.join(", "), type: "error" });
      return;
    }
    setFinalizing(true);
    try {
      const activeDraftId = await saveDraft(true);
      if (!activeDraftId) throw new Error("Unable to create registration snapshot.");

      const saved = await apiFetch<Employee>(`/employees/drafts/${activeDraftId}/finalize/`, {
        method: "POST",
        body: JSON.stringify({ payload }),
      });
      setDirty(false);
      toast({
        title: isEditMode ? "Employee updated" : "Employee registered",
        description: `${saved.employee_id} · ${saved.full_name}`,
        type: "success",
      });
      router.push("/employees");
    } catch (err) {
      toast({
        title: "Registration failed",
        description: err instanceof Error ? err.message : "Failed to save employee.",
        type: "error",
      });
    } finally {
      setFinalizing(false);
    }
  };

  const filteredUnits = useMemo(() => {
    if (!payload.employment.department) return units;
    return units.filter((u) => String(u.department) === payload.employment.department);
  }, [units, payload.employment.department]);

  const vmchDuration = useMemo(
    () => calculateCalendarDuration(payload.employment.date_of_joining),
    [payload.employment.date_of_joining]
  );

  const canVerifyDocs = Boolean(
    user && (user.role === "admin" || user.can_verify_onboarding || user.can_verify_nmc_teq)
  );

  return (
    <AppShell hideBreadcrumb compact>
      <div className="space-y-2">
        {/* Five-Step Progress Navigation — directly below main navbar with 8px top spacing */}
        <nav aria-label="Employee registration steps" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const active = step === s.num;
            const completed = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => goToStep(s.num)}
                data-testid={`step-tab-${s.num}`}
                className={`flex items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-left text-xs font-semibold transition-all duration-150 ${
                  active
                    ? "border-[#153e75] bg-[#153e75] text-white dark:border-blue-400"
                    : completed
                    ? "border-emerald-500 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    active
                      ? "bg-white text-[#153e75]"
                      : completed
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {completed ? <Check className="h-3 w-3" /> : s.num}
                </span>
                <span className="truncate">{s.short}</span>
              </button>
            );
          })}
        </nav>

        {/* PAGE 1 — PERSONAL DETAILS */}
        {step === 1 && (
          <div className="space-y-2">
            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1">
                <h2 className="text-[14.5px] font-bold">Section A — Personal Information</h2>
                {draftRef && (
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {draftRef} {lastSavedAt ? `· Saved ${lastSavedAt}` : ""}
                  </span>
                )}
              </div>
              <DynamicFormGrid>
                <GridField width="firstName60">
                  <TitleFirstNameInput
                    title={payload.personal.salutation}
                    firstName={payload.personal.first_name}
                    titleOptions={titleOptions}
                    onTitleChange={(v) => updateSection("personal", { salutation: v })}
                    onFirstNameChange={(v) => updateSection("personal", { first_name: v })}
                  />
                </GridField>
                <GridField width="lastName40">
                  <AlphabetInput
                    id="emp-last-name"
                    label="Last Name"
                    value={payload.personal.last_name}
                    onChange={(v) => updateSection("personal", { last_name: v })}
                    placeholder="Surname / Initial (e.g. A)"
                  />
                </GridField>

                <GridField width="half">
                  <AlphabetInput
                    id="emp-father-name"
                    label="Father's Name"
                    value={payload.personal.father_name}
                    onChange={(v) => updateSection("personal", { father_name: v })}
                  />
                </GridField>
                <GridField width="half">
                  <AlphabetInput
                    label="Mother's Name"
                    value={payload.personal.mother_name}
                    onChange={(v) => updateSection("personal", { mother_name: v })}
                  />
                </GridField>

                <GridField width="dob">
                  <SegmentedDateInput
                    id="emp-dob"
                    label="DOB"
                    required
                    value={payload.personal.date_of_birth}
                    onChange={(iso) => updateSection("personal", { date_of_birth: iso })}
                  />
                </GridField>
                <GridField width="age">
                  <CalculatedAgeField dob={payload.personal.date_of_birth} />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Gender"
                    value={payload.personal.gender}
                    onChange={(v) => updateSection("personal", { gender: v })}
                    options={["Male", "Female", "Other"].map((g) => ({ value: g, label: g }))}
                  />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Blood Group"
                    value={payload.personal.blood_group}
                    onChange={(v) => updateSection("personal", { blood_group: v })}
                    options={["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((b) => ({
                      value: b,
                      label: b,
                    }))}
                  />
                </GridField>

                <GridField width="quarter">
                  <MasterDropdown
                    label="Marital Status"
                    value={payload.personal.marital_status}
                    onChange={(v) => updateSection("personal", { marital_status: v })}
                    options={["Single", "Married", "Widowed", "Divorced"].map((m) => ({
                      value: m,
                      label: m,
                    }))}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="Nationality"
                    value={payload.personal.nationality}
                    onChange={(v) => updateSection("personal", { nationality: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="Mother Tongue"
                    value={payload.personal.mother_tongue}
                    onChange={(v) => updateSection("personal", { mother_tongue: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="Place of Birth"
                    value={payload.personal.place_of_birth}
                    onChange={(v) => updateSection("personal", { place_of_birth: v })}
                  />
                </GridField>

                <GridField width="half">
                  <AlphabetInput
                    label="Spouse Name"
                    value={payload.personal.spouse_name}
                    onChange={(v) => updateSection("personal", { spouse_name: v })}
                  />
                </GridField>
                <GridField width="half">
                  <SmartTextInput
                    label="Languages Known"
                    value={payload.personal.languages_known}
                    onChange={(v) => updateSection("personal", { languages_known: v })}
                    placeholder="English, Tamil"
                  />
                </GridField>
              </DynamicFormGrid>
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <h2 className="text-[14.5px] font-bold border-b border-slate-200 dark:border-slate-800 pb-1">
                Section B — Contact Details
              </h2>
              <DynamicFormGrid>
                <GridField width="quarter">
                  <PhoneInput
                    label="Mobile"
                    required={extraRequired.includes("contact_number")}
                    value={payload.contact.contact_number}
                    onChange={(v) => updateSection("contact", { contact_number: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <PhoneInput
                    label="Alternate Mobile"
                    value={payload.contact.alternate_mobile}
                    onChange={(v) => updateSection("contact", { alternate_mobile: v })}
                  />
                </GridField>
                <GridField width="emailWide">
                  <EmailInput
                    label="Email"
                    required={extraRequired.includes("email")}
                    value={payload.contact.email}
                    onChange={(v) => updateSection("contact", { email: v })}
                  />
                </GridField>
                <GridField width="third">
                  <AlphabetInput
                    label="Emergency Contact"
                    value={payload.contact.emergency_contact_name}
                    onChange={(v) => updateSection("contact", { emergency_contact_name: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Relationship"
                    value={payload.contact.emergency_relationship}
                    onChange={(v) => updateSection("contact", { emergency_relationship: v })}
                  />
                </GridField>
                <GridField width="third">
                  <PhoneInput
                    label="Emergency Mobile"
                    value={payload.contact.emergency_mobile}
                    onChange={(v) => updateSection("contact", { emergency_mobile: v })}
                  />
                </GridField>
              </DynamicFormGrid>
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1">
                <h2 className="text-[14.5px] font-bold">Section C — Address</h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payload.address.same_as_present}
                    onChange={(e) => handleSameAddressToggle(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-400"
                  />
                  Same as Present Address
                </label>
              </div>
              <DynamicFormGrid>
                <GridField width="half">
                  <AddressInput
                    label="Present Address"
                    value={payload.address.present_address}
                    onChange={(v) => updateSection("address", { present_address: v })}
                  />
                </GridField>
                <GridField width="half">
                  <AddressInput
                    label="Permanent Address"
                    value={payload.address.permanent_address}
                    onChange={(v) => updateSection("address", { permanent_address: v })}
                  />
                </GridField>

                <GridField width="quarter">
                  <SmartTextInput
                    label="City"
                    value={payload.address.present_city}
                    onChange={(v) => updateSection("address", { present_city: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="District"
                    value={payload.address.present_district}
                    onChange={(v) => updateSection("address", { present_district: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="State"
                    value={payload.address.present_state}
                    onChange={(v) => updateSection("address", { present_state: v })}
                  />
                </GridField>
                <GridField width="small">
                  <NumericInput
                    label="PIN"
                    maxLength={6}
                    value={payload.address.present_pin}
                    error={validatePinCode(payload.address.present_pin, payload.address.present_country)}
                    onChange={(v) => updateSection("address", { present_pin: v })}
                  />
                </GridField>

                <GridField width="quarter">
                  <SmartTextInput
                    label="Permanent City"
                    value={payload.address.permanent_city}
                    onChange={(v) => updateSection("address", { permanent_city: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="District"
                    value={payload.address.permanent_district}
                    onChange={(v) => updateSection("address", { permanent_district: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <SmartTextInput
                    label="State"
                    value={payload.address.permanent_state}
                    onChange={(v) => updateSection("address", { permanent_state: v })}
                  />
                </GridField>
                <GridField width="small">
                  <NumericInput
                    label="PIN"
                    maxLength={6}
                    value={payload.address.permanent_pin}
                    error={validatePinCode(payload.address.permanent_pin, payload.address.permanent_country)}
                    onChange={(v) => updateSection("address", { permanent_pin: v })}
                  />
                </GridField>
              </DynamicFormGrid>
            </section>
          </div>
        )}

        {/* PAGE 2 — PROFESSION, QUALIFICATIONS AND EXPERIENCE */}
        {step === 2 && (
          <div className="space-y-2">
            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <h2 className="text-[14.5px] font-bold border-b border-slate-200 dark:border-slate-800 pb-1">
                Section A — Professional Details
              </h2>
              <DynamicFormGrid>
                <GridField width="third">
                  <SmartTextInput
                    label="Profession"
                    value={payload.profession.profession}
                    onChange={(v) => updateSection("profession", { profession: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Qualification"
                    value={payload.profession.highest_qualification}
                    onChange={(v) => updateSection("profession", { highest_qualification: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Specialisation"
                    value={payload.profession.specialisation}
                    onChange={(v) => updateSection("profession", { specialisation: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Medical Council"
                    value={payload.profession.medical_council_name}
                    onChange={(v) => updateSection("profession", { medical_council_name: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Registration No."
                    value={payload.profession.medical_council_reg_no}
                    onChange={(v) => updateSection("profession", { medical_council_reg_no: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Reg. State"
                    value={payload.profession.registration_state}
                    onChange={(v) => updateSection("profession", { registration_state: v })}
                  />
                </GridField>
                <GridField width="dob">
                  <SegmentedDateInput
                    label="Reg. Date"
                    value={payload.profession.registration_date}
                    onChange={(v) => updateSection("profession", { registration_date: v })}
                  />
                </GridField>
                <GridField width="dob">
                  <SegmentedDateInput
                    label="Valid Until"
                    allowFuture
                    value={payload.profession.registration_validity}
                    onChange={(v) => updateSection("profession", { registration_validity: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Reg. Status"
                    value={payload.profession.registration_status}
                    onChange={(v) => updateSection("profession", { registration_status: v })}
                    options={["Active", "Pending Renewal", "Expired", "Not Applicable"].map((s) => ({
                      value: s,
                      label: s,
                    }))}
                  />
                </GridField>
              </DynamicFormGrid>
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1">
                <h2 className="text-[14.5px] font-bold">Section B — Educational Qualifications</h2>
                <button
                  type="button"
                  onClick={() =>
                    setPayload((p) => ({
                      ...p,
                      qualifications: [
                        ...p.qualifications,
                        { degree_type: "mbbs", subject: "", passing_year: "", college_name: "", university_name: "" },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-[6px] bg-[#153e75] px-2.5 py-1 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Qualification
                </button>
              </div>
              {payload.qualifications.length === 0 ? (
                <p className="text-xs text-slate-500">No qualifications added yet.</p>
              ) : (
                payload.qualifications.map((q, idx) => (
                  <div key={idx} className="rounded-[6px] border border-slate-300 dark:border-slate-700 p-2.5 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <strong>Qualification #{idx + 1}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          setPayload((p) => ({
                            ...p,
                            qualifications: p.qualifications.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                    <DynamicFormGrid>
                      <GridField width="third">
                        <MasterDropdown
                          label="Degree"
                          value={q.degree_type}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.qualifications];
                              next[idx] = { ...next[idx], degree_type: v };
                              return { ...p, qualifications: next };
                            })
                          }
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
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.qualifications];
                              next[idx] = { ...next[idx], subject: v };
                              return { ...p, qualifications: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="small">
                        <NumericInput
                          label="Year"
                          maxLength={4}
                          value={q.passing_year}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.qualifications];
                              next[idx] = { ...next[idx], passing_year: v };
                              return { ...p, qualifications: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="half">
                        <SmartTextInput
                          label="College"
                          value={q.college_name}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.qualifications];
                              next[idx] = { ...next[idx], college_name: v };
                              return { ...p, qualifications: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="half">
                        <SmartTextInput
                          label="University"
                          value={q.university_name}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.qualifications];
                              next[idx] = { ...next[idx], university_name: v };
                              return { ...p, qualifications: next };
                            })
                          }
                        />
                      </GridField>
                    </DynamicFormGrid>
                  </div>
                ))
              )}
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1">
                <h2 className="text-[14.5px] font-bold">Section C — Previous Employment</h2>
                <button
                  type="button"
                  onClick={() =>
                    setPayload((p) => ({
                      ...p,
                      experiences: [
                        ...p.experiences,
                        {
                          institution: "",
                          department: "",
                          designation: "",
                          role_key: "asst_prof",
                          from_date: "",
                          to_date: "",
                          is_ongoing: false,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-[6px] bg-[#153e75] px-2.5 py-1 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Experience
                </button>
              </div>
              {payload.experiences.length === 0 ? (
                <p className="text-xs text-slate-500">No previous employment records added.</p>
              ) : (
                payload.experiences.map((ex, idx) => (
                  <div key={idx} className="rounded-[6px] border border-slate-300 dark:border-slate-700 p-2.5 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <strong>Experience #{idx + 1}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          setPayload((p) => ({
                            ...p,
                            experiences: p.experiences.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                    <DynamicFormGrid>
                      <GridField width="half">
                        <SmartTextInput
                          label="Institution"
                          value={ex.institution}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.experiences];
                              next[idx] = { ...next[idx], institution: v };
                              return { ...p, experiences: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="quarter">
                        <SmartTextInput
                          label="Department"
                          value={ex.department}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.experiences];
                              next[idx] = { ...next[idx], department: v };
                              return { ...p, experiences: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="quarter">
                        <MasterDropdown
                          label="Role"
                          value={ex.role_key}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.experiences];
                              next[idx] = { ...next[idx], role_key: v, designation: v };
                              return { ...p, experiences: next };
                            })
                          }
                          options={[
                            { value: "jr", label: "Junior Resident" },
                            { value: "sr", label: "Senior Resident" },
                            { value: "tutor", label: "Tutor" },
                            { value: "asst_prof", label: "Assistant Professor" },
                            { value: "assoc_prof", label: "Associate Professor" },
                            { value: "professor", label: "Professor" },
                          ]}
                        />
                      </GridField>
                      <GridField width="dob">
                        <SegmentedDateInput
                          label="From"
                          value={ex.from_date}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.experiences];
                              next[idx] = { ...next[idx], from_date: v };
                              return { ...p, experiences: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="dob">
                        <SegmentedDateInput
                          label="To"
                          value={ex.to_date}
                          onChange={(v) =>
                            setPayload((p) => {
                              const next = [...p.experiences];
                              next[idx] = { ...next[idx], to_date: v };
                              return { ...p, experiences: next };
                            })
                          }
                        />
                      </GridField>
                      <GridField width="quarter">
                        <CalculatedExperienceField label="Duration" fromDate={ex.from_date} toDate={ex.to_date} />
                      </GridField>
                    </DynamicFormGrid>
                  </div>
                ))
              )}
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-[6px] border border-slate-300 dark:border-slate-700 p-2">
                  <span className="text-slate-500">Current VMCH Service:</span>{" "}
                  <strong>{vmchDuration.display}</strong>
                </div>
                <div className="rounded-[6px] border border-slate-300 dark:border-slate-700 p-2">
                  <span className="text-slate-500">Previous Experience:</span>{" "}
                  <strong>{payload.experiences.length} Period(s)</strong>
                </div>
                <div className="rounded-[6px] border border-slate-300 dark:border-slate-700 p-2">
                  <span className="text-slate-500">Qualifications:</span>{" "}
                  <strong>{payload.qualifications.length} Degree(s)</strong>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* PAGE 3 — CURRENT DESIGNATION AND PROMOTION */}
        {step === 3 && (
          <div className="space-y-2">
            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <h2 className="text-[14.5px] font-bold border-b border-slate-200 dark:border-slate-800 pb-1">
                Section A — Current Employment
              </h2>
              <DynamicFormGrid>
                <GridField width="third">
                  <MasterDropdown
                    id="emp-department"
                    label="Department"
                    required
                    value={payload.employment.department}
                    onChange={(v) => updateSection("employment", { department: v, unit: "" })}
                    options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
                  />
                </GridField>
                <GridField width="third">
                  <MasterDropdown
                    id="emp-designation"
                    label="Designation"
                    required
                    value={payload.employment.designation}
                    onChange={(v) => updateSection("employment", { designation: v })}
                    options={designations.map((d) => ({ value: String(d.id), label: d.title }))}
                  />
                </GridField>
                <GridField width="third">
                  <MasterDropdown
                    label="Unit"
                    value={payload.employment.unit}
                    onChange={(v) => updateSection("employment", { unit: v })}
                    options={filteredUnits.map((u) => ({ value: String(u.id), label: u.unit_name }))}
                  />
                </GridField>

                <GridField width="quarter">
                  <MasterDropdown
                    label="Category"
                    value={payload.employment.employee_category}
                    onChange={(v) => updateSection("employment", { employee_category: v })}
                    options={["Teaching", "Non-Teaching", "Technical", "Administrative", "Support"].map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Nature"
                    value={payload.employment.employment_type}
                    onChange={(v) =>
                      updateSection("employment", { employment_type: v, nature_of_employment: v })
                    }
                    options={["Permanent", "Contractual", "Visiting", "Probation", "Temporary"].map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Schedule"
                    value={payload.employment.full_part_time}
                    onChange={(v) => updateSection("employment", { full_part_time: v })}
                    options={["Full-Time", "Part-Time"].map((c) => ({ value: c, label: c }))}
                  />
                </GridField>
                <GridField width="quarter">
                  <MasterDropdown
                    label="Status"
                    value={payload.employment.employment_status}
                    onChange={(v) => updateSection("employment", { employment_status: v })}
                    options={["Active", "Inactive", "On Leave", "Resigned", "Retired"].map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </GridField>

                <GridField width="dob">
                  <SegmentedDateInput
                    id="emp-doj"
                    label="College Joining"
                    required
                    value={payload.employment.date_of_joining}
                    onChange={(v) => updateSection("employment", { date_of_joining: v })}
                  />
                </GridField>
                <GridField width="dob">
                  <SegmentedDateInput
                    label="Position Joining"
                    value={payload.employment.current_position_joining_date}
                    onChange={(v) => updateSection("employment", { current_position_joining_date: v })}
                  />
                </GridField>
                <GridField width="quarter">
                  <CalculatedExperienceField label="VMCH Exp" fromDate={payload.employment.date_of_joining} />
                </GridField>

                <GridField width="third">
                  <SmartTextInput
                    label="Reporting Officer"
                    value={payload.employment.reporting_officer}
                    onChange={(v) => updateSection("employment", { reporting_officer: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Appt. Order No."
                    value={payload.employment.appointment_order_no}
                    onChange={(v) => updateSection("employment", { appointment_order_no: v })}
                  />
                </GridField>
                <GridField width="dob">
                  <SegmentedDateInput
                    label="Order Date"
                    value={payload.employment.appointment_order_date}
                    onChange={(v) => updateSection("employment", { appointment_order_date: v })}
                  />
                </GridField>
              </DynamicFormGrid>
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3">
              <PromotionTimeline
                employeeId={editEmpId}
                promotions={promotions}
                departments={departments}
                designations={designations}
                currentDesignationId={payload.employment.designation}
                currentDepartmentId={payload.employment.department}
                onPromotionAdded={() => loadPromotions(editEmpId)}
              />
            </section>

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3">
              <DynamicFormGrid>
                <GridField width="third">
                  <MasterDropdown
                    label="NMC TEQ"
                    value={payload.employment.nmc_teq_status}
                    onChange={(v) => updateSection("employment", { nmc_teq_status: v })}
                    options={["Pending Verification", "Fulfilled", "Not Fulfilled"].map((s) => ({
                      value: s,
                      label: s,
                    }))}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Faculty Category"
                    value={payload.employment.faculty_category}
                    onChange={(v) => updateSection("employment", { faculty_category: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Employee ID"
                    value={payload.employment.employee_id}
                    onChange={(v) => updateSection("employment", { employee_id: v })}
                    readOnly={isEditMode}
                    placeholder="Auto-generated if blank"
                  />
                </GridField>
              </DynamicFormGrid>
            </section>
          </div>
        )}

        {/* PAGE 4 — OTHER DETAILS AND DOCUMENT UPLOAD */}
        {step === 4 && (
          <div className="space-y-2">
            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
              <h2 className="text-[14.5px] font-bold border-b border-slate-200 dark:border-slate-800 pb-1">
                Government and Professional Identifiers
              </h2>
              <DynamicFormGrid>
                <GridField width="third">
                  <SecureIdentifierInput
                    label="AEBAS ID"
                    value={payload.identifiers.aebas_id}
                    onChange={(v) => updateSection("identifiers", { aebas_id: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SecureIdentifierInput
                    label="HPR ID"
                    value={payload.identifiers.hpr_id}
                    onChange={(v) => updateSection("identifiers", { hpr_id: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SecureIdentifierInput
                    label="ABHA (14)"
                    value={payload.identifiers.abha_id}
                    error={validateAbha(payload.identifiers.abha_id)}
                    onChange={(v) => updateSection("identifiers", { abha_id: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SecureIdentifierInput
                    label="PAN"
                    uppercase
                    maxLength={10}
                    value={payload.identifiers.pan}
                    error={validatePan(payload.identifiers.pan)}
                    onChange={(v) => updateSection("identifiers", { pan: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SecureIdentifierInput
                    label="Aadhaar (12)"
                    maxLength={14}
                    value={payload.identifiers.aadhaar}
                    error={validateAadhaar(payload.identifiers.aadhaar)}
                    onChange={(v) => updateSection("identifiers", { aadhaar: v })}
                  />
                </GridField>
                <GridField width="third">
                  <SmartTextInput
                    label="Other Photo ID"
                    value={payload.identifiers.other_id_type}
                    onChange={(v) => updateSection("identifiers", { other_id_type: v })}
                  />
                </GridField>
              </DynamicFormGrid>
            </section>

            {editEmpId ? (
              <FacultyDeclarationSection employeeId={editEmpId} />
            ) : (
              <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowDeclGroup((s) => !s)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <h2 className="text-[14.5px] font-bold">Declaration Information (Optional)</h2>
                  {showDeclGroup ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showDeclGroup && (
                  <DynamicFormGrid>
                    <GridField width="quarter">
                      <SmartTextInput
                        label="Academic Year"
                        value={payload.declaration.academic_year}
                        onChange={(v) => updateSection("declaration", { academic_year: v })}
                      />
                    </GridField>
                    <GridField width="quarter">
                      <SmartTextInput
                        label="Financial Year"
                        value={payload.declaration.financial_year}
                        onChange={(v) => updateSection("declaration", { financial_year: v })}
                      />
                    </GridField>
                    <GridField width="quarter">
                      <MasterDropdown
                        label="MET Training"
                        value={payload.declaration.met_training}
                        onChange={(v) => updateSection("declaration", { met_training: v })}
                        options={["Yes", "No", "Not recorded"].map((o) => ({ value: o, label: o }))}
                      />
                    </GridField>
                    <GridField width="quarter">
                      <NumericInput
                        label="Publications"
                        value={payload.declaration.publications_count}
                        onChange={(v) => updateSection("declaration", { publications_count: v })}
                      />
                    </GridField>
                    <GridField width="full">
                      <AddressInput
                        label="Remarks"
                        value={payload.declaration.remarks}
                        onChange={(v) => updateSection("declaration", { remarks: v })}
                      />
                    </GridField>
                  </DynamicFormGrid>
                )}
              </section>
            )}

            <section className="rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 sm:p-3">
              <DocumentUploadChecklist
                employeeId={editEmpId}
                draftId={draftId}
                documents={documents}
                canVerify={canVerifyDocs}
                onRefresh={() => loadDocuments(editEmpId, draftId)}
                onEnsureDraft={() => saveDraft(true)}
              />
            </section>
          </div>
        )}

        {/* PAGE 5 — SUMMARY, DRAFT PDF AND VERIFICATION */}
        {step === 5 && (
          <EmployeeSummaryPreview
            payload={payload as unknown as Record<string, unknown>}
            draftId={draftId}
            employeeId={editEmpId}
            isEditMode={isEditMode}
            isHrConversion={Boolean(sourceAppId)}
            documents={documents}
            missingMandatory={missingMandatory}
            requiredCompleted={requiredCompleted}
            requiredTotal={requiredTotal}
            optionalCompleted={optionalCompleted}
            reviewedConfirmed={reviewedConfirmed}
            onReviewedConfirmedChange={setReviewedConfirmed}
            onJumpToStep={(s) => setStep(s)}
            onFinalize={handleFinalize}
            finalizing={finalizing}
          />
        )}

        {/* Compact Sticky Bottom Action Bar */}
        <div
          data-testid="registration-bottom-bar"
          className="sticky bottom-2 z-30 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-3 py-2 shadow-md"
        >
          {/* LEFT SIDE: Cancel, Drafts (count), Save Draft */}
          <div className="flex flex-wrap items-center gap-2 relative" ref={draftsMenuRef}>
            <Link
              href="/employees"
              className="inline-flex items-center rounded-[6px] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </Link>

            {!isEditMode && (
              <button
                type="button"
                data-testid="drafts-count-btn"
                onClick={() => setDraftsMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Drafts ({availableDrafts.length})</span>
              </button>
            )}

            {draftsMenuOpen && (
              <div className="absolute bottom-11 left-0 z-40 w-72 rounded-[6px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold px-1 pb-1 border-b border-slate-200 dark:border-slate-800">
                  <span>Saved Drafts ({availableDrafts.length})</span>
                  {draftId && (
                    <button
                      type="button"
                      onClick={() => discardDraft(draftId)}
                      className="text-red-600 inline-flex items-center gap-1 text-[11px]"
                    >
                      <RotateCcw className="h-3 w-3" /> Discard Current
                    </button>
                  )}
                </div>
                {availableDrafts.length === 0 ? (
                  <p className="text-xs text-slate-500 px-1 py-2">No saved drafts.</p>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {availableDrafts.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between gap-2 rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{d.draft_ref}</p>
                          <p className="text-[10.5px] text-slate-500">Step {d.current_step}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => resumeDraft(d)}
                            className="rounded bg-[#153e75] px-2 py-0.5 text-[11px] font-semibold text-white"
                          >
                            Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => discardDraft(d.id)}
                            className="rounded border border-red-300 px-1.5 py-0.5 text-[11px] text-red-600"
                            aria-label={`Discard ${d.draft_ref}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => saveDraft(false)}
              disabled={savingDraft}
              data-testid="save-draft-btn"
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" /> {savingDraft ? "Saving..." : "Save Draft"}
            </button>
          </div>

          {/* RIGHT SIDE: Previous, Next -> */}
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => goToStep(step - 1)}
                className="inline-flex items-center gap-1 rounded-[6px] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Previous
              </button>
            )}
            {step < 5 && (
              <button
                type="button"
                onClick={() => goToStep(step + 1)}
                data-testid="wizard-next-btn"
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#153e75] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0f2d56]"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function EmployeeEntryPage() {
  return (
    <Suspense fallback={<AppShell hideBreadcrumb compact><div className="p-4 text-xs">Loading...</div></AppShell>}>
      <EmployeeEntryWizard />
    </Suspense>
  );
}
