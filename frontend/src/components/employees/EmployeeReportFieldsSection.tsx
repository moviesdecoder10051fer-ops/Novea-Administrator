"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Save } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers/AppProviders";
import type { Department, DepartmentUnit, Designation, Employee } from "@/types";

interface PromotionRow {
  id: number;
  previous_designation_title: string;
  new_designation_title: string;
  previous_department_name: string;
  new_department_name: string;
  previous_unit_name: string;
  new_unit_name: string;
  effective_date: string;
  order_number: string;
  remarks: string;
}

export function EmployeeReportFieldsSection({ employeeId }: { employeeId: number }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [emp, setEmp] = useState<Employee | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [units, setUnits] = useState<DepartmentUnit[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [promotions, setPromotions] = useState<PromotionRow[]>([]);

  const [salutation, setSalutation] = useState("");
  const [unitId, setUnitId] = useState("");
  const [nature, setNature] = useState("");
  const [fullPart, setFullPart] = useState("Full-Time");
  const [posJoin, setPosJoin] = useState("");
  const [relDate, setRelDate] = useState("");
  const [retDate, setRetDate] = useState("");
  const [spec, setSpec] = useState("");
  const [councilName, setCouncilName] = useState("");
  const [councilReg, setCouncilReg] = useState("");
  const [regDate, setRegDate] = useState("");
  const [regValid, setRegValid] = useState("");
  const [teqStatus, setTeqStatus] = useState("Pending Verification");
  const [teqRemarks, setTeqRemarks] = useState("");

  // Promotion form
  const [promoDesig, setPromoDesig] = useState("");
  const [promoDept, setPromoDept] = useState("");
  const [promoUnit, setPromoUnit] = useState("");
  const [promoDate, setPromoDate] = useState(new Date().toISOString().slice(0, 10));
  const [promoOrder, setPromoOrder] = useState("");

  const canVerifyTeq = user?.role === "admin" || Boolean(user?.can_verify_nmc_teq);

  const load = useCallback(async () => {
    try {
      const [e, depts, desigs, promos] = await Promise.all([
        apiFetch<Employee>(`/employees/${employeeId}/`),
        apiFetch<Department[]>("/departments/?active_only=true"),
        apiFetch<Designation[]>("/designations/?active_only=true"),
        apiFetch<PromotionRow[]>(`/employees/${employeeId}/promotions/`),
      ]);
      setEmp(e);
      setDepartments(depts);
      setDesignations(desigs);
      setPromotions(promos);

      setSalutation(e.salutation || "");
      setUnitId(e.unit ? String(e.unit) : "");
      setNature(e.nature_of_employment || e.employment_type || "");
      setFullPart(e.full_part_time || "Full-Time");
      setPosJoin(e.current_position_joining_date || "");
      setRelDate(e.relieving_date || "");
      setRetDate(e.retirement_date || "");
      setSpec(e.specialization || "");
      setCouncilName(e.medical_council_name || "");
      setCouncilReg(e.medical_council_reg_no || "");
      setRegDate(e.registration_date || "");
      setRegValid(e.registration_validity || "");
      setTeqStatus(e.nmc_teq_status || "Pending Verification");
      setTeqRemarks(e.nmc_teq_remarks || "");
      setPromoDept(String(e.department));
      setPromoDesig(String(e.designation));

      const u = await apiFetch<DepartmentUnit[]>(`/units/?department=${e.department}&active_only=true`);
      setUnits(u);
    } catch {}
  }, [employeeId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const saveReportFields = async () => {
    try {
      await apiFetch(`/employees/${employeeId}/`, {
        method: "PATCH",
        body: JSON.stringify({
          salutation,
          unit: unitId ? Number(unitId) : null,
          nature_of_employment: nature,
          full_part_time: fullPart,
          current_position_joining_date: posJoin || null,
          relieving_date: relDate || null,
          retirement_date: retDate || null,
          specialization: spec,
          medical_council_name: councilName,
          medical_council_reg_no: councilReg,
          registration_date: regDate || null,
          registration_validity: regValid || null,
        }),
      });
      toast({ title: "Institutional report fields saved", type: "success" });
      load();
    } catch (err) {
      toast({ title: "Save error", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const verifyTeq = async () => {
    try {
      await apiFetch(`/employees/${employeeId}/verify-nmc-teq/`, {
        method: "POST",
        body: JSON.stringify({ nmc_teq_status: teqStatus, nmc_teq_remarks: teqRemarks }),
      });
      toast({ title: `NMC TEQ status updated to ${teqStatus}`, type: "success" });
      load();
    } catch (err) {
      toast({ title: "Verification failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  const promoteEmployee = async () => {
    try {
      await apiFetch(`/employees/${employeeId}/promote/`, {
        method: "POST",
        body: JSON.stringify({
          new_designation: Number(promoDesig),
          new_department: Number(promoDept),
          new_unit: promoUnit ? Number(promoUnit) : null,
          effective_date: promoDate,
          order_number: promoOrder,
        }),
      });
      toast({ title: "Promotion recorded & current position updated", type: "success" });
      setPromoOrder("");
      load();
    } catch (err) {
      toast({ title: "Promotion failed", description: err instanceof ApiError ? err.message : undefined, type: "error" });
    }
  };

  if (!emp) return null;

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block font-semibold mb-1">Salutation</label>
          <input value={salutation} onChange={(e) => setSalutation(e.target.value)} placeholder="Dr. / Prof. / Mr. / Ms." className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Department Unit</label>
          <select value={unitId} onChange={(e) => setUnitId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
            <option value="">No Unit Assigned</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.unit_name} ({u.unit_code})</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Nature of Employment</label>
          <select value={nature} onChange={(e) => setNature(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
            <option value="Permanent">Permanent</option>
            <option value="Contractual">Contractual</option>
            <option value="Visiting">Visiting</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Full-Time / Part-Time</label>
          <select value={fullPart} onChange={(e) => setFullPart(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2">
            <option value="Full-Time">Full-Time</option>
            <option value="Part-Time">Part-Time</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Current Position Joining Date</label>
          <input type="date" value={posJoin} onChange={(e) => setPosJoin(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Specialization</label>
          <input value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="e.g. Cardiology" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Medical Council Name</label>
          <input value={councilName} onChange={(e) => setCouncilName(e.target.value)} placeholder="e.g. Tamil Nadu Medical Council" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Medical Council Reg No.</label>
          <input value={councilReg} onChange={(e) => setCouncilReg(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Relieving / Retirement Date</label>
          <div className="flex gap-1">
            <input type="date" title="Relieving Date" value={relDate} onChange={(e) => setRelDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2" />
            <input type="date" title="Retirement Date" value={retDate} onChange={(e) => setRetDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2" />
          </div>
        </div>
      </div>

      <button type="button" onClick={saveReportFields} className="inline-flex items-center gap-1.5 rounded-lg bg-[#153e75] dark:bg-blue-600 px-3.5 py-2 font-semibold text-white">
        <Save className="h-3.5 w-3.5" /> Save Report Fields
      </button>

      {/* NMC TEQ Verification */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
        <p className="font-bold text-[#153e75] dark:text-blue-400 flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4" /> NMC TEQ Verification ({emp.nmc_teq_status || "Pending Verification"})
        </p>
        <div className="grid sm:grid-cols-3 gap-2">
          <select disabled={!canVerifyTeq} value={teqStatus} onChange={(e) => setTeqStatus(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5">
            <option value="Pending Verification">Pending Verification</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
            <option value="Not Applicable">Not Applicable</option>
          </select>
          <input disabled={!canVerifyTeq} value={teqRemarks} onChange={(e) => setTeqRemarks(e.target.value)} placeholder="Verification remarks..." className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5" />
          {canVerifyTeq && (
            <button type="button" onClick={verifyTeq} className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white">
              Verify NMC TEQ
            </button>
          )}
        </div>
      </div>

      {/* Promote Employee & Promotion History */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
        <p className="font-bold text-[#153e75] dark:text-blue-400 flex items-center gap-1.5">
          <Award className="h-4 w-4" /> Promotion History &amp; Promote Employee
        </p>
        <div className="grid sm:grid-cols-5 gap-2">
          <select value={promoDesig} onChange={(e) => setPromoDesig(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5">
            {designations.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
          <select value={promoDept} onChange={(e) => setPromoDept(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5">
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={promoUnit} onChange={(e) => setPromoUnit(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5">
            <option value="">Same / No Unit</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.unit_name}</option>)}
          </select>
          <input type="date" value={promoDate} onChange={(e) => setPromoDate(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5" />
          <div className="flex gap-1">
            <input placeholder="Order #" value={promoOrder} onChange={(e) => setPromoOrder(e.target.value)} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5" />
            <button type="button" onClick={promoteEmployee} className="rounded bg-[#153e75] px-3 py-1.5 font-semibold text-white shrink-0">
              Promote
            </button>
          </div>
        </div>
        {promotions.length > 0 && (
          <ul className="space-y-1 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
            {promotions.map((p) => (
              <li key={p.id}>
                <strong>{p.effective_date}</strong>: {p.previous_designation_title || "—"} &rarr; <strong>{p.new_designation_title}</strong> ({p.new_department_name}{p.new_unit_name ? ` / ${p.new_unit_name}` : ""}) {p.order_number ? `[Order: ${p.order_number}]` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
