import calendar
import re
import unicodedata
from datetime import date, timedelta
from typing import Any

from django.core.exceptions import ValidationError

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
PIN_INDIA_RE = re.compile(r"^[0-9]{6}$")
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def validate_person_name(value: str, field_label: str = "Name") -> str:
    """Allow Unicode letters (English, Tamil, etc.), combining marks, spaces, '.', \"'\", '-'."""
    if value is None:
        return ""
    text = value.strip()
    if not text:
        return ""
    if "<" in text or ">" in text:
        raise ValidationError(f"{field_label} must not contain HTML markup.")
    for ch in text:
        if ch in (" ", ".", "'", "-", "\u2019"):
            continue
        cat = unicodedata.category(ch)
        # Allow Unicode Letters (L*) and Combining Marks (M*) for Tamil/Indic vowel signs
        if cat[0] in ("L", "M"):
            continue
        raise ValidationError(
            f"{field_label} may only contain alphabetic characters (English/Tamil/Unicode), spaces, periods, hyphens, and apostrophes."
        )
    return text


def compose_full_name(salutation: str, first_name: str, last_name: str = "") -> str:
    """Compose display full_name without duplicating title/salutation prefixes."""
    sal = (salutation or "").strip()
    if sal.lower() == "none":
        sal = ""
    first = (first_name or "").strip()
    last = (last_name or "").strip()
    if sal and first:
        pattern = re.compile(rf"^\s*{re.escape(sal)}\s+", flags=re.IGNORECASE)
        first = pattern.sub("", first).strip()
    parts = [p for p in (sal, first, last) if p]
    return " ".join(parts)


def normalize_mobile_number(value: str) -> str:
    if not value:
        return ""
    raw = value.strip()
    # Keep leading + if present, strip spaces/hyphens/parentheses
    has_plus = raw.startswith("+")
    digits = re.sub(r"[^0-9]", "", raw)
    if not digits:
        return raw
    if has_plus:
        return f"+{digits}"
    return digits


def validate_mobile_number(value: str, field_label: str = "Mobile number") -> str:
    if not value:
        return ""
    raw = value.strip()
    if re.search(r"[a-zA-Z]", raw):
        raise ValidationError(f"{field_label} must not contain letters or scientific notation.")
    norm = normalize_mobile_number(raw)
    digits = norm.lstrip("+")
    if not digits.isdigit():
        raise ValidationError(f"{field_label} must contain digits only.")
    if norm.startswith("+91") and len(digits) != 12:
        raise ValidationError(f"{field_label} with +91 must have 10 digits after +91.")
    if not norm.startswith("+") and len(digits) not in (10, 11, 12):
        raise ValidationError(f"{field_label} must be a valid 10-digit mobile number (or 7–15 digits with country code).")
    if norm.startswith("+") and not (7 <= len(digits) <= 15):
        raise ValidationError(f"{field_label} must be between 7 and 15 digits.")
    return norm


def validate_pin_code(value: str, country: str = "India") -> str:
    if not value:
        return ""
    cleaned = value.strip()
    if country.strip().lower() in ("india", "in", ""):
        if not PIN_INDIA_RE.match(cleaned):
            raise ValidationError("Indian PIN code must be exactly 6 numeric digits.")
    else:
        if not re.match(r"^[A-Za-z0-9\-\s]{3,12}$", cleaned):
            raise ValidationError("Enter a valid postal/PIN code.")
    return cleaned


def validate_email_address(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if any(ch.isspace() for ch in cleaned) or not EMAIL_RE.match(cleaned):
        raise ValidationError("Enter a valid email address without spaces.")
    return cleaned


def validate_pan(value: str) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"\s+", "", value.strip()).upper()
    if not PAN_RE.match(cleaned):
        raise ValidationError("PAN must follow the format ABCDE1234F (5 letters, 4 digits, 1 letter).")
    return cleaned


def validate_aadhaar(value: str) -> str:
    if not value:
        return ""
    digits = re.sub(r"[\s\-]", "", value.strip())
    if not re.match(r"^[0-9]{12}$", digits):
        raise ValidationError("Aadhaar number must be exactly 12 numeric digits.")
    return digits


def validate_abha(value: str) -> str:
    if not value:
        return ""
    digits = re.sub(r"[\s\-]", "", value.strip())
    if not re.match(r"^[0-9]{14}$", digits):
        raise ValidationError("ABHA number must be exactly 14 numeric digits.")
    return digits


def validate_identifier_string(value: str, field_label: str = "Identifier", numeric_only: bool = False) -> str:
    if not value:
        return ""
    cleaned = value.strip()
    if numeric_only and not re.match(r"^[0-9]+$", cleaned):
        raise ValidationError(f"{field_label} must contain numeric digits only (leading zeros preserved).")
    if not re.match(r"^[A-Za-z0-9\-/_.]+$", cleaned):
        raise ValidationError(f"{field_label} contains invalid characters.")
    return cleaned


def calculate_calendar_duration(
    from_date: date | None,
    to_date: date | None = None,
) -> dict[str, Any]:
    """Exact calendar years, months, and days between two dates (leap-year & month-length aware)."""
    if not from_date:
        return {"years": 0, "months": 0, "days": 0, "display": "0 Years 0 Months 0 Days"}
    end = to_date or date.today()
    if from_date > end:
        return {"years": 0, "months": 0, "days": 0, "display": "0 Years 0 Months 0 Days"}

    years = end.year - from_date.year
    months = end.month - from_date.month
    days = end.day - from_date.day

    if days < 0:
        months -= 1
        prev_month = end.month - 1 or 12
        prev_year = end.year if end.month > 1 else end.year - 1
        days += calendar.monthrange(prev_year, prev_month)[1]

    if months < 0:
        years -= 1
        months += 12

    return {
        "years": years,
        "months": months,
        "days": days,
        "display": f"{years} Years {months} Months {days} Days",
    }


def _fmt_dmy(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def validate_experience_periods(
    periods: list[dict[str, Any]],
    as_of: date | None = None,
) -> list[dict[str, Any]]:
    """
    Enforce all Phase 1.8.3 experience date rules:
    - From Date required, not in future
    - To Date required unless is_ongoing is True; cleared (None) when is_ongoing is True
    - To Date >= From Date and not in future
    - Reject duplicate periods, duplicate start dates, multiple Currently Working entries, and overlaps
    """
    today = as_of or date.today()
    parsed: list[dict[str, Any]] = []
    seen_starts: dict[date, dict[str, Any]] = {}
    ongoing_entry: dict[str, Any] | None = None

    for idx, raw in enumerate(periods):
        desig = (raw.get("designation_title") or raw.get("designation") or raw.get("role_key") or "Appointment").strip()
        inst = (raw.get("institution") or "Institution").strip()
        if not inst:
            raise ValidationError(f"Experience #{idx + 1}: Institution is required.")

        f_str = str(raw.get("from_date") or "")[:10]
        if len(f_str) != 10:
            raise ValidationError(f"Experience #{idx + 1} ({desig}): From Date is required.")
        try:
            f_date = date.fromisoformat(f_str)
        except ValueError:
            raise ValidationError(f"Experience #{idx + 1} ({desig}): Invalid From Date.")
        if f_date > today:
            raise ValidationError(f"Experience #{idx + 1} ({desig}): From Date ({_fmt_dmy(f_date)}) cannot be in the future.")

        is_ongoing = bool(raw.get("is_ongoing"))
        t_date: date | None = None
        if is_ongoing:
            if ongoing_entry is not None:
                raise ValidationError(
                    f"Only one 'Currently Working' appointment is allowed. "
                    f"An active {ongoing_entry['desig']} appointment at {ongoing_entry['inst']} "
                    f"(from {_fmt_dmy(ongoing_entry['from_date'])}) already exists."
                )
            eff_to = today
        else:
            t_str = str(raw.get("to_date") or "")[:10]
            if len(t_str) != 10:
                raise ValidationError(f"Experience #{idx + 1} ({desig} at {inst}): To Date is required when 'Currently Working' is unchecked.")
            try:
                t_date = date.fromisoformat(t_str)
            except ValueError:
                raise ValidationError(f"Experience #{idx + 1} ({desig}): Invalid To Date.")
            if t_date > today:
                raise ValidationError(f"Experience #{idx + 1} ({desig}): To Date ({_fmt_dmy(t_date)}) cannot be in the future.")
            if t_date < f_date:
                raise ValidationError(f"Experience #{idx + 1} ({desig}): To Date ({_fmt_dmy(t_date)}) cannot be earlier than From Date ({_fmt_dmy(f_date)}).")
            eff_to = t_date

        if f_date in seen_starts:
            prev = seen_starts[f_date]
            if prev["to_date"] == t_date and prev["is_ongoing"] == is_ongoing:
                raise ValidationError(
                    f"Duplicate employment period: {prev['desig']} at {prev['inst']} already covers {_fmt_dmy(f_date)} to "
                    f"{'Currently Working' if is_ongoing else _fmt_dmy(eff_to)}."
                )
            raise ValidationError(
                f"Duplicate start date ({_fmt_dmy(f_date)}): conflicts with {prev['desig']} at {prev['inst']}."
            )

        for prev in parsed:
            if f_date <= prev["eff_to"] and eff_to >= prev["from_date"]:
                if prev["is_ongoing"]:
                    raise ValidationError(
                        f"This employment period overlaps an active {prev['desig']} appointment at {prev['inst']} "
                        f"starting {_fmt_dmy(prev['from_date'])}. Close that appointment before adding overlapping dates."
                    )
                next_avail = prev["eff_to"] + timedelta(days=1)
                raise ValidationError(
                    f"This employment period overlaps an existing {prev['desig']} appointment at {prev['inst']} "
                    f"from {_fmt_dmy(prev['from_date'])} to {_fmt_dmy(prev['eff_to'])}. "
                    f"The next available date after this appointment is {_fmt_dmy(next_avail)}."
                )

        entry = {
            "index": idx,
            "desig": desig,
            "inst": inst,
            "from_date": f_date,
            "to_date": t_date,
            "eff_to": eff_to,
            "is_ongoing": is_ongoing,
        }
        parsed.append(entry)
        seen_starts[f_date] = entry
        if is_ongoing:
            ongoing_entry = entry

    return parsed
