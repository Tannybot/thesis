"""Optional live QR smoke test. Set QR_TEST_EMAIL and QR_TEST_PASSWORD first."""
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen


BASE = os.environ.get("QR_TEST_BASE_URL", "http://localhost:8000").rstrip("/")
EMAIL = os.environ.get("QR_TEST_EMAIL")
PASSWORD = os.environ.get("QR_TEST_PASSWORD")


def call(method: str, path: str, payload: dict | None = None, token: str | None = None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode() if payload is not None else None,
        headers=headers,
        method=method,
    )
    try:
        with urlopen(request, timeout=15) as response:
            return response.status, response.headers, response.read()
    except HTTPError as error:
        return error.code, error.headers, error.read()


def main():
    if not EMAIL or not PASSWORD:
        raise SystemExit("Set QR_TEST_EMAIL and QR_TEST_PASSWORD for an account with animal access")

    status, _, body = call("POST", "/api/auth/login", {"email": EMAIL, "password": PASSWORD})
    if status != 200:
        raise SystemExit(f"Login failed with status {status}")
    token = json.loads(body)["access_token"]

    status, _, body = call("GET", "/api/animals/?per_page=5", token=token)
    if status != 200:
        raise SystemExit(f"Animal list failed with status {status}")
    animals = json.loads(body)["animals"]
    if not animals:
        raise SystemExit("No accessible animals available for QR test")
    animal_id = animals[0]["id"]

    status, headers, body = call("GET", f"/api/qr-codes/{animal_id}", token=token)
    if status != 200 or not headers.get("Content-Type", "").startswith("image/") or not body:
        raise SystemExit(f"QR image failed with status {status}")
    print(f"QR image verified for animal {animal_id}: {len(body)} bytes")

    if os.environ.get("QR_TEST_REGENERATE") == "1":
        status, _, _ = call("POST", f"/api/qr-codes/regenerate/{animal_id}", token=token)
        if status != 200:
            raise SystemExit(f"QR regeneration failed with status {status}")
        print("QR regeneration verified")

    status, _, _ = call("GET", "/api/qr-codes/99999", token=token)
    if status != 404:
        raise SystemExit(f"Missing QR should return 404, got {status}")
    print("Missing QR returns 404")


if __name__ == "__main__":
    main()
