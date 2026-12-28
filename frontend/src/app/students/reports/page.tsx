"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, Download, FileText, Layers, Printer } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { apiFetch, ApiError, downloadExportFile } from "@/lib/api";
import { useToast } from "@/components/providers/AppProviders";
import type { AcademicYear, Course, Department, PGStudent } from "@/types";

interface StudentReportResponse {
  records: PGStudent[];
  total_count: number;
  summary: {
    active: number;
    by_course: Array<{ course__name: string; count: number }>;
    by_academic_year: Array<{ academic_year__label: string; count: number }>;
  };
  institution: {
    institution_name: string;
    short_name: string;
    address: string;
    logo_url: string | null;
  };
  report_settings: {
    report_header: string;
    report_footer: string;
    signature_left_label: string;
    signature_center_label: string;
    signature_right_label: string;
    default_paper_size: string;
    default_orientation: "portrait" | "landscape";
  };
  generated_at: string;
}

interface DocTemplate {
  id: number;
  name: string;
  template_type: string;
  module: string;
  description: string;
  placeholders: string[];
  is_approved: boolean;
}

function PGStudentReportInner() {
  const searchParams = useSearchParams();
  const initialStuId = searchParams.get("student_id") || "";
  const { toast } = useToast();

  const [reportType, setReportType] = useState(initialStuId ? "individual" : "summary");
  const [studentId, setStudentId] = useState(initialStuId);
  const [academicYear, setAcademicYear] = useState("");
  const [course, setCourse] = useState("");
  const [department, setDepartment] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [customTitle, setCustomTitle] = useState("PG Student Joining & Academic Report");
  const [includeSignatures, setIncludeSignatures] = useState(true);

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [templates, setTemplates] = useState<DocTemplate[]>([]);
  const [data, setData] = useState<StudentReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AcademicYear[]>("/academic-years/").then(setAcademicYears).catch(() => {});
    apiFetch<Course[]>("/courses/").then(setCourses).catch(() => {});
    apiFetch<Department[]>("/departments/").then(setDepartments).catch(() => {});
    apiFetch<DocTemplate[]>("/reports/templates/").then((res) => setTemplates(Array.isArray(res) ? res : [])).catch(() => {});
  }, []);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set("report_type", reportType);
      if (studentId) p.set("student_id", studentId);
      if (academicYear) p.set("academic_year", academicYear);
      if (course) p.set("course", course);
      if (department) p.set("department", department);
      if (statusFilter) p.set("student_status", statusFilter);
      const res = await apiFetch<StudentReportResponse>(`/reports/students/?${p.toString()}`);
      setData(res);
    } catch {
      toast({ title: "Failed to load PG student report", type: "error" });
    } finally {
      setLoading(false);
    }
  }, [reportType, studentId, academicYear, course, department, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPreview();
    }, 0);
    return () => clearTimeout(t);
  }, [loadPreview]);

  const handleDownload = async (format: "pdf" | "xlsx" | "csv") => {
    try {
      await downloadExportFile(
        "/exports/students/",
        {
          format,
          scope: "filtered",
          student_id: studentId || undefined,
          academic_year: academicYear || undefined,
          course: course || undefined,
          department: department || undefined,
          student_status: statusFilter || undefined,
          orientation,
          report_title: customTitle,
          include_signatures: includeSignatures,
        },
        `pg_student_report.${format}`
      );
      toast({ title: `Downloaded ${format.toUpperCase()} report`, type: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Download failed";
      toast({ title: "Export Error", description: msg, type: "error" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">PG Student Report Builder</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate A4 printable joining reports, course-wise summaries, and reusable document previews.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Preview
            </button>
            <button
              type="button"
              onClick={() => handleDownload("pdf")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-2 text-xs font-semibold text-white"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF (A4)
            </button>
            <button
              type="button"
              onClick={() => handleDownload("xlsx")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => handleDownload("csv")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Report Type</label>
            <select
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value);
                if (e.target.value !== "individual") setStudentId("");
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="summary">Student Summary Report</option>
              <option value="joining">PG Joining Report</option>
              <option value="academic_year">Academic Year Report</option>
              <option value="course">Course-wise Report</option>
              <option value="department">Department-wise Report</option>
              <option value="individual">Individual Student Report</option>
              <option value="custom">Custom Filtered Report</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Report Title</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Academic Year</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Academic Years</option>
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>{ay.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Course</label>
            <select
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold mb-1">Student Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="On Leave">On Leave</option>
              <option value="Discontinued">Discontinued</option>
            </select>
          </div>

          <div className="flex items-end gap-3 sm:col-span-2">
            <div className="flex-1">
              <label className="block font-semibold mb-1">A4 Orientation</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as "portrait" | "landscape")}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSignatures}
                onChange={(e) => setIncludeSignatures(e.target.checked)}
              />
              <span>Signatures</span>
            </label>
          </div>
        </div>
      </div>

      {/* Reusable Template Registry Banner */}
      {templates.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 no-print">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="h-4 w-4 text-[#1e3a5f] dark:text-blue-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Reusable Document Template Registry (Awaiting Approved Institutional Formats)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {templates.map((tpl) => (
              <div key={tpl.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{tpl.name}</span>
                  <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    {tpl.is_approved ? "Approved" : "Pending Template"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{tpl.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* A4 Printable Preview */}
      <div
        className={`print-sheet mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white text-slate-900 p-8 shadow-sm ${
          orientation === "landscape" ? "max-w-[1100px]" : "max-w-[820px]"
        }`}
      >
        {loading || !data ? (
          <div className="py-12 text-center text-sm text-slate-500">Generating report preview...</div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#1e3a5f] text-white">
                  <Building2 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-slate-900">{data.institution.institution_name}</h1>
                  <p className="text-xs text-slate-600">{data.institution.address}</p>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                <p className="font-semibold text-slate-700">{data.report_settings.report_header}</p>
                <p>Generated: {new Date(data.generated_at).toLocaleString()}</p>
                <p>Records: {data.total_count}</p>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">{customTitle}</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
              <div>Total Matched: <strong>{data.total_count}</strong></div>
              <div>Active PG Students: <strong>{data.summary.active}</strong></div>
            </div>

            {data.records.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No PG student records match the selected filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#1e3a5f] text-white">
                      <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Student ID</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Reg. No.</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Full Name</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Course</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">AY</th>
                      <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.map((stu, idx) => (
                      <tr key={stu.id} className={idx % 2 === 1 ? "bg-slate-50" : "bg-white"}>
                        <td className="border border-slate-300 px-2 py-1.5">{idx + 1}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono">{stu.student_id}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono">{stu.registration_number}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-medium">{stu.full_name}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{stu.course_name}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{stu.academic_year_label}</td>
                        <td className="border border-slate-300 px-2 py-1.5">{stu.student_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {includeSignatures && (
              <div className="pt-10 grid grid-cols-3 gap-6 text-center text-xs text-slate-700">
                <div>
                  <div className="border-t border-slate-400 pt-1.5 mx-4">
                    {data.report_settings.signature_left_label}
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1.5 mx-4">
                    {data.report_settings.signature_center_label}
                  </div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-1.5 mx-4">
                    {data.report_settings.signature_right_label}
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 pt-2 flex justify-between text-[10px] text-slate-500">
              <span>{data.report_settings.report_footer}</span>
              <span>A4 {orientation.toUpperCase()} &bull; Page 1</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PGStudentReportPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading report...</div>}>
        <PGStudentReportInner />
      </Suspense>
    </AppShell>
  );
}
