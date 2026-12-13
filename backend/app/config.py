"""
Application configuration using Pydantic Settings.
Loads values from .env file with type validation.
"""
from pydantic_settings import BaseSettings
from pydantic import PositiveInt, field_validator, model_validator
from typing import Optional, Literal
from urllib.parse import urlsplit
import secrets


class Settings(BaseSettings):
    # App
    APP_NAME: str = "HerdScan"
    APP_VERSION: str = "1.0.0"
    APP_ENV: Literal["production", "prod", "development", "dev", "test", "testing", "staging"] = "development"
    APP_URL: Optional[str] = None
    DEBUG: bool = False

    # Database
    DATABASE_URL: str = "sqlite:///./livestock.db"
    DB_SSLMODE: Literal["require", "verify-ca", "verify-full"] = "require"

    SECRET_KEY: str = ""
    ALGORITHM: Literal["HS256"] = "HS256"
    JWT_ISSUER: str = "herdscan"
    JWT_AUDIENCE: str = "herdscan-api"
    ACCESS_TOKEN_EXPIRE_MINUTES: PositiveInt = 30
    REFRESH_TOKEN_EXPIRE_DAYS: PositiveInt = 7

    # Initial admin account
    DEFAULT_ADMIN_EMAIL: str = "admin@livestock.com"
    DEFAULT_ADMIN_PASSWORD: Optional[str] = None
    DEFAULT_ADMIN_NAME: str = "System Administrator"
    RESET_DEFAULT_ADMIN_PASSWORD: bool = False

    # Password recovery email
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: PositiveInt = 587
    SMTP_USERNAME: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM_EMAIL: Optional[str] = None
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False
    EMAIL_FROM: Optional[str] = None
    BREVO_API_KEY: Optional[str] = None
    RESEND_API_KEY: Optional[str] = None

    # CORS
    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: Optional[str] = None
    CORS_ORIGIN_REGEX: Optional[str] = None

    # API abuse protection
    RATE_LIMIT_ENABLED: bool = True
    GLOBAL_RATE_LIMIT_PER_MINUTE: PositiveInt = 100
    LOGIN_RATE_LIMIT_PER_MINUTE: PositiveInt = 5
    LOGIN_RATE_LIMIT_PER_HOUR: PositiveInt = 20
    AUTH_RATE_LIMIT_PER_MINUTE: PositiveInt = 10
    EXPENSIVE_RATE_LIMIT_PER_MINUTE: PositiveInt = 30
    SAME_ENDPOINT_RATE_LIMIT_PER_MINUTE: PositiveInt = 45
    MAX_REQUEST_BODY_BYTES: PositiveInt = 1_048_576
    REQUEST_TIMEOUT_SECONDS: PositiveInt = 30
    ACCOUNT_LOCKOUT_ATTEMPTS: PositiveInt = 5
    ACCOUNT_LOCKOUT_MINUTES: PositiveInt = 15

    # QR Codes
    QR_BASE_URL: Optional[str] = None
    QR_CODE_BASE_URL: Optional[str] = None

    @field_validator("DEBUG", mode="before")
    @classmethod
    def parse_debug_flag(cls, value):
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"release", "production", "prod"}:
                return False
            if normalized in {"debug", "development", "dev"}:
                return True
        return value

    @model_validator(mode="after")
    def apply_production_url_aliases(self):
        if self.APP_URL:
            self.FRONTEND_URL = self.APP_URL.rstrip("/")
        if self.QR_BASE_URL:
            self.QR_CODE_BASE_URL = f"{self.QR_BASE_URL.rstrip('/')}/trace"
        if self.production:
            if len(self.SECRET_KEY.strip().encode()) < 32 or len(set(self.SECRET_KEY)) < 12:
                raise ValueError("Provide a strong random SECRET_KEY in production")
            if self.DEBUG or self.RESET_DEFAULT_ADMIN_PASSWORD or not self.RATE_LIMIT_ENABLED:
                raise ValueError("Unsafe production configuration")
            if not self.DATABASE_URL.startswith(("postgres://", "postgresql://")):
                raise ValueError("Configure a PostgreSQL database in production")
            if self.SMTP_HOST and not (self.SMTP_USE_SSL or self.SMTP_USE_TLS):
                raise ValueError("SMTP requires TLS")
            for url in [*self.allowed_origins, self.QR_CODE_BASE_URL]:
                if url and urlsplit(url).scheme != "https":
                    raise ValueError("Configure HTTPS public URLs")
        elif len(self.SECRET_KEY.encode()) < 32:
            self.SECRET_KEY = secrets.token_urlsafe(48)
        if self.CORS_ORIGIN_REGEX:
            raise ValueError("Use exact CORS_ORIGINS")
        for origin in self.allowed_origins:
            parts = urlsplit(origin)
            if (parts.scheme not in {"https", "http"} or not parts.hostname or
                    parts.username or parts.password or parts.path or parts.query or
                    parts.fragment or "*" in origin):
                raise ValueError("Invalid trusted origin")
        return self

    @property
    def production(self) -> bool:
        return self.APP_ENV in {"production", "prod", "staging"}

    @property
    def allowed_origins(self) -> list[str]:
        origins = {self.FRONTEND_URL.rstrip("/")}
        if not self.production:
            origins.update({"http://localhost:5173", "http://127.0.0.1:5173"})
        if self.CORS_ORIGINS:
            origins.update(origin.strip().rstrip("/") for origin in self.CORS_ORIGINS.split(",") if origin.strip())
        return sorted(origins)

    class Config:
        hide_input_in_errors = True
        env_file = ".env"
        case_sensitive = True


settings = Settings()
