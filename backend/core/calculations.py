import calendar
from datetime import date, timedelta
from typing import Any


def _subtract_months_safe(d: date) -> tuple[int, int]:
    return d.year, d.month


def calculate_employee_experience(
    date_of_joining: date | None,
    employment_end_date: date | None = None,
    employment_status: str = "Active",
    as_of: date | None = None,
) -> dict[str, Any]:
    """
    Authoritative calculation of completed calendar years and months of service.
    - Uses employment_end_date for inactive/separated employees when provided.
    - Handles leap years, varying month lengths, same-day joining, missing dates, and future dates.
    """
    ref_date = as_of or date.today()
    if employment_status in ("Inactive", "Resigned", "Retired", "Archived") and employment_end_date:
        ref_date = min(ref_date, employment_end_date)

    if not date_of_joining:
        return {
            "years": 0,
            "months": 0,
            "total_months": 0,
            "display": "N/A",
            "as_of": ref_date.isoformat(),
            "is_future": False,
        }

    if date_of_joining > ref_date:
        return {
            "years": 0,
            "months": 0,
            "total_months": 0,
            "display": "0 years, 0 months (Upcoming)",
            "as_of": ref_date.isoformat(),
            "is_future": True,
        }

    years = ref_date.year - date_of_joining.year
    months = ref_date.month - date_of_joining.month

    # Check if the day-of-month anniversary has not been reached in the current month
    last_day_of_ref_month = calendar.monthrange(ref_date.year, ref_date.month)[1]
    effective_join_day = min(date_of_joining.day, last_day_of_ref_month)
    if ref_date.day < effective_join_day:
        months -= 1

    if months < 0:
        years -= 1
        months += 12

    total_months = years * 12 + months
    y_label = "year" if years == 1 else "years"
    m_label = "month" if months == 1 else "months"

    return {
        "years": years,
        "months": months,
        "total_months": total_months,
        "display": f"{years} {y_label}, {months} {m_label}",
        "as_of": ref_date.isoformat(),
        "is_future": False,
    }


def get_academic_period_for_date(
    target_date: date,
    start_month: int = 6,
    start_day: int = 1,
) -> tuple[int, int, str]:
    """Return (start_year, end_year, label) for a given date based on institution calendar."""
    boundary = date(target_date.year, start_month, min(start_day, calendar.monthrange(target_date.year, start_month)[1]))
    if target_date >= boundary:
        sy = target_date.year
    else:
        sy = target_date.year - 1
    ey = sy + 1
    return sy, ey, f"{sy}–{ey}"


def calculate_student_progression(
    academic_start_date: date | None,
    programme_duration_years: int = 3,
    progression_exception: str = "none",
    progression_offset_years: int = 0,
    completion_confirmed: bool = False,
    student_status: str = "Active",
    calendar_start_month: int = 6,
    calendar_start_day: int = 1,
    as_of: date | None = None,
) -> dict[str, Any]:
    """
    Authoritative calculation of student's current academic year & study year.
    Never auto-graduates a student solely because programme duration elapsed.
    """
    ref_date = as_of or date.today()
    duration = max(1, int(programme_duration_years or 3))
    cur_sy, cur_ey, cur_period_label = get_academic_period_for_date(
        ref_date, calendar_start_month, calendar_start_day
    )

    if not academic_start_date:
        return {
            "current_academic_period": cur_period_label,
            "study_year": 1,
            "study_year_label": "Year 1",
            "programme_duration_years": duration,
            "review_required": False,
            "status_note": "Using default academic start",
            "display": f"Year 1 ({cur_period_label})",
        }

    start_sy, _, _ = get_academic_period_for_date(
        academic_start_date, calendar_start_month, calendar_start_day
    )

    if ref_date < academic_start_date and cur_sy < start_sy:
        return {
            "current_academic_period": cur_period_label,
            "study_year": 0,
            "study_year_label": "Upcoming",
            "programme_duration_years": duration,
            "review_required": False,
            "status_note": f"Starts {start_sy}–{start_sy + 1}",
            "display": f"Upcoming ({start_sy}–{start_sy + 1})",
        }

    raw_year = (cur_sy - start_sy) + 1 + int(progression_offset_years or 0)
    study_year = max(1, raw_year)

    review_required = False
    status_note = ""
    if completion_confirmed or student_status == "Completed":
        status_note = "Completed (Confirmed)"
        study_year_label = "Completed"
    elif study_year > duration:
        review_required = True
        status_note = "Review Required (Duration Elapsed)"
        study_year_label = f"Year {study_year}"
    elif progression_exception and progression_exception != "none":
        status_note = f"Exception: {progression_exception.replace('_', ' ').title()}"
        study_year_label = f"Year {study_year}"
    else:
        study_year_label = f"Year {study_year}"

    display = f"{study_year_label} ({cur_period_label})"
    if review_required:
        display = f"{study_year_label} ({cur_period_label}) — Review Required"

    return {
        "current_academic_period": cur_period_label,
        "study_year": study_year,
        "study_year_label": study_year_label,
        "programme_duration_years": duration,
        "review_required": review_required,
        "status_note": status_note,
        "display": display,
    }


def derive_student_batch(
    explicit_batch_label: str = "",
    academic_start_date: date | None = None,
    admission_academic_year_label: str = "",
    programme_duration_years: int = 3,
    extra_months: int = 0,
    calendar_start_month: int = 6,
    calendar_start_day: int = 1,
) -> dict[str, Any]:
    """
    Authoritative student cohort batch calculation.
    Uses explicit stored batch_label when valid; otherwise derives from admission
    start date (or admission academic year) + configured course duration & extra months.
    Never derives batch from current date.
    """
    duration = max(1, int(programme_duration_years or 3))
    extra_m = max(0, int(extra_months or 0))
    total_years_for_span = duration + ((extra_m + 11) // 12 if extra_m > 0 else 0)

    admission_year: int | None = None
    if academic_start_date:
        admission_year, _, _ = get_academic_period_for_date(
            academic_start_date, calendar_start_month, calendar_start_day
        )
    elif admission_academic_year_label:
        import re
        m = re.match(r"^\s*(\d{4})", str(admission_academic_year_label))
        if m:
            admission_year = int(m.group(1))

    clean_explicit = (explicit_batch_label or "").strip().replace("-", "–")
    if clean_explicit:
        import re
        m_exp = re.match(r"^\s*(\d{4})\s*–\s*(\d{4})\s*$", clean_explicit)
        if m_exp:
            start_y, end_y = int(m_exp.group(1)), int(m_exp.group(2))
            exp_date = (
                add_calendar_years_months(academic_start_date, duration, extra_m).isoformat()
                if academic_start_date
                else f"{end_y}-05-31"
            )
            return {
                "batch": f"{start_y}–{end_y}",
                "admission_year": start_y,
                "completion_year": end_y,
                "expected_completion_date": exp_date,
                "duration_years": duration,
                "extra_months": extra_m,
                "duration_display": f"{duration} yrs" + (f" {extra_m} mos" if extra_m else ""),
            }
        return {
            "batch": clean_explicit,
            "admission_year": admission_year,
            "completion_year": (admission_year + total_years_for_span) if admission_year else None,
            "expected_completion_date": (
                add_calendar_years_months(academic_start_date, duration, extra_m).isoformat()
                if academic_start_date
                else ""
            ),
            "duration_years": duration,
            "extra_months": extra_m,
            "duration_display": f"{duration} yrs" + (f" {extra_m} mos" if extra_m else ""),
        }

    if admission_year is None:
        return {
            "batch": "",
            "admission_year": None,
            "completion_year": None,
            "expected_completion_date": "",
            "duration_years": duration,
            "extra_months": extra_m,
            "duration_display": f"{duration} yrs" + (f" {extra_m} mos" if extra_m else ""),
        }

    completion_year = admission_year + total_years_for_span
    exp_date = (
        add_calendar_years_months(academic_start_date, duration, extra_m).isoformat()
        if academic_start_date
        else f"{completion_year}-05-31"
    )
    return {
        "batch": f"{admission_year}–{completion_year}",
        "admission_year": admission_year,
        "completion_year": completion_year,
        "expected_completion_date": exp_date,
        "duration_years": duration,
        "extra_months": extra_m,
        "duration_display": f"{duration} yrs" + (f" {extra_m} mos" if extra_m else ""),
    }


def add_calendar_years_months(d: date, years: int, months: int) -> date:
    """Advance date by calendar years and months, clamping day to month length (handles Feb 29 / month-ends)."""
    total_months = (d.year * 12 + (d.month - 1)) + (years * 12 + months)
    y, m_zero = divmod(total_months, 12)
    m = m_zero + 1
    max_day = calendar.monthrange(y, m)[1]
    return date(y, m, min(d.day, max_day))


def calculate_calendar_duration(
    start_date: date | None,
    end_date: date | None,
    inclusive_end: bool = True,
) -> dict[str, Any]:
    """
    Exact calendar-aware years, months, and days between start_date and end_date.
    With inclusive_end=True (default), 08.06.2020 to 07.06.2021 equals 1 year, 0 months, 0 days.
    Never divides by 365 or 30.
    """
    if not start_date or not end_date or end_date < start_date:
        return {"years": 0, "months": 0, "days": 0, "display": "0 years, 0 months, 0 days"}

    eff_end = end_date + timedelta(days=1) if inclusive_end else end_date
    if eff_end <= start_date:
        return {"years": 0, "months": 0, "days": 0, "display": "0 years, 0 months, 0 days"}

    years = eff_end.year - start_date.year
    if add_calendar_years_months(start_date, years, 0) > eff_end:
        years -= 1
    after_years = add_calendar_years_months(start_date, years, 0)

    months = (eff_end.year - after_years.year) * 12 + (eff_end.month - after_years.month)
    if add_calendar_years_months(start_date, years, months) > eff_end:
        months -= 1
    after_months = add_calendar_years_months(start_date, years, months)

    days = (eff_end - after_months).days
    y_lbl = "year" if years == 1 else "years"
    m_lbl = "month" if months == 1 else "months"
    d_lbl = "day" if days == 1 else "days"
    return {
        "years": years,
        "months": months,
        "days": days,
        "display": f"{years} {y_lbl}, {months} {m_lbl}, {days} {d_lbl}",
    }


def merge_date_intervals(intervals: list[tuple[date, date]]) -> list[tuple[date, date]]:
    """Merge overlapping or contiguous (next-day) inclusive [start, end] date intervals."""
    if not intervals:
        return []
    sorted_iv = sorted(intervals, key=lambda x: (x[0], x[1]))
    merged = [sorted_iv[0]]
    for s, e in sorted_iv[1:]:
        prev_s, prev_e = merged[-1]
        if s <= prev_e + timedelta(days=1):
            merged[-1] = (prev_s, max(prev_e, e))
        else:
            merged.append((s, e))
    return merged


def duration_from_intervals(intervals: list[tuple[date, date]], inclusive_end: bool = True) -> dict[str, Any]:
    """Compute total calendar years, months, days from the union of intervals without double-counting."""
    merged = merge_date_intervals(intervals)
    if not merged:
        return {"years": 0, "months": 0, "days": 0, "display": "0 years, 0 months, 0 days"}

    # Sum individual disjoint calendar durations carrying days/months accurately via anchor date
    anchor = date(2000, 1, 1)
    cursor = anchor
    total_years = 0
    total_months = 0
    total_days = 0
    for s, e in merged:
        dur = calculate_calendar_duration(s, e, inclusive_end=inclusive_end)
        total_years += dur["years"]
        total_months += dur["months"]
        total_days += dur["days"]
        cursor = add_calendar_years_months(cursor, dur["years"], dur["months"]) + timedelta(days=dur["days"])

    if len(merged) == 1:
        return calculate_calendar_duration(merged[0][0], merged[0][1], inclusive_end=inclusive_end)

    # Normalize carried days/months using calendar progression from anchor
    return calculate_calendar_duration(anchor, cursor - timedelta(days=1), inclusive_end=True)


def detect_overlapping_periods(periods: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Return conflict warnings for overlapping full-time experience periods without deleting concurrent records."""
    warnings: list[dict[str, Any]] = []
    valid = [p for p in periods if p.get("from_date") and p.get("eff_to_date")]
    for i in range(len(valid)):
        for j in range(i + 1, len(valid)):
            a, b = valid[i], valid[j]
            if a["from_date"] <= b["eff_to_date"] and b["from_date"] <= a["eff_to_date"]:
                # Only warn if both look full-time
                if "part" not in (a.get("appointment_type") or "").lower() and "part" not in (b.get("appointment_type") or "").lower():
                    warnings.append({
                        "period_a": f"{a.get('designation_title') or a.get('role_key')} at {a.get('institution')}",
                        "period_b": f"{b.get('designation_title') or b.get('role_key')} at {b.get('institution')}",
                        "overlap_from": max(a["from_date"], b["from_date"]).isoformat(),
                        "overlap_to": min(a["eff_to_date"], b["eff_to_date"]).isoformat(),
                    })
    return warnings


TEACHING_ROLE_KEYS = {"jr", "jr1", "jr2", "jr3", "sr", "tutor", "demonstrator", "asst_prof", "assoc_prof", "professor"}


def summarize_employee_experience(
    employee: Any,
    as_of: date | None = None,
    current_institution_aliases: tuple[str, ...] = ("vmmch", "vinayaka"),
) -> dict[str, Any]:
    """
    Authoritative experience summary across all EmployeeExperiencePeriod rows + current VMCH service.
    """
    ref_date = as_of or date.today()
    periods = list(employee.experience_periods.all().order_by("from_date", "id"))
    period_rows: list[dict[str, Any]] = []
    all_intervals: list[tuple[date, date]] = []
    teaching_intervals: list[tuple[date, date]] = []
    verified_teaching_intervals: list[tuple[date, date]] = []
    prev_inst_intervals: list[tuple[date, date]] = []
    curr_inst_intervals: list[tuple[date, date]] = []
    role_intervals: dict[str, list[tuple[date, date]]] = {}
    raw_for_overlap: list[dict[str, Any]] = []

    for p in periods:
        if p.role_key in ("graded", "classified", "advisor"):
            continue
        eff_to = ref_date if p.is_ongoing else p.to_date
        if eff_to and eff_to > ref_date and p.is_ongoing:
            eff_to = ref_date
        dur = calculate_calendar_duration(p.from_date, eff_to, inclusive_end=True) if (p.from_date and eff_to) else {"years": 0, "months": 0, "days": 0, "display": ""}

        if p.from_date and eff_to and eff_to >= p.from_date:
            iv = (p.from_date, eff_to)
            all_intervals.append(iv)
            inst_l = (p.institution or "").lower()
            if any(alias in inst_l for alias in current_institution_aliases):
                curr_inst_intervals.append(iv)
            else:
                prev_inst_intervals.append(iv)

            norm_role = "jr" if p.role_key in ("jr1", "jr2", "jr3") else p.role_key
            if p.is_teaching and norm_role in TEACHING_ROLE_KEYS:
                teaching_intervals.append(iv)
                role_intervals.setdefault(norm_role, []).append(iv)
                if p.is_verified_eligible is True:
                    verified_teaching_intervals.append(iv)

            raw_for_overlap.append({
                "role_key": p.role_key,
                "designation_title": p.designation_title or p.get_role_key_display(),
                "institution": p.institution,
                "appointment_type": p.appointment_type,
                "from_date": p.from_date,
                "eff_to_date": eff_to,
            })

        period_rows.append({
            "id": p.id,
            "role_key": p.role_key,
            "designation_title": p.designation_title or p.get_role_key_display(),
            "department": p.department,
            "institution": p.institution,
            "institution_code": p.institution_code,
            "institution_location": p.institution_location,
            "from_date": p.from_date.isoformat() if p.from_date else "",
            "to_date": p.to_date.isoformat() if p.to_date else "",
            "eff_to_date": eff_to.isoformat() if eff_to else "",
            "is_ongoing": p.is_ongoing,
            "appointment_type": p.appointment_type,
            "is_teaching": p.is_teaching,
            "pg_residency_type": p.pg_residency_type,
            "verification_status": p.verification_status,
            "is_verified_eligible": p.is_verified_eligible,
            "certificate_document_id": p.certificate_document_id,
            "remarks": p.remarks,
            "years": dur["years"],
            "months": dur["months"],
            "days": dur["days"],
            "display": dur["display"],
        })

    # Include employee.date_of_joining in total professional & current institution service if no ongoing period covers it
    if getattr(employee, "date_of_joining", None):
        vmch_end = ref_date
        if getattr(employee, "employment_status", "") in ("Inactive", "Resigned", "Retired", "Archived") and getattr(employee, "employment_end_date", None):
            vmch_end = min(ref_date, employee.employment_end_date)
        if vmch_end >= employee.date_of_joining and not curr_inst_intervals:
            curr_inst_intervals.append((employee.date_of_joining, vmch_end))
            all_intervals.append((employee.date_of_joining, vmch_end))

    # Current designation experience: latest ongoing period or current_position_joining_date
    ongoing = [r for r in period_rows if r["is_ongoing"]]
    if ongoing:
        latest = ongoing[-1]
        cur_desig_dur = {"years": latest["years"], "months": latest["months"], "days": latest["days"], "display": latest["display"]}
    elif getattr(employee, "current_position_joining_date", None):
        cur_desig_dur = calculate_calendar_duration(employee.current_position_joining_date, ref_date, inclusive_end=True)
    elif getattr(employee, "date_of_joining", None):
        cur_desig_dur = calculate_calendar_duration(employee.date_of_joining, ref_date, inclusive_end=True)
    else:
        cur_desig_dur = {"years": 0, "months": 0, "days": 0, "display": "0 years, 0 months, 0 days"}

    designation_wise = {}
    for rk in ("jr", "sr", "tutor", "demonstrator", "asst_prof", "assoc_prof", "professor"):
        designation_wise[rk] = duration_from_intervals(role_intervals.get(rk, []), inclusive_end=True)

    return {
        "as_of": ref_date.isoformat(),
        "periods": period_rows,
        "designation_wise": designation_wise,
        "total_professional_experience": duration_from_intervals(all_intervals, inclusive_end=True),
        "total_recorded_teaching_experience": duration_from_intervals(teaching_intervals, inclusive_end=True),
        "total_verified_eligible_teaching_experience": duration_from_intervals(verified_teaching_intervals, inclusive_end=True),
        "current_institution_service": duration_from_intervals(curr_inst_intervals, inclusive_end=True),
        "previous_institution_experience": duration_from_intervals(prev_inst_intervals, inclusive_end=True),
        "current_designation_experience": cur_desig_dur,
        "overlap_warnings": detect_overlapping_periods(raw_for_overlap),
    }
