# VMCH Phase 1.8.6 Permission Migration

Migration `accounts/migrations/0007_securityrole_user_account_expires_at_and_more.py` and `accounts/migrations/0008_seed_security_roles_and_map_users.py` perform a zero-downtime additive upgrade:

1. Existing passwords, usernames, emails, and active statuses are preserved untouched.
2. Users with `can_manage_developer_masters=True` (e.g., `Developer`) receive `can_manage_security=True` and `security_role=developer`.
3. Other `admin` users receive `security_role=administrator` without `can_manage_security`.
4. `operator` users (e.g., `arun`) receive `security_role=data_entry_operator`.
5. `viewer` users receive `security_role=viewer`.
