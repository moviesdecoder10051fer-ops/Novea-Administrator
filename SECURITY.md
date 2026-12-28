# Security Architecture & Controls

## Authentication & Session Security
- **HttpOnly Cookies**: Django `SessionAuthentication` uses `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = "Lax"`, and `SESSION_COOKIE_SECURE = True` in production HTTPS.
- **No Browser Token Storage**: Zero tokens, passwords, or session keys are stored in `localStorage` or `sessionStorage`.
- **CSRF Protection**: Enforced on all state-changing API requests (`POST`, `PUT`, `PATCH`, `DELETE`) via `CsrfViewMiddleware` and `X-CSRFToken`.
- **Brute-Force Protection**: `/api/v1/auth/login/` is throttled (`10/minute`) and locks accounts for 15 minutes after 5 consecutive failed attempts.

## Authorization (Server-Side RBAC)
- `Administrator` (`admin`): Full access to records, reports, exports, user management, settings, backups, audit logs, declarations, and HR recruitment.
- `Data Entry Operator` (`operator`): Create, edit, archive, view, report, and export records. Cannot manage users, restore backups, or permanently delete records. Sensitive declarations and HR recruitment modules are **default-deny** and require explicit per-user flags (`can_view_sensitive_declarations`, `can_admin_recruitment`, `can_screen_applications`, `can_evaluate_interviews`, `can_verify_onboarding`, `can_convert_applicants`).
- `Viewer` (`viewer`): Read-only access to permitted records, reports, and exports; denied sensitive declarations and HR recruitment.

## Sensitive Identifiers, Private Files & Public `/apply`
- **Encryption at Rest**: `AEBAS ID`, `PAN`, `Aadhaar`, `HPR ID`, `ABHA ID`, and monthly salary JSON are encrypted at rest via Fernet (`declarations/encryption.py`) and masked by default in API responses.
- **Private Storage**: Employee declaration photos (`PRIVATE_DECLARATION_ROOT`) and applicant documents (`PRIVATE_RECRUITMENT_ROOT`) are stored outside `MEDIA_ROOT` and served only through permission-checked endpoints with `Cache-Control: no-store`.
- **Public `/apply` Hardening**: Rate-limited (`20/hour`), honeypot anti-spam protected, restricted to PDF/PNG/JPEG uploads (<= 5 MB), never creates `Employee` or `User` records on submission, and uses unpredictable `tracking_token`s with 30-day expiry.

## Data & Export Security
- **SQL Injection Prevention**: All queries use Django ORM parameterized queries; `ordering` parameters are strictly allowlisted.
- **CSV Formula Injection Protection**: Cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` (`reports/exporters.py`).
- **Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy`, and `Permissions-Policy` are applied on both Django and Vercel (`frontend/vercel.json`).
- **Audit Logging**: Logins, logouts, lockouts, CRUD mutations, exports, report generation, settings updates, and backup/restore actions are recorded in `AuditLog` with sensitive fields redacted.
