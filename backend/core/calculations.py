import calendar
from datetime import date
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
    elif study_year > duration:
        review_required = True
        status_note = "Review Required (Duration Elapsed)"
    elif progression_exception and progression_exception != "none":
        status_note = f"Exception: {progression_exception.replace('_', ' ').title()}"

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
