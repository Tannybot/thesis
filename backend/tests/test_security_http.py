"""Contract checks against a disposable in-memory application database."""
import secrets
from io import BytesIO
import unittest
from unittest.mock import patch

import bcrypt
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings, settings
from app.database import Base, get_db
from app.main import app
from app.models.animal import Animal, AnimalPhoto
from app.middleware.security import InMemoryRateLimiter
from app.models.role import Role
from app.models.user import User
from app.utils.security import SESSION_COOKIE


class SecurityHTTPTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.sessions = sessionmaker(bind=engine)

        def database():
            with self.sessions() as db:
                yield db

        self.enterContext(patch.dict(app.dependency_overrides, {get_db: database}))
        self.enterContext(patch.object(settings, "RATE_LIMIT_ENABLED", False))
        self.client = TestClient(app, base_url="https://testserver")
        self.addCleanup(self.client.close)
        self.browser = {"Origin": settings.allowed_origins[0], "X-HerdScan-Request": "1"}
        self.credentials = {"email": "person@example.org", "password": secrets.token_urlsafe(20)}
        with self.sessions() as db:
            db.add_all([Role(name="user"), Role(name="admin")])
            db.commit()

    def register(self):
        body = dict(self.credentials, full_name="Test Owner", confirm_password=self.credentials["password"])
        return self.client.post("/api/auth/register", json=body)

    def login(self):
        response = self.client.post("/api/auth/login", json=self.credentials)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_registration_is_neutral_and_assigns_user_role(self):
        first = self.register()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json(), self.register().json())
        with self.sessions() as db:
            account = db.query(User).one()
            self.assertEqual(account.role.name, "user")
            self.assertTrue(account.hashed_password.startswith("$argon2id$"))

    def test_private_photo_lifecycle_and_animal_deletion(self):
        self.register()
        with self.sessions() as db:
            owner = db.query(User).one()
            for uid in ("LV-GOAT-2026-ABC123", "LV-GOAT-2026-ABC124"):
                db.add(Animal(animal_uid=uid, species="goat", gender="female",
                              owner_id=owner.id, registered_by=owner.id))
            db.commit()
        path = "/api/animals/1/photos"
        self.assertEqual(self.client.get(path).status_code, 401)
        headers = {"Authorization": "Bearer " + self.login()["access_token"]}
        upload = {**headers, "Content-Type": "image/jpeg"}
        invalid = self.client.post(path, headers=upload, content=b"invalid image")
        self.assertEqual(invalid.status_code, 422)
        buffer = BytesIO()
        exif = Image.Exif()
        exif[270] = "Private metadata"
        Image.new("RGB", (600, 400), "blue").save(buffer, "JPEG", exif=exif)
        content = buffer.getvalue()
        result = self.client.post(path, headers=upload, content=content)
        self.assertEqual(result.status_code, 201)
        info = result.json()
        self.assertTrue(info["thumbnail"])
        self.assertNotIn("image", info)
        photo = f"{path}/{info['id']}"
        with patch("app.routers.animal_photos.PHOTO_LIMIT", 1):
            self.assertEqual(self.client.post(path, headers=upload, content=content).status_code, 409)
        response = self.client.get(photo, headers=headers)
        self.assertEqual(response.headers["content-type"], "image/jpeg")
        with Image.open(BytesIO(response.content)) as image:
            self.assertEqual(image.size, (600, 400))
            self.assertFalse(image.getexif())
        self.assertEqual(self.client.get(photo.replace("/1/photos", "/2/photos"), headers=headers).status_code, 404)
        caption = {"caption": "  Week two  "}
        self.assertEqual(self.client.put(photo, headers=headers, json=caption).status_code, 200)
        gallery = self.client.get(path, headers=headers).json()
        self.assertEqual(gallery["photos"][0]["caption"], "Week two")
        self.assertNotIn("photos", self.client.get("/api/trace/LV-GOAT-2026-ABC123").json()["animal"])

        self.credentials["email"] = "other@example.org"
        self.register()
        other = {"Authorization": "Bearer " + self.login()["access_token"]}
        self.assertEqual(self.client.get(path, headers=other).status_code, 403)
        self.assertEqual(self.client.get(photo, headers=other).status_code, 403)
        self.assertEqual(self.client.post(path, headers={**upload, **other}, content=content).status_code, 403)
        self.assertEqual(self.client.put(photo, headers=other, json=caption).status_code, 403)
        self.assertEqual(self.client.delete(photo, headers=other).status_code, 403)
        with self.sessions() as db:
            db.query(User).filter_by(email=self.credentials["email"]).one().role = db.query(Role).filter_by(name="admin").one()
            db.commit()
        self.assertEqual(self.client.get(photo, headers=other).status_code, 200)
        self.assertEqual(self.client.delete(photo, headers=headers).status_code, 204)
        self.assertEqual(self.client.get(photo, headers=headers).status_code, 404)
        self.assertEqual(self.client.post(path, headers=upload, content=content).status_code, 201)
        self.assertEqual(self.client.delete("/api/animals/1", headers=headers).status_code, 200)
        with self.sessions() as db:
            self.assertEqual(db.query(AnimalPhoto).count(), 0)

    def test_cookie_session_requires_browser_headers_and_revokes_on_logout(self):
        self.register()
        path = "/api/auth/session"
        self.assertEqual(self.client.post(path, json=self.credentials).status_code, 403)
        response = self.client.post(path, json=dict(self.credentials, remember=True), headers=self.browser)
        self.assertEqual(response.status_code, 204)
        self.assertFalse(response.content)
        for attr in ["httponly", "samesite=lax", "max-age="]:
            self.assertIn(attr, response.headers["set-cookie"].lower())
        previous = self.client.cookies.get(SESSION_COOKIE)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.assertEqual(self.client.get("/api/animals/").status_code, 200)
        for headers in [{"Origin": self.browser["Origin"]}, {**self.browser, "Origin": "https://untrusted.invalid"}]:
            self.assertEqual(self.client.post("/api/auth/logout", headers=headers).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/logout", headers=self.browser).status_code, 204)
        self.assertNotIn(SESSION_COOKIE, self.client.cookies)
        self.client.cookies.set(SESSION_COOKIE, previous)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

    def test_native_refresh_rotates_and_logout_invalidates_both_tokens(self):
        self.register()
        original = self.login()
        refresh = {"refresh_token": original["refresh_token"]}
        self.assertEqual(self.client.get("/api/auth/me", headers={
            "Authorization": "Bearer " + refresh["refresh_token"]}).status_code, 401)
        rotated = self.client.post("/api/auth/refresh", json=refresh)
        self.assertEqual(rotated.status_code, 200)
        self.assertEqual(self.client.post("/api/auth/refresh", json=refresh).status_code, 401)
        headers = {"Authorization": "Bearer " + rotated.json()["access_token"]}
        self.assertEqual(self.client.post("/api/auth/logout", headers=headers).status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me", headers=headers).status_code, 401)
        self.assertEqual(self.client.post("/api/auth/refresh", json={
            "refresh_token": rotated.json()["refresh_token"]}).status_code, 401)

    def test_legacy_login_upgrades_and_account_change_invalidates_session(self):
        self.register()
        with self.sessions() as db:
            account = db.query(User).one()
            account.hashed_password = bcrypt.hashpw(
                self.credentials["password"].encode(), bcrypt.gensalt()).decode()
            db.commit()
        tokens = self.login()
        with self.sessions() as db:
            account = db.query(User).one()
            self.assertTrue(account.hashed_password.startswith("$argon2id$"))
            account.token_version += 1
            db.commit()
        self.assertEqual(self.client.get("/api/auth/me", headers={
            "Authorization": "Bearer " + tokens["access_token"]}).status_code, 401)

    def test_private_routes_require_authentication(self):
        for route in ["animals/", "users/", "dashboard/stats", "qr-codes/1",
                      "vaccinations/", "health-records/", "treatments/", "movements/"]:
            with self.subTest(route=route):
                result = self.client.get("/api/" + route)
                self.assertEqual(result.status_code, 401)
                self.assertEqual(result.headers["cache-control"], "no-store")
                self.assertIn("frame-ancestors 'none'", result.headers["content-security-policy"])
                self.assertEqual(result.headers["x-content-type-options"], "nosniff")

    def test_input_redaction_and_bounded_payload(self):
        response = self.client.post("/api/auth/login", json={**self.credentials, "role_id": 2})
        self.assertEqual(response.status_code, 422)
        self.assertNotIn(self.credentials["password"], response.text)
        with patch.object(settings, "MAX_REQUEST_BODY_BYTES", 8):
            for body in [b"123456789", iter([b"12345", b"6789"])]:
                self.assertEqual(self.client.post("/api/auth/login", content=body).status_code, 413)

    def test_request_quota_has_retry_metadata(self):
        with patch("app.middleware.security.limiter", InMemoryRateLimiter()), patch.multiple(
                settings, RATE_LIMIT_ENABLED=True, GLOBAL_RATE_LIMIT_PER_MINUTE=1):
            self.assertEqual(self.client.get("/api/health").status_code, 200)
            limited = self.client.get("/api/health")
            self.assertEqual(limited.status_code, 429)
            self.assertGreater(int(limited.headers["retry-after"]), 0)

    def test_production_requires_secure_configuration(self):
        options = dict(APP_ENV="production", SECRET_KEY=secrets.token_urlsafe(48),
                       FRONTEND_URL="https://app.example.org", DATABASE_URL="postgresql://db/app",
                       DEBUG=False, _env_file=None)
        self.assertTrue(Settings(**options).production)
        for invalid in [dict(DEBUG=True), dict(SECRET_KEY=""), dict(RATE_LIMIT_ENABLED=False),
                        dict(FRONTEND_URL="http://app.example.org"), dict(CORS_ORIGINS="*"),
                        dict(DATABASE_URL="sqlite://"), dict(RESET_DEFAULT_ADMIN_PASSWORD=True)]:
            with self.assertRaises(ValidationError):
                Settings(**{**options, **invalid})
