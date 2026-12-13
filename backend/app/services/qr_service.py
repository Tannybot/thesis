"""
QR Code service — generates QR codes with embedded animal URLs.
Uses the 'qrcode' library to create PNG images.
"""
import os
import re
import tempfile
from urllib.parse import urlparse
import qrcode
from app.config import settings

# Ensure QR codes directory exists
QR_CODE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "qr_codes")
os.makedirs(QR_CODE_DIR, exist_ok=True)


def _is_local_url(url: str) -> bool:
    parsed = urlparse(url)
    hostname = parsed.hostname or ""
    return hostname in {"localhost", "127.0.0.1", "0.0.0.0"} or hostname.endswith(".local")


def get_qr_base_url() -> str:
    """Return the public trace route for the configured frontend."""
    configured = (settings.QR_CODE_BASE_URL or "").rstrip("/")
    if configured.endswith("/animals"):
        configured = f"{configured[:-len('/animals')]}/trace"

    production = settings.production
    if configured and (not production or not _is_local_url(configured)):
        return configured

    frontend = settings.FRONTEND_URL.rstrip("/")
    if frontend and (not production or not _is_local_url(frontend)):
        return f"{frontend}/trace"

    raise ValueError("A public frontend URL is required to generate QR codes")


def build_qr_data(animal_uid: str) -> str:
    """Build the deployed URL encoded inside the QR image."""
    return f"{get_qr_base_url()}/{animal_uid}"


def generate_qr_code(animal_uid: str, animal=None) -> tuple[str, str]:
    """
    Generate a QR code image for an animal.
    Returns (qr_data_url, file_path).
    """
    # Encode the frontend's public trace route.
    qr_data = build_qr_data(animal_uid)

    # Create QR code image
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=4,
    )
    qr.add_data(qr_data)
    qr.make(fit=True)

    img = qr.make_image(fill_color="#1a1a2e", back_color="white")

    filepath = get_qr_code_filepath(animal_uid)
    with tempfile.NamedTemporaryFile(dir=QR_CODE_DIR, delete=False) as tmp:
        temp_path = tmp.name
    try:
        img.save(temp_path, format="PNG")
        os.replace(temp_path, filepath)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
    return qr_data, filepath


def get_qr_code_filepath(animal_uid: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,50}", animal_uid):
        raise ValueError("Invalid QR identifier")
    return os.path.join(QR_CODE_DIR, f"qr_{animal_uid}.png")


def resolve_qr_code_path(animal_uid: str, stored_path: str | None = None) -> str | None:
    # Historical paths can refer to a different host. Only use the local QR cache.
    filepath = get_qr_code_filepath(animal_uid)
    if not os.path.islink(filepath) and os.path.isfile(filepath):
        return filepath
    return None


def get_qr_code_path(animal_uid: str) -> str | None:
    """Get the file path for an existing QR code."""
    return resolve_qr_code_path(animal_uid)
