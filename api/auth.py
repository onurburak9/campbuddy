import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
import bcrypt
from jose import jwt, JWTError
from fastapi import Response
from config.settings import Settings

logger = logging.getLogger(__name__)

ALGORITHM = "HS256"
EXPIRE_HOURS = 24
COOKIE_NAME = "campbuddy_session"


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_token(user_id: int, secret_key: str) -> str:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(hours=EXPIRE_HOURS)
    return jwt.encode(
        {"sub": str(user_id), "exp": exp, "iat": now},
        secret_key,
        algorithm=ALGORITHM,
    )


def decode_token(token: str, secret_key: str) -> Optional[int]:
    session = decode_session(token, secret_key)
    return session[0] if session else None


def decode_session(token: str, secret_key: str) -> Optional[tuple[int, int]]:
    """(user id, issued-at in epoch seconds), or None for a bad or expired token."""
    try:
        payload = jwt.decode(token, secret_key, algorithms=[ALGORITHM])
        return int(payload["sub"]), int(payload.get("iat", 0))
    except jwt.ExpiredSignatureError:
        logger.debug("Token expired")
        return None
    except JWTError as e:
        logger.warning("Invalid JWT token: %s", e)
        return None
    except (ValueError, KeyError) as e:
        logger.warning("Malformed JWT payload: %s", e)
        return None


def issued_before(issued_at: int, changed_at: Optional[datetime]) -> bool:
    """Whether a session was issued before the password changed.

    Compared in whole seconds, as the token stores them: the reset's own new
    session, issued in the same second, must keep working.
    """
    return changed_at is not None and issued_at < int(changed_at.timestamp())


def issue_session_cookie(response: Response, user_id: int, settings: Settings) -> None:
    token = create_token(user_id, settings.api_secret_key)
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=86400,
    )
