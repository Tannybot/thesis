"""Request security middleware for rate limits, body limits, and timeouts."""
from __future__ import annotations

import asyncio
import logging
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Callable

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.utils.security import SESSION_COOKIE

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class RateLimitRule:
    name: str
    limit: int
    window_seconds: int
    key: Callable[[Request, str], str]


class InMemoryRateLimiter:
    """Small in-process limiter. Use Redis/platform protection for multi-instance production."""

    def __init__(self) -> None:
        self._next_cleanup = 0.0
        self._events: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        if now >= self._next_cleanup:
            self._events = defaultdict(deque, {
                k: v for k, v in self._events.items()
                if v and v[-1] > now - (3600 if k.startswith("login:h:") else 60)
            })
            self._next_cleanup = now + 60
        bucket = self._events[key]
        cutoff = now - window_seconds
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= limit:
            retry_after = max(1, int(window_seconds - (now - bucket[0])))
            return False, retry_after

        bucket.append(now)
        return True, 0


limiter = InMemoryRateLimiter()


class RequestBodyTooLarge(Exception):
    pass


def get_client_ip(request: Request) -> str:
    # Only the server's trusted proxy configuration may interpret forwarding headers.
    return request.client.host if request.client else "unknown"


def _path_group(path: str) -> str:
    if path.startswith(("/api/auth/login", "/api/auth/session")):
        return "auth-login"
    if path.startswith("/api/auth/register"):
        return "auth-register"
    if path.startswith("/api/auth/password-reset"):
        return "auth-password-reset"
    if path.startswith("/api/qr-codes") or path.startswith("/api/trace"):
        return "qr"
    if path.startswith("/api/dashboard"):
        return "dashboard"
    return "api"


def _rules_for_request(request: Request, ip: str) -> list[RateLimitRule]:
    path = request.url.path
    method = request.method.upper()
    group = _path_group(path)
    rules = [
        RateLimitRule(
            name="global",
            limit=settings.GLOBAL_RATE_LIMIT_PER_MINUTE,
            window_seconds=60,
            key=lambda _request, client_ip: f"global:{client_ip}",
        ),
        RateLimitRule(
            name="same-endpoint",
            limit=settings.SAME_ENDPOINT_RATE_LIMIT_PER_MINUTE,
            window_seconds=60,
            key=lambda _request, client_ip: f"same:{client_ip}:{method}:{path.split('/')[2] if path.startswith('/api/') else group}",
        ),
    ]

    if group == "auth-login":
        rules.extend([
            RateLimitRule(
                name="login-minute",
                limit=settings.LOGIN_RATE_LIMIT_PER_MINUTE,
                window_seconds=60,
                key=lambda _request, client_ip: f"login:m:{client_ip}",
            ),
            RateLimitRule(
                name="login-hour",
                limit=settings.LOGIN_RATE_LIMIT_PER_HOUR,
                window_seconds=3600,
                key=lambda _request, client_ip: f"login:h:{client_ip}",
            ),
        ])
    elif group in {"auth-register", "auth-password-reset"}:
        rules.append(RateLimitRule(
            name=group,
            limit=settings.AUTH_RATE_LIMIT_PER_MINUTE,
            window_seconds=60,
            key=lambda _request, client_ip: f"{group}:{client_ip}",
        ))
    elif group in {"qr", "dashboard"}:
        rules.append(RateLimitRule(
            name=f"{group}-expensive",
            limit=settings.EXPENSIVE_RATE_LIMIT_PER_MINUTE,
            window_seconds=60,
            key=lambda _request, client_ip: f"expensive:{group}:{client_ip}",
        ))

    return rules


class SecurityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        started = time.monotonic()
        try:
            response = await asyncio.wait_for(self.process(request, call_next),
                                              timeout=settings.REQUEST_TIMEOUT_SECONDS)
        except RequestBodyTooLarge:
            response = JSONResponse({"detail": "Request body too large"}, 413)
        except asyncio.TimeoutError:
            response = JSONResponse({"detail": "Request timed out"}, 504)
        except Exception as exc:
            logger.error("request.error class=%s", type(exc).__name__)
            response = JSONResponse({"detail": "Internal server error"}, 500)

        response.headers.update({
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cross-Origin-Opener-Policy": "same-origin",
            "Cross-Origin-Resource-Policy": "same-origin",
        })
        if settings.production:
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if settings.production or request.url.path.startswith("/api/"):
            response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"

        if request.method != "GET" or response.status_code >= 400:
            logger.info("request method=%s route=%s actor=%s status=%s ms=%d",
                        request.method, getattr(request.scope.get("route"), "path", "unmatched"),
                        getattr(request.state, "actor_id", "-"), response.status_code,
                        (time.monotonic() - started) * 1000)
        return response

    async def process(self, request: Request, call_next):
        path = request.url.path
        ip = get_client_ip(request)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            cookie_request = SESSION_COOKIE in request.cookies or path.rstrip("/") == "/api/auth/session"
            if ((origin and origin not in settings.allowed_origins) or
                    (cookie_request and (origin not in settings.allowed_origins or
                     request.headers.get("x-herdscan-request") != "1"))):
                return JSONResponse({"detail": "Untrusted request"}, 403)

        if settings.RATE_LIMIT_ENABLED and path.startswith("/api/"):
            for rule in _rules_for_request(request, ip):
                allowed, retry_after = limiter.check(rule.key(request, ip), rule.limit, rule.window_seconds)
                if not allowed:
                    logger.warning("rate_limit rule=%s", rule.name)
                    return JSONResponse({"detail": "Too many requests. Please try again later."},
                                        429, headers={"Retry-After": str(retry_after)})

        length = request.headers.get("content-length", "0")
        if not length.isascii() or not length.isdigit() or len(length) > 18:
            return JSONResponse({"detail": "Invalid request"}, 400)
        if int(length) > settings.MAX_REQUEST_BODY_BYTES:
            raise RequestBodyTooLarge()
        if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            # Bound chunked bodies before parsing. BaseHTTPMiddleware replays the cached bytes.
            body = bytearray()
            async for chunk in request.stream():
                if len(body) + len(chunk) > settings.MAX_REQUEST_BODY_BYTES:
                    raise RequestBodyTooLarge()
                body.extend(chunk)
            request._body = bytes(body)
        return await call_next(request)
