# Project Coding & Security Rules
- Always validate inputs with DRF serializers (backend) and Zod schemas (frontend).
- Every mutation (create, update, archive/delete, export, settings, backup/restore, auth) must write an `AuditLog` entry.
- Never expose `DATABASE_URL`, `SECRET_KEY`, or raw credentials to the frontend or API responses.
- Keep components modular, typed with TypeScript strict mode, and accessible (ARIA labels, keyboard nav, focus rings).
