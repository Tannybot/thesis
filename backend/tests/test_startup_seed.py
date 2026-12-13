import asyncio
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base
from app.main import app, lifespan
from app.models import *  # noqa: F401,F403 - register all tables
from app.models.role import Role
from app.models.user import User


class StartupSeedTests(unittest.TestCase):
    def test_fresh_install_does_not_create_admin_without_unique_password(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        factory = sessionmaker(bind=engine)

        async def start_and_stop():
            async with lifespan(app):
                pass

        try:
            with patch("app.main.engine", engine), \
                 patch("app.database.SessionLocal", factory), \
                 patch.object(settings, "DEFAULT_ADMIN_EMAIL", "admin@example.com"), \
                 patch.object(settings, "DEFAULT_ADMIN_PASSWORD", None):
                asyncio.run(start_and_stop())
            with Session(engine) as db:
                self.assertEqual(db.query(User).count(), 0)
                self.assertEqual(db.query(Role).count(), 2)
        finally:
            engine.dispose()

    def test_existing_inactive_admin_is_not_reactivated(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(engine)
        factory = sessionmaker(bind=engine)
        with Session(engine) as db:
            role = Role(name="admin")
            db.add(role)
            db.flush()
            admin = User(email="admin@example.com", full_name="Admin", hashed_password="existing-hash", role_id=role.id, is_active=False)
            db.add(admin)
            db.commit()

        async def start_and_stop():
            async with lifespan(app):
                pass

        try:
            with patch("app.main.engine", engine), \
                 patch("app.database.SessionLocal", factory), \
                 patch.object(settings, "DEFAULT_ADMIN_EMAIL", "admin@example.com"), \
                 patch.object(settings, "DEFAULT_ADMIN_PASSWORD", "Unique-test-password-123"):
                asyncio.run(start_and_stop())
            with Session(engine) as db:
                admin = db.query(User).filter(User.email == "admin@example.com").one()
                self.assertFalse(admin.is_active)
                self.assertEqual(admin.hashed_password, "existing-hash")
                self.assertEqual(db.query(User).count(), 1)
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
