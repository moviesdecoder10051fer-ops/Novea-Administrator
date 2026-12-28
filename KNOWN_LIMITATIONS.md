# Known Limitations (Phase 1)

1. **Browser Automation / Visual Screenshots**: Live Chrome DevTools rendering and screenshot capture could not be executed in this environment because Chrome remote debugging (`/home/loosifer/.config/google-chrome/DevToolsActivePort`) was not active. Frontend compilation (`next build`) and backend APIs (`pytest`) were verified.
2. **Vercel Python Hosting**: Because the Django backend uses ReportLab/OpenPyXL/local backup snapshots (`BACKUP_ROOT`) and session persistence, deploying the backend on a persistent Python PaaS (Render/Railway/Fly.io) is recommended over Vercel serverless Python functions.
3. **Institutional Templates**: Employee and PG Student forms and `DocumentTemplate` entries use provisional fields and placeholders until the institution supplies official approved forms, certificates, and mark sheet templates.
4. **Auto Trigger Module**: Intentionally disabled in Phase 1 (`module_enabled=False`, `403 Forbidden` on mutations).
5. **Large PDF Exports**: Very large PDF exports (e.g., 5,000+ rows) are synchronous and memory-bound in ReportLab; for bulk archival exports of 10,000+ rows, Excel (`.xlsx`) or CSV (`.csv`) is recommended.
