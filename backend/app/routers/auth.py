from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_token, get_current_user, hash_password, user_to_response, verify_password
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import AuthResponse, LoginRequest, RegisterRequest, UserResponse, WsTokenResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")
    user = User(
        email=payload.email.lower(),
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        credits=0,
        free_tests_limit=settings.FREE_TESTS_LIMIT,
        free_tests_used=0,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_token(user.id, token_type="access")
    return {"access_token": token, "token_type": "bearer", "user": user_to_response(user)}


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    token = create_token(user.id, token_type="access")
    return {"access_token": token, "token_type": "bearer", "user": user_to_response(user)}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return user_to_response(current_user)


@router.post("/ws-token", response_model=WsTokenResponse)
def ws_token(current_user: User = Depends(get_current_user)):
    token = create_token(
        current_user.id,
        token_type="ws",
        expires_minutes=settings.WS_TOKEN_EXPIRE_MINUTES,
    )
    return {"token": token, "expires_in": settings.WS_TOKEN_EXPIRE_MINUTES * 60}


@router.post("/download-token", response_model=WsTokenResponse)
def download_token(current_user: User = Depends(get_current_user)):
    token = create_token(
        current_user.id,
        token_type="download",
        expires_minutes=15,
    )
    return {"token": token, "expires_in": 15 * 60}
