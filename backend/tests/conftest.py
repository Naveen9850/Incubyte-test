import os
import shutil
import tempfile
import atexit
from pathlib import Path

import pytest


_test_directory = tempfile.TemporaryDirectory(prefix="event_booking_test_")
TEST_DATABASE_PATH = Path(_test_directory.name) / "event_booking.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DATABASE_PATH.as_posix()}"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-authentication"
os.environ["JWT_ALGORITHM"] = "HS256"
os.environ["JWT_ACCESS_TOKEN_EXPIRE_MINUTES"] = "30"


@pytest.fixture(autouse=True)
def isolate_database_tables():
    from sqlalchemy import delete

    from app.db.session import SessionLocal
    from app.models.booking import Booking
    from app.models.event import Event
    from app.models.user import User

    db = SessionLocal()
    try:
        db.execute(delete(Booking))
        db.execute(delete(Event))
        db.execute(delete(User))
        db.commit()
    finally:
        db.close()

    yield

    db = SessionLocal()
    try:
        db.execute(delete(Booking))
        db.execute(delete(Event))
        db.execute(delete(User))
        db.commit()
    finally:
        db.close()


@pytest.fixture(autouse=True)
def dispose_database_connections_after_test():
    yield
    try:
        from app.db.session import engine

        engine.dispose()
    except (ImportError, AttributeError):
        pass


@atexit.register
def dispose_test_database() -> None:
    try:
        from app.db.session import engine

        engine.dispose()
        _test_directory.cleanup()
    except PermissionError:
        shutil.rmtree(_test_directory.name, ignore_errors=True)
