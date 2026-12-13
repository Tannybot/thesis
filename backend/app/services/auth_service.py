"""
Auth service — handles user registration, login, and token generation.
"""
import logging
import hashlib
import json
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from urllib.error import URLError
from urllib.request import Request, urlopen

from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.models.user import User
from app.models.role import Role
from app.schemas.auth import RegisterRequest, LoginRequest, TokenResponse
from app.utils.security import hash_password, verify_password, create_access_token, create_refresh_token
from app.config import settings

logger = logging.getLogger(__name__)

GENERIC_LOGIN_ERROR = "Invalid credentials or temporarily locked account."
RESET_REQUEST_MESSAGE = "If an account exists for that email, a password reset link has been sent."


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_aware_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _reject_login() -> None:
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=GENERIC_LOGIN_ERROR,
    )


def register_user(db: Session, data: RegisterRequest) -> User:
    """Register a new public user with the fixed user role."""
    # Check if email already exists
    existing = db.query(User).filter(User.email == data.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    role = db.query(Role).filter(Role.name == "user").first()
    if not role:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Default user role is not configured"
        )

    user = User(
        email=data.email,
        full_name=data.full_name,
        hashed_password=hash_password(data.password),
        role_id=role.id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def request_password_reset(db: Session, email: str) -> str:
    """Email a short-lived, single-use link without revealing whether an account exists."""
    sender = settings.EMAIL_FROM or settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME
    if not sender or not (settings.BREVO_API_KEY or settings.RESEND_API_KEY or settings.SMTP_HOST):
        raise HTTPException(status_code=503, detail="Password reset email is not configured.")

    user = db.query(User).filter(User.email == email).first()
    if not user or not user.is_active:
        return RESET_REQUEST_MESSAGE

    token = secrets.token_urlsafe(32)
    user.reset_token_hash = hashlib.sha256(token.encode()).hexdigest()
    user.reset_token_expires_at = _utc_now() + timedelta(minutes=30)

    reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/login?reset={token}"
    body = (
        f"Use this link to reset your HerdScan password:\n\n{reset_url}\n\n"
        "This link expires in 30 minutes and can be used once. "
        "If you did not request this, you can ignore this email."
    )

    try:
        _send_reset_email(sender, user.email, body)
    except (smtplib.SMTPException, OSError, URLError):
        db.rollback()
        logger.exception("Unable to deliver password reset email for account_id=%s", user.id)
        raise HTTPException(status_code=503, detail="Unable to send reset email. Please try again later.")

    db.commit()
    return RESET_REQUEST_MESSAGE


def _send_reset_email(sender: str, recipient: str, body: str) -> None:
    subject = "Reset your HerdScan password"
    if settings.BREVO_API_KEY:
        endpoint = "https://api.brevo.com/v3/smtp/email"
        payload = {"sender": {"email": sender}, "to": [{"email": recipient}],
                   "subject": subject, "textContent": body}
        headers = {"api-key": settings.BREVO_API_KEY, "Content-Type": "application/json"}
    elif settings.RESEND_API_KEY:
        endpoint = "https://api.resend.com/emails"
        payload = {"from": sender, "to": [recipient], "subject": subject, "text": body}
        headers = {"Authorization": f"Bearer {settings.RESEND_API_KEY}",
                   "Content-Type": "application/json"}
    else:
        message = EmailMessage()
        message["Subject"] = subject
        message["From"] = sender
        message["To"] = recipient
        message.set_content(body)
        if settings.SMTP_USE_SSL:
            smtp = smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)
        else:
            smtp = smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10)
        with smtp:
            if settings.SMTP_USE_TLS and not settings.SMTP_USE_SSL:
                smtp.starttls()
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD or "")
            smtp.send_message(message)
        return

    request = Request(endpoint, data=json.dumps(payload).encode(), headers=headers, method="POST")
    with urlopen(request, timeout=10) as response:
        if response.status not in (200, 201, 202):
            raise OSError("Email provider rejected the message")


def reset_password(db: Session, token: str, password: str) -> None:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    user = db.query(User).filter(User.reset_token_hash == token_hash).with_for_update().first()
    if not user or not user.is_active or not user.reset_token_expires_at or _as_aware_utc(user.reset_token_expires_at) <= _utc_now():
        raise HTTPException(status_code=400, detail="Reset link is invalid or has expired.")

    user.hashed_password = hash_password(password)
    user.reset_token_hash = None
    user.reset_token_expires_at = None
    user.failed_login_attempts = 0
    user.locked_until = None
    user.token_version = (user.token_version or 0) + 1
    db.commit()


def authenticate_user(db: Session, data: LoginRequest) -> TokenResponse:
    """Authenticate user and return JWT tokens."""
    user = db.query(User).filter(User.email == data.email).first()
    if not user:
        logger.warning("Login failed: account not found")
        _reject_login()

    now = _utc_now()
    locked_until = _as_aware_utc(user.locked_until)
    if locked_until and locked_until > now:
        logger.warning("Login blocked: account_id=%s locked_until=%s", user.id, locked_until.isoformat())
        _reject_login()

    if not verify_password(data.password, user.hashed_password):
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        if user.failed_login_attempts >= settings.ACCOUNT_LOCKOUT_ATTEMPTS:
            user.locked_until = now + timedelta(minutes=settings.ACCOUNT_LOCKOUT_MINUTES)
            logger.warning("Account locked after failed logins: account_id=%s", user.id)
        else:
            logger.warning("Login failed: account_id=%s attempts=%s", user.id, user.failed_login_attempts)
        db.commit()
        _reject_login()

    if not user.is_active:
        logger.warning("Login blocked: account_id=%s inactive", user.id)
        _reject_login()

    user.failed_login_attempts = 0
    user.locked_until = None
    db.commit()

    # Create tokens with user info in payload
    token_data = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role.name,
        "token_version": user.token_version or 0,
    }
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
    )
