export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const PIN_INDIA_RE = /^[0-9]{6}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validatePersonName(value: string, label = "Name"): string | null {
  const text = (value || "").trim();
  if (!text) return null;
  if (text.includes("<") || text.includes(">")) {
    return `${label} must not contain HTML markup.`;
  }
  for (const ch of text) {
    if (ch === " " || ch === "." || ch === "'" || ch === "-" || ch === "\u2019") continue;
    if (/[\p{L}\p{M}]/u.test(ch)) continue;
    return `${label} may only contain letters (English/Tamil/Unicode), spaces, periods, hyphens, and apostrophes.`;
  }
  return null;
}

export function normalizeMobileNumber(value: string): string {
  const raw = (value || "").trim();
  if (!raw) return "";
  const hasPlus = raw.startsWith("+");
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return raw;
  return hasPlus ? `+${digits}` : digits;
}

export function validateMobileNumber(value: string, label = "Mobile number"): string | null {
  const raw = (value || "").trim();
  if (!raw) return null;
  if (/[a-zA-Z]/.test(raw)) return `${label} must not contain letters.`;
  const norm = normalizeMobileNumber(raw);
  const digits = norm.replace(/^\+/, "");
  if (!/^[0-9]+$/.test(digits)) return `${label} must contain digits only.`;
  if (norm.startsWith("+91") && digits.length !== 12) {
    return `${label} with +91 must have 10 digits after +91.`;
  }
  if (!norm.startsWith("+") && ![10, 11, 12].includes(digits.length)) {
    return `${label} must be a valid 10-digit mobile number.`;
  }
  if (norm.startsWith("+") && (digits.length < 7 || digits.length > 15)) {
    return `${label} must be between 7 and 15 digits.`;
  }
  return null;
}

export function validatePinCode(value: string, country = "India"): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
  if (["india", "in", ""].includes(country.trim().toLowerCase())) {
    if (!PIN_INDIA_RE.test(cleaned)) return "Indian PIN code must be exactly 6 digits.";
  } else if (!/^[A-Za-z0-9\-\s]{3,12}$/.test(cleaned)) {
    return "Enter a valid postal/PIN code.";
  }
  return null;
}

export function validateEmailAddress(value: string): string | null {
  const cleaned = (value || "").trim();
  if (!cleaned) return null;
  if (/\s/.test(cleaned) || !EMAIL_RE.test(cleaned)) {
    return "Enter a valid email address without spaces.";
  }
  return null;
}

export function validatePan(value: string): string | null {
  const cleaned = (value || "").replace(/\s+/g, "").toUpperCase();
  if (!cleaned) return null;
  if (!PAN_RE.test(cleaned)) return "PAN must follow ABCDE1234F (5 letters, 4 digits, 1 letter).";
  return null;
}

export function validateAadhaar(value: string): string | null {
  const digits = (value || "").replace(/[\s-]/g, "");
  if (!digits) return null;
  if (!/^[0-9]{12}$/.test(digits)) return "Aadhaar must be exactly 12 numeric digits.";
  return null;
}

export function validateAbha(value: string): string | null {
  const digits = (value || "").replace(/[\s-]/g, "");
  if (!digits) return null;
  if (!/^[0-9]{14}$/.test(digits)) return "ABHA number must be exactly 14 numeric digits.";
  return null;
}

export function daysInMonth(month: number, year: number): number {
  if (month < 1 || month > 12) return 0;
  return new Date(year, month, 0).getDate();
}

export function validateSegmentedDate(
  dd: string,
  mm: string,
  yyyy: string,
  options: { allowFuture?: boolean; label?: string } = {}
): { iso: string | null; error: string | null } {
  const { allowFuture = false, label = "Date" } = options;
  if (!dd && !mm && !yyyy) return { iso: "", error: null };
  if (dd.length !== 2 || mm.length !== 2 || yyyy.length !== 4) {
    return { iso: null, error: `${label} must be complete (DD/MM/YYYY).` };
  }
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yyyy);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y) || y < 1900 || y > 2100) {
    return { iso: null, error: `${label} has an invalid year.` };
  }
  if (m < 1 || m > 12) {
    return { iso: null, error: `${label}: month must be between 01 and 12.` };
  }
  const maxD = daysInMonth(m, y);
  if (d < 1 || d > maxD) {
    return { iso: null, error: `${label}: ${dd}/${mm}/${yyyy} is not a valid calendar date.` };
  }
  const iso = `${yyyy}-${mm}-${dd}`;
  if (!allowFuture) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (iso > todayIso) {
      return { iso: null, error: `${label} cannot be in the future.` };
    }
  }
  return { iso, error: null };
}

export function calculateAgeFromDob(isoDob?: string | null): number | null {
  if (!isoDob || !/^\d{4}-\d{2}-\d{2}$/.test(isoDob)) return null;
  const [y, m, d] = isoDob.split("-").map(Number);
  const today = new Date();
  const dob = new Date(y, m - 1, d);
  if (dob > today) return null;
  let age = today.getFullYear() - y;
  const curM = today.getMonth() + 1;
  const curD = today.getDate();
  if (curM < m || (curM === m && curD < d)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function calculateCalendarDuration(
  fromIso?: string | null,
  toIso?: string | null
): { years: number; months: number; days: number; display: string } {
  if (!fromIso || !/^\d{4}-\d{2}-\d{2}$/.test(fromIso)) {
    return { years: 0, months: 0, days: 0, display: "0 Years 0 Months 0 Days" };
  }
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const end = toIso && /^\d{4}-\d{2}-\d{2}$/.test(toIso) ? toIso.split("-").map(Number) : null;
  const now = new Date();
  const ey = end ? end[0] : now.getFullYear();
  const em = end ? end[1] : now.getMonth() + 1;
  const ed = end ? end[2] : now.getDate();

  if (ey < fy || (ey === fy && em < fm) || (ey === fy && em === fm && ed < fd)) {
    return { years: 0, months: 0, days: 0, display: "0 Years 0 Months 0 Days" };
  }

  let years = ey - fy;
  let months = em - fm;
  let days = ed - fd;

  if (days < 0) {
    months -= 1;
    const prevM = em - 1 || 12;
    const prevY = em > 1 ? ey : ey - 1;
    days += daysInMonth(prevM, prevY);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    years,
    months,
    days,
    display: `${years} Years ${months} Months ${days} Days`,
  };
}

export function stripDuplicateTitle(salutation: string, firstName: string): string {
  const sal = (salutation || "").trim();
  if (!sal || sal.toLowerCase() === "none") return firstName;
  const escaped = sal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return firstName.replace(new RegExp(`^\\s*${escaped}\\s+`, "i"), "");
}

export function composeFullName(salutation: string, firstName: string, lastName = ""): string {
  const sal = (salutation || "").trim();
  const cleanSal = !sal || sal.toLowerCase() === "none" ? "" : sal;
  const first = stripDuplicateTitle(cleanSal, firstName || "").trim();
  const last = (lastName || "").trim();
  return [cleanSal, first, last].filter(Boolean).join(" ");
}
