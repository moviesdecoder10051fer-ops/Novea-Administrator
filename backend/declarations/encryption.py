import base64
import hashlib
import os
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


def _get_fernet() -> Fernet:
    raw_key = os.environ.get("DECLARATION_ENCRYPTION_KEY", "").strip()
    if raw_key:
        return Fernet(raw_key.encode("utf-8"))
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    derived = base64.urlsafe_b64encode(digest)
    return Fernet(derived)


def encrypt_value(plaintext: str | None) -> str:
    if not plaintext:
        return ""
    return _get_fernet().encrypt(str(plaintext).encode("utf-8")).decode("utf-8")


def decrypt_value(ciphertext: str | None) -> str:
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError):
        return ""


def mask_sensitive(val: str | None, keep_last: int = 4) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= keep_last:
        return "*" * len(s)
    return ("X" * (len(s) - keep_last)) + s[-keep_last:]
