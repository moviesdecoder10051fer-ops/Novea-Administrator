# NMC Report & TEQ Verification Guide

- **Full-Time Faculty List (`NMC Faculty`)**: Filters full-time teaching faculty, displays dynamic `MONTH AND YEAR OF SUBMISSION OF DETAILS : <MONTH> - <YEAR>`, and computes non-overlapping completed calendar teaching years.
- **Annexure A (`ANNEXURE - A`)**: Separates `Date of Joining in current Position` (updated via `Promote Employee`) from original `Date of Joining in present college`.
- **NMC TEQ Verification**: Controlled via `POST /api/v1/employees/<id>/verify-nmc-teq/` (requires `can_verify_nmc_teq` or Administrator). Defaults to `Pending Verification` and never auto-marks `Yes`.
