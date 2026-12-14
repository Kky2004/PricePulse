from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.auth_schema import UserLogin, UserSignup
from app.services.auth_service import create_access_token
from app.services.security import DUMMY_HASH, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(user: UserSignup, db: Session = Depends(get_db)):
    email = user.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        full_name=user.full_name.strip(),
        email=email,
        password_hash=hash_password(user.password),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {"message": "User registered successfully", "user_id": str(new_user.id)}


@router.post("/login")
def login(user: UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.email == user.email.lower()).first()

    # Same status, same message for "no such email" and "wrong password", so the
    # endpoint can't be used to discover which emails have accounts.
    if db_user is None:
        verify_password(user.password, DUMMY_HASH)  # keep timing similar
        valid = False
    else:
        valid = verify_password(user.password, db_user.password_hash)

    if not valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    token = create_access_token({"user_id": str(db_user.id), "email": db_user.email})
    return {
        "message": "Login successful",
        "access_token": token,
        "token_type": "bearer",
        "user_id": str(db_user.id),
        "full_name": db_user.full_name,
        "email": db_user.email,
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "user_id": str(current_user.id),
        "full_name": current_user.full_name,
        "email": current_user.email,
    }
