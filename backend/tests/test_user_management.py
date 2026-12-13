import unittest

from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import *  # noqa: F401,F403 - register model relationships
from app.models.role import Role
from app.models.user import User
from app.routers.users import update_user
from app.schemas.user import UserUpdate


class UserManagementTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        admin_role = Role(name="admin")
        user_role = Role(name="user")
        self.db.add_all([admin_role, user_role])
        self.db.flush()
        self.admin = User(email="admin@example.com", full_name="Admin", hashed_password="unused", role_id=admin_role.id)
        self.user = User(email="user@example.com", full_name="User Name", hashed_password="unused", role_id=user_role.id)
        self.db.add_all([self.admin, self.user])
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_cannot_remove_own_admin_access(self):
        for data in (UserUpdate(is_active=False), UserUpdate(role="user")):
            with self.assertRaises(HTTPException) as error:
                update_user(self.admin.id, data, self.db, self.admin)
            self.assertEqual(error.exception.status_code, 400)
        self.db.refresh(self.admin)
        self.assertTrue(self.admin.is_active)
        self.assertEqual(self.admin.role.name, "admin")

    def test_duplicate_email_returns_conflict(self):
        with self.assertRaises(HTTPException) as error:
            update_user(self.user.id, UserUpdate(email=self.admin.email), self.db, self.admin)
        self.assertEqual(error.exception.status_code, 409)

    def test_invalid_and_null_values_are_rejected(self):
        with self.assertRaises(ValidationError):
            UserUpdate(role="unknown")
        with self.assertRaises(HTTPException) as error:
            update_user(self.user.id, UserUpdate(full_name=None), self.db, self.admin)
        self.assertEqual(error.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
