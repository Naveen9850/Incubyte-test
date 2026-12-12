from collections.abc import Iterator

from app.db.session import SessionLocal


def get_db() -> Iterator[object]:
    from sqlalchemy.orm import Session

    db: Session = SessionLocal()
    try:
        yield db
    finally:
        db.close()
