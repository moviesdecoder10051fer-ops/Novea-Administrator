# Known Limitations (Phase 1)

1. **Vercel Python Hosting**: Because the Django backend uses ReportLab/OpenPyXL/local backup snapshots (`BACKUP_ROOT`) and session persistence, deploying the backend on a persistent Python PaaS (Render/Railway/Fly.io) is recommended over Vercel serverless Python functions.
2. **Institutional Assets & Templates**:
   - The VMCH emblem, CSVS IT Tech badge, and geometric campus backdrop in `frontend/public/` are clean institutional vector assets created for local/Phase 1 use until official high-resolution institutional photographs and logos are supplied.
   - Employee and PG Student forms and `DocumentTemplate` entries use provisional fields and placeholders until the institution supplies official approved forms, certificates, and mark sheet templates.
3. **Auto Trigger Module**: Intentionally disabled in Phase 1 (`module_enabled=False`, `403 Forbidden` on mutations).
4. **Large PDF Exports**: Very large PDF exports (e.g., 5,000+ rows) are synchronous and memory-bound in ReportLab; for bulk archival exports of 10,000+ rows, Excel (`.xlsx`) or CSV (`.csv`) is recommended.
