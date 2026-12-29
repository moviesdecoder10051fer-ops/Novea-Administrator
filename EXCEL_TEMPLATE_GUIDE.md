# Excel Template & Export Guide

- **Reference Layout**: Derived from `backend/reports/templates/VMCH-Faculty-Reports.xlsx`.
- **Blank Templates**: Downloadable via `/api/v1/reports/faculty/blank-template/?report_key=unit_wise|nmc_faculty|annexure_a|all_three`.
- **Combined Workbook**: Contains three worksheets (`Unit-wise`, `NMC Faculty`, `Annexure A`).
- **Formatting**:
  - A4 Landscape (`fitToWidth=1`, `fitToHeight=0`), `10mm` (`0.39 in`) margins, Times New Roman font, thin black grid borders.
  - Text format (`@`) enforced on `Employee ID`, `AEBAS ID`, `Medical Council Registration Number`, and `Phone No.` to preserve leading zeros.
  - Formula injection protection prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`.
