from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import User


def create_initial_admin(email: str, password: str) -> User | None:
    """Create an admin only through an explicit server-side bootstrap call."""
    normalized_email = email.strip().lower()

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == normalized_email))
        if existing is not None:
            return None

        admin = User(
            email=normalized_email,
            password_hash=hash_password(password),
            role="admin",
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)
        return admin


def create_initial_admin_from_environment() -> User | None:
    import os

    email = os.getenv("INITIAL_ADMIN_EMAIL")
    password = os.getenv("INITIAL_ADMIN_PASSWORD")
    if not email or not password:
        return None
    return create_initial_admin(email=email, password=password)
