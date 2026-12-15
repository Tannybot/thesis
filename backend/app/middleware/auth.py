"""
Auth middleware — FastAPI dependencies for JWT validation and RBAC.
Provides get_current_user, require_admin, and require_user_or_admin.
"""
from fastapi import Request, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session, joinedload
from datetime import datetime, timezone
from app.database import get_db
from app.utils.security import decode_token, SESSION_COOKIE
from app.models.user import LoginSession, User
from app.models.animal import Animal

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def require_animal_access(db: Session, animal_id: int, current_user: User) -> Animal:
    """Return an animal only when it is visible to this user."""
    animal = db.query(Animal).filter(Animal.id == animal_id).first()
    if animal is None:
        raise HTTPException(status_code=404, detail="Animal not found")
    if current_user.role.name != "admin" and animal.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    return animal


def require_creator(creator_id: int, current_user: User) -> None:
    if current_user.role.name != "admin" and creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the creator or an administrator can change this record.")


async def get_current_user(
    token: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    request: Request = None,
) -> User:
    """Validate JWT token and return the current user."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if request is not None and not request.headers.get("authorization"):
        token = request.cookies.get(SESSION_COOKIE)
    payload = decode_token(token)
    if payload is None:
        raise credentials_exception

    raw_id = payload.get("sub")
    if raw_id is None:
        raise credentials_exception

    # Ensure user_id is an integer (JWT may serialize as int or str)
    try:
        user_id = int(raw_id)
    except (ValueError, TypeError):
        raise credentials_exception

    user = (
        db.query(User)
        .options(joinedload(User.role))
        .join(LoginSession, LoginSession.user_id == User.id)
        .filter(User.id == user_id, LoginSession.id == payload["sid"],
                LoginSession.revoked.is_(False), LoginSession.expires_at > datetime.now(timezone.utc))
        .first()
    )
    if not user or not user.is_active or not user.role or user.role.name not in {"user", "admin"}:
        raise credentials_exception
    if payload.get("token_version", 0) != (user.token_version or 0):
        raise credentials_exception

    if request is not None:
        request.state.actor_id = user.id
        request.state.session_id = payload["sid"]
    return user


async def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Ensure the current user has admin role."""
    if current_user.role.name != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user


async def require_user_or_admin(current_user: User = Depends(get_current_user)) -> User:
    """Allow both admin and regular users."""
    if current_user.role.name not in ("admin", "user"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied"
        )
    return current_user
