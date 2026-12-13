import sqlite3
import uuid
import pytest
from contextlib import closing
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.event import Event
from app.models.user import User
from conftest import TEST_DATABASE_PATH


client = TestClient(app)


def unique_email(prefix: str = "money") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def make_admin_and_event(ticket_price: float = 19.99, seats: int = 20):
    email = unique_email("money-admin")
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 201

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    token = login.json()["access_token"]

    event = client.post(
        "/api/events",
        json={
            "code": f"MONEY-{uuid.uuid4().hex[:10].upper()}",
            "name": "Monetary Precision Event",
            "venue": "Precision Hall",
            "category": "conference",
            "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
            "ticket_price": ticket_price,
            "seats_available": seats,
        },
        headers={"Authorization": f"Bearer {token}"},
    )
    assert event.status_code == 201
    return token, event.json()


def make_user_token(prefix: str = "money-user"):
    email = unique_email(prefix)
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 201
    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    return login.json()["access_token"]


def test_decimal_ticket_price_is_stored_as_integer_paise_and_api_contract_is_decimal():
    _, event = make_admin_and_event(ticket_price=19.99)

    assert event["ticket_price"] == 19.99

    connection = sqlite3.connect(TEST_DATABASE_PATH)
    try:
        column = connection.execute("PRAGMA table_info(events)").fetchall()
        ticket_column = next(row for row in column if row[1] == "ticket_price")
        stored_paise = connection.execute(
            "SELECT ticket_price FROM events WHERE id = ?",
            (event["id"],),
        ).fetchone()[0]
    finally:
        connection.close()

    assert ticket_column[2].upper() == "INTEGER"
    assert stored_paise == 1999


def test_booking_total_is_calculated_exactly_for_decimal_prices():
    _, event = make_admin_and_event(ticket_price=19.99, seats=20)
    token = make_user_token()

    booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert booking.status_code == 201
    assert booking.json()["unit_price"] == 19.99
    assert booking.json()["total_price"] == 59.97


def test_rounding_to_paise_is_exact_for_fractional_multiplication():
    _, event = make_admin_and_event(ticket_price=0.29, seats=20)
    token = make_user_token()

    booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert booking.status_code == 201
    assert booking.json()["total_price"] == 0.87


def test_booking_preserves_decimal_price_snapshot_in_paise():
    admin_token, event = make_admin_and_event(ticket_price=19.99, seats=20)
    token = make_user_token()

    booking = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert booking.status_code == 201

    updated = client.put(
        f"/api/events/{event['id']}",
        json={**event, "ticket_price": 25.50},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert updated.status_code == 200

    connection = sqlite3.connect(TEST_DATABASE_PATH)
    try:
        unit_paise, total_paise = connection.execute(
            "SELECT unit_price, total_price FROM bookings WHERE id = ?",
            (booking.json()["id"],),
        ).fetchone()
        updated_paise = connection.execute(
            "SELECT ticket_price FROM events WHERE id = ?",
            (event["id"],),
        ).fetchone()[0]
    finally:
        connection.close()

    assert unit_paise == 1999
    assert total_paise == 5997
    assert updated_paise == 2550


def test_event_rejects_prices_with_more_than_two_decimal_places():
    admin_token, _ = make_admin_and_event(ticket_price=19.99)

    response = client.post(
        "/api/events",
        json={
            "code": f"MONEY-BAD-{uuid.uuid4().hex[:8].upper()}",
            "name": "Invalid Precision Event",
            "venue": "Precision Hall",
            "category": "conference",
            "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
            "ticket_price": 19.999,
            "seats_available": 10,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert response.status_code == 422


def test_existing_real_database_records_are_migrated_to_paise():
    connection = sqlite3.connect(TEST_DATABASE_PATH)
    try:
        connection.execute("PRAGMA foreign_keys=OFF")
        connection.execute("DROP INDEX IF EXISTS ix_events_code")
        connection.execute("ALTER TABLE events RENAME TO events_float_legacy")
        connection.execute("""
            CREATE TABLE events (
                id INTEGER NOT NULL PRIMARY KEY,
                code VARCHAR(50) NOT NULL,
                name VARCHAR(200) NOT NULL,
                venue VARCHAR(200) NOT NULL,
                category VARCHAR(50) NOT NULL,
                date_time DATETIME NOT NULL,
                ticket_price FLOAT NOT NULL,
                seats_available INTEGER NOT NULL
            )
        """)
        connection.execute(
            "INSERT INTO users (id, email, password_hash, role) VALUES (?, ?, ?, ?) ",
            (900001, "legacy-money@example.com", "$2b$12$legacy", "user"),
        )
        connection.execute(
            "INSERT INTO events "
            "(id, code, name, venue, category, date_time, ticket_price, seats_available) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ",
            (
                900001,
                "LEGACY-MONEY",
                "Legacy Event",
                "Legacy Hall",
                "conference",
                (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
                19.99,
                10,
            ),
        )
        connection.execute("DROP TABLE events_float_legacy")
        connection.commit()
    finally:
        connection.close()

    from app.core.money import migrate_legacy_monetary_records

    migrate_legacy_monetary_records()

    connection = sqlite3.connect(TEST_DATABASE_PATH)
    try:
        event_ticket_price = connection.execute(
            "SELECT ticket_price FROM events WHERE id = 900001",
        ).fetchone()[0]
    finally:
        connection.close()

    assert isinstance(event_ticket_price, int)
    assert event_ticket_price == 1999
    with closing(sqlite3.connect(TEST_DATABASE_PATH)) as connection:
        with pytest.raises(
            sqlite3.IntegrityError,
            match="ck_events_seats_non_negative",
        ):
            connection.execute(
                "UPDATE events SET seats_available = -1 WHERE id = 900001"
            )
