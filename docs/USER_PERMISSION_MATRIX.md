# VMCH User Permission Matrix

The Developer Console (`05. Module Permissions`, `06. Field Permissions`, `07. Report Permissions`, `08. Approval Permissions`) manages granular access across 40 system modules, 29 entity fields, 7 report modules, and 17 approval workflows.

## Resolution Precedence
1. Inactive or expired (`account_expires_at <= now`) accounts are denied all access.
2. Explicit user-level `DENY` overrides (`UserPermissionOverride`) always take precedence.
3. Explicit user-level `ALLOW` overrides apply except on security-critical modules (`developer_console`, `role_management`, `permission_management`, `restore_management`), which additionally require `can_manage_security=True`.
4. Otherwise, the assigned `SecurityRole` (`RolePermission`) determines access.
5. Results are cached for 60s and invalidated immediately on role, user, override, or scope updates.
