import sqlite3
from contextlib import closing

import pytest
from sqlalchemy import create_engine

from app.core import money
from app.main import app  # Initialize the shared pytest database for the isolation fixture.


def test_fresh_database_restricts_direct_deletion_of_booked_events():
    with money.engine.connect() as db:
        references = db.exec_driver_sql("PRAGMA foreign_key_list(bookings)")
        assert any(row[2] == "events" and row[6] == "RESTRICT" for row in references)


@pytest.fixture
def legacy(tmp_path, monkeypatch):
    path = tmp_path / "legacy.db"
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    monkeypatch.setattr(money, "engine", engine)
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""
            CREATE TABLE users (id INTEGER PRIMARY KEY);
            INSERT INTO users VALUES (7);
            CREATE TABLE events (
                id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT, venue TEXT,
                category TEXT, date_time DATETIME, ticket_price INTEGER, seats_available INTEGER
            );
            INSERT INTO events VALUES
                (42,'EV','Festival','Park','concert','2030-01-01',1999,5);
            CREATE UNIQUE INDEX ix_events_code ON events(code);
            CREATE INDEX by_venue ON events(venue);
            CREATE TABLE bookings (
                id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id),
                event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
                tickets INTEGER, unit_price INTEGER, total_price FLOAT,
                booked_at DATETIME, status TEXT
            );
            INSERT INTO bookings VALUES (9,7,42,2,1999,39.98,'2026-01-01','cancelled');
            CREATE INDEX by_status ON bookings(status, event_id);
        """)
        yield db
    engine.dispose()


def test_integer_inventory_and_mixed_money_survive_repeated_migration(legacy):
    for _ in range(2):
        money.migrate_legacy_monetary_records()
        with pytest.raises(sqlite3.IntegrityError, match="ck_events_seats_non_negative"):
            legacy.execute("UPDATE events SET seats_available=-1")
        legacy.rollback()
        assert legacy.execute("SELECT id,ticket_price,seats_available FROM events").fetchall() == [(42,1999,5)]
        assert legacy.execute("SELECT * FROM bookings").fetchall() == [
            (9,7,42,2,1999,3998,'2026-01-01','cancelled')
        ]
        indexes = {row[0] for row in legacy.execute("SELECT name FROM sqlite_master WHERE type='index'")}
        assert {"by_status", "by_venue", "ix_events_code", "ix_bookings_user_id", "ix_bookings_event_id"} <= indexes
        assert legacy.execute("PRAGMA foreign_key_check").fetchall() == []
        assert {row[2] for row in legacy.execute("PRAGMA foreign_key_list(bookings)")} == {"users", "events"}
        legacy.execute("PRAGMA foreign_keys=ON")
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY"):
            legacy.execute("DELETE FROM events WHERE id=42")
        legacy.rollback()


def test_unrecognized_constraints_stop_rebuild_without_data_loss(legacy):
    legacy.executescript("""
        DROP TABLE bookings;
        CREATE TABLE bookings (
            id INTEGER PRIMARY KEY, user_id INTEGER, event_id INTEGER, tickets INTEGER,
            unit_price INTEGER, total_price INTEGER, booked_at DATETIME, status TEXT,
            UNIQUE(user_id, event_id, booked_at)
        );
        INSERT INTO bookings VALUES (9,7,42,2,1999,3998,'2026-01-01','confirmed');
    """)
    before = list(legacy.iterdump())
    with pytest.raises(ValueError, match="Manual migration"):
        money.migrate_legacy_monetary_records()
    assert list(legacy.iterdump()) == before


def test_bad_money_rolls_back_schema_and_data(legacy):
    legacy.execute("UPDATE bookings SET total_price=1.234")
    legacy.commit()
    before = list(legacy.iterdump())
    with pytest.raises(ValueError, match="decimal places"):
        money.migrate_legacy_monetary_records()
    assert list(legacy.iterdump()) == before


def test_orphaned_booking_stops_migration_without_losing_history(legacy):
    legacy.execute("UPDATE bookings SET event_id=404")
    legacy.commit()
    before = list(legacy.iterdump())
    with pytest.raises(ValueError, match="foreign key"):
        money.migrate_legacy_monetary_records()
    assert list(legacy.iterdump()) == before


def test_restore_missing_foreign_keys_after_previous_integer_conversion(legacy):
    legacy.executescript("""
        DROP TABLE bookings;
        CREATE TABLE bookings (
            id INTEGER PRIMARY KEY, user_id INTEGER, event_id INTEGER, tickets INTEGER,
            unit_price INTEGER, total_price INTEGER, booked_at DATETIME, status TEXT
        );
        INSERT INTO bookings VALUES (9,7,42,2,1999,3998,'2026-01-01','confirmed');
    """)
    money.migrate_legacy_monetary_records()
    # Read the table to refresh this connection's schema cache after external DDL.
    assert legacy.execute("SELECT total_price FROM bookings").fetchone() == (3998,)
    assert {row[2] for row in legacy.execute("PRAGMA foreign_key_list(bookings)")} == {"users", "events"}
    with pytest.raises(sqlite3.IntegrityError, match="ck_events_seats_non_negative"):
        legacy.execute("UPDATE events SET seats_available=-1")
