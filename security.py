"""Password hashing and session token helpers (stdlib only)."""
import hashlib
import hmac
import os
import secrets

ITERATIONS = 210_000
ALGORITHM = "pbkdf2_sha256"


def hash_password(password: str, salt: str | None = None) -> str:
    """Return an encoded hash: pbkdf2_sha256$<iterations>$<salt>$<hash>."""
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), ITERATIONS)
    return f"{ALGORITHM}${ITERATIONS}${salt}${digest.hex()}"


def verify_password(password: str, encoded: str | None) -> bool:
    if not encoded:
        return False
    try:
        algorithm, iterations, salt, expected = encoded.split("$")
    except ValueError:
        return False
    if algorithm != ALGORITHM:
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iterations))
    return hmac.compare_digest(digest.hex(), expected)


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_fingerprint(token: str) -> str:
    """Store only a hash of the session token, never the token itself."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def default_password() -> str:
    """Initial/temporary password, resolved from the environment or Key Vault."""
    from apphub_utility.constants import get_secret, is_local

    value = os.getenv("schedulingdefaultpassword") if is_local else get_secret("schedulingdefaultpassword")
    return value or "Danfoss2024!"
