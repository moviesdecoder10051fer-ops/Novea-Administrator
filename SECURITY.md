# Security Architecture & Controls

## Authentication & Session Security
- **HttpOnly Cookies**: Django `SessionAuthentication` uses `SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = "Lax"`, and `SESSION_COOKIE_SECURE = True` in production HTTPS.
- **No Browser Token Storage**: Zero tokens, passwords, or session keys are stored in `localStorage` or `sessionStorage`.
- **CSRF Protection**: Enforced on all state-changing API requests (`POST`, `PUT`, `PATCH`, `DELETE`) via `CsrfViewMiddleware` and `X-CSRFToken`.
- **Brute-Force Protection**: `/api/v1/auth/login/` is throttled (`10/minute`) and locks accounts for 15 minutes after 5 consecutive failed attempts.

## Authorization (Server-Side RBAC)
- `Administrator` (`admin`): Full access to records, reports, exports, user management, settings, backups, and audit logs.
- `Data Entry Operator` (`operator`): Create, edit, archive, view, report, and export records. Cannot manage users, restore backups, or permanently delete records.
- `Viewer` (`viewer`): Read-only access to permitted records, reports, and exports.

## Data & Export Security
- **SQL Injection Prevention**: All queries use Django ORM parameterized queries; `ordering` parameters are strictly allowlisted.
- **CSV Formula Injection Protection**: Cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` (`reports/exporters.py`).
- **Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy`, and `Permissions-Policy` are applied on both Django and Vercel (`frontend/vercel.json`).
- **Audit Logging**: Logins, logouts, lockouts, CRUD mutations, exports, report generation, settings updates, and backup/restore actions are recorded in `AuditLog` with sensitive fields redacted.
