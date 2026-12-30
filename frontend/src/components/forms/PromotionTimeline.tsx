"use client";

import React, { useState } from "react";
import { ArrowRight, Award, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { calculateCalendarDuration } from "@/lib/validators";
import { Department, Designation } from "@/types";
import { DynamicFormGrid, GridField } from "./DynamicFormGrid";
import { MasterDropdown, SegmentedDateInput, SmartTextInput } from "./SmartInputs";

export interface PromotionRecord {
  id: number;
  previous_designation?: number | null;
  previous_designation_title?: string;
  new_designation: number;
  new_designation_title?: string;
  new_department: number;
  new_department_name?: string;
  effective_date: string;
  end_date?: string | null;
  order_number?: string;
  remarks?: string;
}

interface PromotionTimelineProps {
  employeeId?: number | null;
  promotions: PromotionRecord[];
  departments: Department[];
  designations: Designation[];
  currentDesignationId: string;
  currentDepartmentId: string;
  onPromotionAdded: () => void;
}

export function PromotionTimeline({
  employeeId,
  promotions,
  departments,
  designations,
  currentDesignationId,
  currentDepartmentId,
  onPromotionAdded,
}: PromotionTimelineProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [newDesig, setNewDesig] = useState("");
  const [newDept, setNewDept] = useState(currentDepartmentId || "");
  const [effDate, setEffDate] = useState("");
  const [orderNo, setOrderNo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const sortedAsc = [...promotions].sort((a, b) => a.effective_date.localeCompare(b.effective_date));

  const handleAddPromotion = async () => {
    if (!employeeId) return;
    if (!newDesig || !effDate) {
      setErrMsg("New Designation and Effective Date are required.");
      return;
    }
    setSaving(true);
    setErrMsg(null);
    try {
      await apiFetch(`/employees/${employeeId}/promotions/`, {
        method: "POST",
        body: JSON.stringify({
          previous_designation: currentDesignationId ? Number(currentDesignationId) : null,
          new_designation: Number(newDesig),
          new_department: Number(newDept || currentDepartmentId),
          effective_date: effDate,
          order_number: orderNo,
          remarks,
        }),
      });
      setShowAdd(false);
      setNewDesig("");
      setEffDate("");
      setOrderNo("");
      setRemarks("");
      onPromotionAdded();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Failed to record promotion.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[#153e75] dark:text-blue-400" />
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Promotion Timeline</h4>
        </div>
        {employeeId && (
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Promotion
          </button>
        )}
      </div>

      {/* Horizontal Connected Timeline */}
      {sortedAsc.length > 0 ? (
        <div className="overflow-x-auto pb-2">
          <div className="flex items-center gap-2 min-w-max">
            {sortedAsc.map((p, idx) => {
              const isCurrent = idx === sortedAsc.length - 1;
              const dur = calculateCalendarDuration(p.effective_date, p.end_date || undefined);
              return (
                <React.Fragment key={p.id}>
                  <div
                    className={`rounded-xl border p-3 min-w-[180px] ${
                      isCurrent
                        ? "border-[#153e75] dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/30"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {p.new_designation_title || "Designation"}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          isCurrent
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {isCurrent ? "Current" : "Previous"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {p.effective_date.split("-").reverse().join("/")}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{dur.display}</p>
                    {p.order_number && (
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Order: {p.order_number}
                      </p>
                    )}
                  </div>
                  {idx < sortedAsc.length - 1 && (
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-3">
          {employeeId
            ? "No promotions recorded yet. Use + Add Promotion to record a designation change."
            : "Save draft or register employee first to record promotion history."}
        </p>
      )}

      {showAdd && employeeId && (
        <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3">
          {errMsg && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errMsg}</p>}
          <DynamicFormGrid>
            <GridField width="third">
              <MasterDropdown
                label="New Designation"
                required
                value={newDesig}
                onChange={setNewDesig}
                options={designations.map((d) => ({ value: String(d.id), label: d.title }))}
              />
            </GridField>
            <GridField width="third">
              <MasterDropdown
                label="Department"
                value={newDept || currentDepartmentId}
                onChange={setNewDept}
                options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
              />
            </GridField>
            <GridField width="dob">
              <SegmentedDateInput label="Effective Date" required value={effDate} onChange={setEffDate} />
            </GridField>
            <GridField width="third">
              <SmartTextInput label="Promotion Order Number" value={orderNo} onChange={setOrderNo} />
            </GridField>
            <GridField width="half">
              <SmartTextInput label="Remarks" value={remarks} onChange={setRemarks} />
            </GridField>
          </DynamicFormGrid>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleAddPromotion}
              className="rounded-lg bg-[#153e75] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Promotion"}
            </button>
          </div>
        </div>
      )}

      {/* Promotion History Table */}
      {promotions.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-300 dark:border-slate-700">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2 text-left">Sl. No.</th>
                <th className="px-3 py-2 text-left">Previous Designation</th>
                <th className="px-3 py-2 text-left">New Designation</th>
                <th className="px-3 py-2 text-left">Department</th>
                <th className="px-3 py-2 text-left">Effective Date</th>
                <th className="px-3 py-2 text-left">Duration</th>
                <th className="px-3 py-2 text-left">Order Number</th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((p, idx) => (
                <tr key={p.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="px-3 py-2">{idx + 1}</td>
                  <td className="px-3 py-2">{p.previous_designation_title || "—"}</td>
                  <td className="px-3 py-2 font-semibold">{p.new_designation_title}</td>
                  <td className="px-3 py-2">{p.new_department_name || "—"}</td>
                  <td className="px-3 py-2">{p.effective_date.split("-").reverse().join("/")}</td>
                  <td className="px-3 py-2">
                    {calculateCalendarDuration(p.effective_date, p.end_date || undefined).display}
                  </td>
                  <td className="px-3 py-2">{p.order_number || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
