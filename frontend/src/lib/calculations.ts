export function previewEmployeeExperience(
  dateOfJoining: string,
  employmentEndDate?: string,
  employmentStatus = "Active"
): string {
  if (!dateOfJoining) return "Select Date of Joining";
  const doj = new Date(`${dateOfJoining}T00:00:00`);
  if (Number.isNaN(doj.getTime())) return "Invalid date";

  let ref = new Date();
  ref = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());

  if (
    ["Inactive", "Resigned", "Retired", "Archived"].includes(employmentStatus) &&
    employmentEndDate
  ) {
    const end = new Date(`${employmentEndDate}T00:00:00`);
    if (!Number.isNaN(end.getTime()) && end < ref) {
      ref = end;
    }
  }

  if (doj > ref) return "0 years, 0 months (Upcoming)";

  let years = ref.getFullYear() - doj.getFullYear();
  let months = ref.getMonth() - doj.getMonth();

  const lastDayOfRefMonth = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  const effectiveJoinDay = Math.min(doj.getDate(), lastDayOfRefMonth);
  if (ref.getDate() < effectiveJoinDay) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const yLabel = years === 1 ? "year" : "years";
  const mLabel = months === 1 ? "month" : "months";
  return `${years} ${yLabel}, ${months} ${mLabel}`;
}

export function previewStudentProgression(
  academicStartDate: string,
  durationYears = 3,
  offsetYears = 0,
  completionConfirmed = false,
  studentStatus = "Active",
  calendarStartMonth = 6,
  calendarStartDay = 1
): { display: string; reviewRequired: boolean } {
  const ref = new Date();
  const getPeriodStartYear = (d: Date) => {
    const boundary = new Date(d.getFullYear(), calendarStartMonth - 1, calendarStartDay);
    return d >= boundary ? d.getFullYear() : d.getFullYear() - 1;
  };
  const curSy = getPeriodStartYear(ref);
  const curPeriod = `${curSy}–${curSy + 1}`;

  if (!academicStartDate) {
    return { display: `Year 1 (${curPeriod})`, reviewRequired: false };
  }
  const start = new Date(`${academicStartDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) {
    return { display: `Year 1 (${curPeriod})`, reviewRequired: false };
  }

  const startSy = getPeriodStartYear(start);
  if (ref < start && curSy < startSy) {
    return { display: `Upcoming (${startSy}–${startSy + 1})`, reviewRequired: false };
  }

  const studyYear = Math.max(1, curSy - startSy + 1 + (offsetYears || 0));
  const reviewRequired =
    !completionConfirmed && studentStatus !== "Completed" && studyYear > Math.max(1, durationYears);

  return {
    display: reviewRequired
      ? `Year ${studyYear} (${curPeriod}) — Review Required`
      : `Year ${studyYear} (${curPeriod})`,
    reviewRequired,
  };
}
