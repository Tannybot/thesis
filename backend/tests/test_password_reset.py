import re
import smtplib
import json
import asyncio
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base
from app.models import *  # noqa: F401,F403 - register all tables and relationships
from app.models.role import Role
from app.models.user import User
from app.services.auth_service import request_password_reset, reset_password, authenticate_user
from app.middleware.auth import get_current_user
from app.schemas.auth import LoginRequest
from app.utils.security import hash_password, verify_password


class PasswordResetTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        role = Role(name="user", description="Test user")
        self.db.add(role)
        self.db.flush()
        self.user = User(
            email="farmer@example.com",
            full_name="Test Farmer",
            hashed_password=hash_password("old-password"),
            role_id=role.id,
            is_active=True,
        )
        self.db.add(self.user)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_reset_link_is_single_use_and_unknown_email_is_private(self):
        with patch.object(settings, "SMTP_HOST", "mail.example.com"), \
             patch.object(settings, "SMTP_FROM_EMAIL", "support@example.com"), \
             patch("app.services.auth_service.smtplib.SMTP") as smtp:
            unknown = request_password_reset(self.db, "missing@example.com")
            known = request_password_reset(self.db, self.user.email)
            self.assertEqual(unknown, known)
            self.assertEqual(smtp.call_count, 1)
            message = smtp.return_value.send_message.call_args.args[0]
            token = re.search(r"reset=([A-Za-z0-9_-]+)", message.get_content()).group(1)

        self.assertNotEqual(self.user.reset_token_hash, token)
        old_session = authenticate_user(self.db, LoginRequest(email=self.user.email, password="old-password"))
        self.assertEqual(asyncio.run(get_current_user(old_session.access_token, self.db)).id, self.user.id)
        reset_password(self.db, token, "new-password")
        self.assertTrue(verify_password("new-password", self.user.hashed_password))
        self.assertIsNone(self.user.reset_token_hash)
        with self.assertRaises(HTTPException) as revoked:
            asyncio.run(get_current_user(old_session.access_token, self.db))
        self.assertEqual(revoked.exception.status_code, 401)
        new_session = authenticate_user(self.db, LoginRequest(email=self.user.email, password="new-password"))
        self.assertEqual(asyncio.run(get_current_user(new_session.access_token, self.db)).id, self.user.id)
        with self.assertRaises(HTTPException) as error:
            reset_password(self.db, token, "another-password")
        self.assertEqual(error.exception.status_code, 400)

    def test_expired_link_is_rejected(self):
        with patch.object(settings, "SMTP_HOST", "mail.example.com"), \
             patch.object(settings, "SMTP_FROM_EMAIL", "support@example.com"), \
             patch("app.services.auth_service.smtplib.SMTP") as smtp:
            request_password_reset(self.db, self.user.email)
            message = smtp.return_value.send_message.call_args.args[0]
            token = re.search(r"reset=([A-Za-z0-9_-]+)", message.get_content()).group(1)

        self.user.reset_token_expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            reset_password(self.db, token, "new-password")
        self.assertEqual(error.exception.status_code, 400)
        self.assertTrue(verify_password("old-password", self.user.hashed_password))

    def test_email_failure_does_not_save_reset_token(self):
        with patch.object(settings, "SMTP_HOST", "mail.example.com"), \
             patch.object(settings, "SMTP_FROM_EMAIL", "support@example.com"), \
             patch("app.services.auth_service.smtplib.SMTP") as smtp:
            smtp.return_value.send_message.side_effect = smtplib.SMTPException("unavailable")
            with self.assertRaises(HTTPException) as error:
                request_password_reset(self.db, self.user.email)
        self.assertEqual(error.exception.status_code, 503)
        self.db.refresh(self.user)
        self.assertIsNone(self.user.reset_token_hash)

    def test_brevo_https_delivery(self):
        with patch.object(settings, "BREVO_API_KEY", "test-key"), \
             patch.object(settings, "EMAIL_FROM", "support@example.com"), \
             patch("app.services.auth_service.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.status = 201
            request_password_reset(self.db, self.user.email)
            request = urlopen.call_args.args[0]
            payload = json.loads(request.data)
            self.assertEqual(request.full_url, "https://api.brevo.com/v3/smtp/email")
            self.assertEqual(payload["to"][0]["email"], self.user.email)
            self.assertIn("reset=", payload["textContent"])

    def test_resend_https_delivery(self):
        with patch.object(settings, "RESEND_API_KEY", "test-key"), \
             patch.object(settings, "EMAIL_FROM", "support@example.com"), \
             patch("app.services.auth_service.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.status = 200
            request_password_reset(self.db, self.user.email)
            request = urlopen.call_args.args[0]
            payload = json.loads(request.data)
            self.assertEqual(request.full_url, "https://api.resend.com/emails")
            self.assertEqual(payload["to"], [self.user.email])
            self.assertIn("reset=", payload["text"])


if __name__ == "__main__":
    unittest.main()
