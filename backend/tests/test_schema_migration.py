import unittest
from unittest.mock import patch

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.pool import StaticPool

from app.main import ensure_security_columns


class SchemaMigrationTests(unittest.TestCase):
    def test_additive_user_columns_preserve_existing_rows(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        try:
            with engine.begin() as connection:
                connection.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL)"))
                connection.execute(text("INSERT INTO users (id, email) VALUES (1, 'farmer@example.com')"))
            with patch("app.main.engine", engine):
                ensure_security_columns()
                ensure_security_columns()  # safe to run again at the next startup
            columns = {column["name"] for column in inspect(engine).get_columns("users")}
            self.assertTrue({"failed_login_attempts", "locked_until", "reset_token_hash", "reset_token_expires_at", "token_version"} <= columns)
            with engine.connect() as connection:
                row = connection.execute(text("SELECT email, token_version FROM users WHERE id = 1")).one()
            self.assertEqual(row, ("farmer@example.com", 0))
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
