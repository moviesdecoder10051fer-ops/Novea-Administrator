# Phase 1.8.9 Employee Field-by-Field Comparison Report

Verified in `backend/core/tests/test_phase189_comprehensive.py::test_phase189_ten_employees_roundtrip_and_comparison` (10 synthetic employees: 2 fully populated, 1 mandatory-only, 7 partial combinations) and `test_phase189_five_period_teaching_experience_and_validation`.

| Field Group | Submitted Value | Retrieved Value (`GET /employees/<id>/` & Edit) | Post-Edit (1-Field Update) | Match Status |
|---|---|---|---|---|
| **Salutation / First / Last / Full Name** | `Dr.`, `Detailed One`, `K`, `Dr. Detailed One K` | Identical | Preserved | PASS |
| **Father / Mother / Guardian / Relationship** | `Father One`, `Mother One`, `Guardian One`, `Father` | Identical (`extra_fields.registration_details.personal` + `guardian_name`) | Preserved | PASS |
| **Mother Tongue & Languages Known** | `Tamil`, `[{Tamil, R/W/S}, {English, R/W/S}]` | Identical | Preserved | PASS |
| **DOB & Calculated Age** | `1988-04-15` | `1988-04-15`, `calculated_age` computed | Preserved | PASS |
| **Contact & Emergency Contact** | `0987654321`, `detailed1_189@example.invalid`, `Emergency1` | Leading zero & fields identical | Preserved | PASS |
| **Present & Permanent Address (`same_as_present`)** | `10 Medical Campus Road, Karaikal`, `Kāraikāl`, `Puducherry`, `609609` | Identical (`address` + `declaration_profile.permanent_address` + `registration_details.address`) | Preserved | PASS |
| **Qualifications (Multiple)** | `MBBS` (VMCH Karaikal / Pondicherry Univ) + `MD` (JIPMER) | 2/2 rows returned in `qualifications[]` | Preserved (not wiped) | PASS |
| **Medical Registration** | `Tamil Nadu Medical Council`, `008811` | Leading zero & council identical | Preserved | PASS |
| **Teaching Experience (7-Yr & 5-Period)** | `01.12.2019–30.11.2022` + `01.12.2022–30.11.2026`; and 5-period JR→Assoc Prof | `experience_periods[]` + `experience_summary.total_teaching_experience = "7 years, 0 months"` + Declaration Q12 | Preserved | PASS |
| **Sensitive Identifiers** | `aebas_id=00556671`, `hpr_id=HPR-001`, `abha_id`, `pan`, `aadhaar` | Identical for authorized admin; redacted for unauthorized viewer | Preserved | PASS |
| **Supporting Documents** | Synthetic PDF uploaded to draft | Linked to official `Employee` on finalize | Preserved | PASS |
| **Remarks (Edited Field)** | `Detailed synthetic employee 1` → `Edited remark 1` | Updated cleanly without altering `employee_id` or other fields | Updated | PASS |

**Result**: **ZERO** unexplained missing or changed values across all 10 synthetic employees.
