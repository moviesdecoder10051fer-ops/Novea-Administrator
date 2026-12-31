# Known Limitations (Phase 1)

1. **Vercel Python Hosting**: Because the Django backend uses ReportLab/OpenPyXL/local backup snapshots (`BACKUP_ROOT`) and session persistence, deploying the backend on a persistent Python PaaS (Render/Railway/Fly.io) is recommended over Vercel serverless Python functions.
2. **Institutional Assets & Templates**:
   - The VMCH emblem, CSVS IT Tech badge, and geometric campus backdrop in `frontend/public/` are clean institutional vector assets created for local/Phase 1 use until official high-resolution institutional photographs and logos are supplied.
   - Employee and PG Student forms and `DocumentTemplate` entries use provisional fields and placeholders until the institution supplies official approved forms, certificates, and mark sheet templates.
3. **Auto Trigger Module**: Intentionally disabled in Phase 1 (`module_enabled=False`, `403 Forbidden` on mutations).
4. **Large PDF Exports**: Very large PDF exports (e.g., 5,000+ rows) are synchronous and memory-bound in ReportLab; for bulk archival exports of 10,000+ rows, Excel (`.xlsx`) or CSV (`.csv`) is recommended.
5. **Employee Declaration Forms — Institutional Proofread & Unresolved Fidelity Questions**:
   - The three declaration templates (`faculty`, `faculty_sr_tutor`, `resident_sr`) were transcribed from typed HTML drafts in `VMCH_Declaration_Integration_Kit/` without the original camera photographs; all three default to **Draft Mode** (`is_approved=False`) until an Administrator verifies them against the official institutional originals and approves them in **Settings → Report Settings**.
   - `faculty_sr_tutor` carries a `2024-25` header (`NMC- Faculty Declaration Form (2024-25)V.1.1`) and historical Form 16 wording as supplied; confirm with the institution whether to update the version header.
   - `resident_sr` checklist numbering skips items `7` and `9` (`1, 2, 3, 4, 5, 6, 8, 10, 11`) as supplied; retained pending institutional sign-off.
   - `HPR` and `ABHA` IDs are stored encrypted in `EmployeeDeclarationProfile` when authorized, and intentionally do not print on the current declaration forms.
6. **Recruitment Notifications & Retention Purge**: No external SMTP email server is configured in Phase 1; applicants receive their reference number and tracking token directly on the `/apply` acknowledgement screen. Applicant retention purge (`applicant_retention_days`) is configured in `RecruitmentSettings` and awaits institutional sign-off before enabling automated deletion.
7. **Local E2E Login Rate Limiting**: `/api/v1/auth/login/` enforces a `10/minute` DRF `ScopedRateThrottle`. Running all 9 sequential Playwright tests back-to-back performs more than 10 logins within 60 seconds; `frontend/tests/test_helpers.ts` handles throttle backoff cleanly without disabling production or local rate limiting.
8. **Local SQLite Write Concurrency**: Local development uses SQLite, which serializes concurrent writes (`PRAGMA busy_timeout`). Production PostgreSQL is required for concurrent multi-user write workloads.
9. **Local SQLite Pre-Phase 1.8.8 Recovery**: Prior to Phase 1.8.8, the local `db.sqlite3` exhibited a btrfs I/O error on one page of `core_locationmaster`; it was cleanly restored from the verified `pre_phase186_20261230_155558/db.sqlite3` backup (`PRAGMA integrity_check = ok`) before applying `core.0008`.
