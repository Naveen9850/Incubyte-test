import os
import tempfile
from pathlib import Path


_test_directory = tempfile.TemporaryDirectory(prefix="event_booking_test_")
TEST_DATABASE_PATH = Path(_test_directory.name) / "event_booking.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DATABASE_PATH.as_posix()}"
