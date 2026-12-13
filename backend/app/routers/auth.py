"""Auth router — login, register, and current user endpoints."""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.database import get_db, SessionLocal
from app.schemas.auth import LoginRequest, RegisterRequest, BrowserLogin, RefreshRequest, TokenResponse, PasswordResetRequest, PasswordResetConfirm
from app.schemas.user import UserResponse
from app.services.auth_service import register_user, authenticate_user, request_password_reset, reset_password
from app.middleware.auth import get_current_user
from app.models.user import LoginSession, User
from app.services.auth_service import RESET_REQUEST_MESSAGE, rotate_refresh_token
from app.config import settings
from app.utils.security import SESSION_COOKIE

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", status_code=201)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    register_user(db, data)
    return {"message": "If registration is available, you can now sign in."}


@router.post("/session", status_code=204)
def browser_login(data: BrowserLogin, response: Response, db: Session = Depends(get_db)):
    tokens = authenticate_user(db, data)
    response.set_cookie(
        SESSION_COOKIE, tokens.access_token, httponly=True, secure=settings.production,
        samesite="lax", path="/",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60 if data.remember else None,
    )


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db),
           current_user: User = Depends(get_current_user)):
    session = db.get(LoginSession, request.state.session_id)
    session.revoked = True
    session.refresh_hash = None
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/", secure=settings.production, httponly=True)


@router.post("/refresh", response_model=TokenResponse)
def refresh(data: RefreshRequest, db: Session = Depends(get_db)):
    return rotate_refresh_token(db, data.refresh_token)


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate and receive JWT tokens."""
    return authenticate_user(db, data)


def _deliver_reset(email: str) -> None:
    with SessionLocal() as db:
        try:
            request_password_reset(db, email)
        except HTTPException as exc:
            if exc.status_code != 503:
                raise


@router.post("/password-reset/request")
def request_reset(data: PasswordResetRequest, tasks: BackgroundTasks):
    if not ((settings.EMAIL_FROM or settings.SMTP_FROM_EMAIL or settings.SMTP_USERNAME)
            and (settings.BREVO_API_KEY or settings.RESEND_API_KEY or settings.SMTP_HOST)):
        raise HTTPException(status_code=503, detail="Password reset email is not configured.")
    tasks.add_task(_deliver_reset, data.email)
    return {"message": RESET_REQUEST_MESSAGE}


@router.post("/password-reset/confirm")
def confirm_reset(data: PasswordResetConfirm, db: Session = Depends(get_db)):
    reset_password(db, data.token, data.password)
    return {"message": "Password updated. You can now sign in."}


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Get the currently authenticated user's profile."""
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role_id=current_user.role_id,
        role_name=current_user.role.name,
        is_active=current_user.is_active,
        created_at=current_user.created_at,
        updated_at=current_user.updated_at,
    )
