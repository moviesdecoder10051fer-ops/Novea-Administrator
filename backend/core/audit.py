from typing import Any
from .models import AuditLog

SENSITIVE_KEYS = {"password", "new_password", "old_password", "token", "secret", "sessionid", "csrftoken"}


def _sanitize_details(details: dict[str, Any] | None) -> dict[str, Any]:
    if not details:
        return {}
    clean = {}
    for k, v in details.items():
        if str(k).lower() in SENSITIVE_KEYS:
            clean[k] = "[REDACTED]"
        else:
            clean[k] = v
    return clean


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    x_forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded:
        return x_forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def log_audit(
    request,
    action: str,
    resource_type: str,
    resource_id: str = "",
    outcome: str = AuditLog.Outcome.SUCCESS,
    details: dict[str, Any] | None = None,
    actor=None,
) -> AuditLog:
    user = actor
    if user is None and request is not None and getattr(request, "user", None) and request.user.is_authenticated:
        user = request.user

    actor_username = getattr(user, "username", "anonymous") if user else "anonymous"
    return AuditLog.objects.create(
        actor=user if getattr(user, "is_authenticated", False) else None,
        actor_username=actor_username,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id or ""),
        outcome=outcome,
        details=_sanitize_details(details),
        ip_address=get_client_ip(request),
    )
