"""Shared FastAPI dependencies for authentication."""
import uuid
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services.auth_service import verify_token

# auto_error=False so we return our own consistent 401 instead of FastAPI's 403.
bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def _user_from_credentials(
    credentials: Optional[HTTPAuthorizationCredentials], db: Session
) -> Optional[User]:
    if credentials is None:
        return None
    payload = verify_token(credentials.credentials)
    if not payload or "user_id" not in payload:
        return None
    try:
        user_id = uuid.UUID(payload["user_id"])
    except (ValueError, TypeError):
        return None
    # Load the user from the DB so a deleted account's token stops working.
    return db.get(User, user_id)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Require a valid token. Use on every create/update/delete route."""
    user = _user_from_credentials(credentials, db)
    if user is None:
        raise _UNAUTHORIZED
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    """For public routes that behave differently when logged in (e.g. search logging)."""
    return _user_from_credentials(credentials, db)
