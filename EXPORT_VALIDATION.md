# Export Validation Report

## Formats Verified
1. **Excel (`.xlsx` via OpenPyXL)**:
   - Validated with `openpyxl.load_workbook`.
   - Preserves leading zeros on `student_id`, `registration_number` (`0025PG00001`), `admission_number`, `employee_id`, and `contact_number` using text format `@`.
   - Includes formula injection protection (`=`, `+`, `-`, `@`, `\t`, `\r` neutralized with `'`), institution header, bold column headers, frozen header row (`A6`), auto-filter, and auto-sized column widths.
   - Tested on empty datasets, Unicode strings (`Dr. Ārāv Müller 日本語`), and 10,000 records (`608,699` bytes).
2. **PDF (`.pdf` via ReportLab)**:
   - Validated `%PDF-` binary output in both A4 Portrait and A4 Landscape.
   - Repeats table headers across pages (`repeatRows=1`), wraps long cell text with `Paragraph`, includes institution header, page numbering (`Page X of Y`), and 3-column signature block.
3. **CSV (`.csv`)**:
   - UTF-8 with BOM (`utf-8-sig`) for Excel Unicode compatibility.
   - Formula injection protection verified: `=CMD('calc')` is neutralized to `'=CMD('calc')`.
   - Tested on 10,000 records (`1,237,974` bytes, `938.5 ms`).
