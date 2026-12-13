"""Password migration and purpose-bound signed tokens."""
from datetime import datetime, timezone
import secrets

import bcrypt
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from app.config import settings

hasher = PasswordHasher(time_cost=3, memory_cost=32768, parallelism=1)
SESSION_COOKIE = "__Host-herdscan" if settings.production else "herdscan_session"


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        if hashed_password.startswith(("$2a$", "$2b$", "$2y$")):
            # Match the historical bcrypt input limit only for legacy records.
            return bcrypt.checkpw(plain_password.encode()[:72], hashed_password.encode())
        return hasher.verify(hashed_password, plain_password)
    except (InvalidHashError, VerificationError, ValueError):
        return False


def issue_token(data: dict, kind: str, expires: datetime) -> str:
    now = datetime.now(timezone.utc)
    claims = dict(data, exp=expires, iat=now, nbf=now, type=kind,
                  iss=settings.JWT_ISSUER, aud=settings.JWT_AUDIENCE,
                  jti=secrets.token_urlsafe(24))
    return jwt.encode(claims, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str, expected_type: str = "access") -> dict | None:
    if not token or len(token) > 4096:
        return None
    try:
        claims = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
            audience=settings.JWT_AUDIENCE, issuer=settings.JWT_ISSUER,
            options={"require": ["sub", "sid", "jti", "type", "token_version",
                                 "exp", "nbf", "iat", "aud", "iss"]},
        )
        if claims["type"] == expected_type and claims["sub"].isdigit():
            return claims
    except (jwt.InvalidTokenError, ValueError, TypeError, AttributeError):
        return None
    return None
