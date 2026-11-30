from typing import Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from google.oauth2 import id_token
from google.auth.transport import requests

from app.db.session import SessionLocal
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.config import settings
from app.auth.security import create_access_token

router = APIRouter(prefix="/auth", tags=["AUTH"])

GOOGLE_CLIENT_ID = settings.GOOGLE_CLIENT_ID


class GoogleLoginPayload(BaseModel):
    id_token_str: Optional[str] = None
    id_token: Optional[str] = None


class DevLoginPayload(BaseModel):
    email: str = "researcher@documind.local"
    name: str = "Prototype Researcher"


# Dependency to get DB session Starts the session and closes after the request
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


@router.post("/google")
def google_login(
    id_token_str: Optional[str] = Query(default=None),
    payload: Optional[GoogleLoginPayload] = Body(default=None),
    db: Session = Depends(get_db),
):
    token_str = id_token_str or (payload.id_token_str if payload else None) or (payload.id_token if payload else None)
    if not token_str:
        raise HTTPException(status_code=400, detail="Missing Google ID token")

    # try validates Google ID token and retrieves user info.
    try:
        idinfo = id_token.verify_oauth2_token(
            token_str,
            requests.Request(),
            GOOGLE_CLIENT_ID,
        )
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid Google token")

    email = idinfo["email"]
    sub = idinfo["sub"]
    name = idinfo.get("name")

    user = db.query(User).filter(User.google_sub == sub).first()

    if not user:
        user = User(email=email, google_sub=sub, name=name)
        db.add(user)
        db.commit()
        db.refresh(user)

    token = create_access_token({"sub": user.id})

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.post("/dev-login")
def dev_login(
    payload: DevLoginPayload = Body(default=DevLoginPayload()),
    db: Session = Depends(get_db),
):
    """Issue a local JWT in development mode when Google OAuth is not configured."""
    if settings.ENV != "development":
        raise HTTPException(
            status_code=403,
            detail="Development login is only available when ENV=development",
        )

    email = payload.email.strip().lower()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Provide a valid email address")

    name = (payload.name or "").strip() or "Prototype Researcher"
    user = db.query(User).filter(User.email == email).first()

    if not user:
        user = User(
            email=email,
            google_sub=f"dev:{email}",
            name=name,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif name and user.name != name:
        user.name = name
        db.commit()
        db.refresh(user)

    token = create_access_token({"sub": user.id})

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)
