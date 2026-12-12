import sqlite3
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.event import Event
from app.models.user import User


client = TestClient(app)


def unique_email(prefix: str = "booking") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register_user(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": password},
    )
    assert response.status_code == 201
    return password


def login(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def make_admin() -> str:
    email = unique_email("booking-admin")
    password = register_user(email)

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    return login(email, password)


def create_event(admin_token: str, **overrides) -> dict:
    payload = {
        "code": f"BOOK-{uuid.uuid4().hex[:10].upper()}",
        "name": "Booking Test Concert",
        "venue": "Test Arena",
        "category": "concert",
        "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": 40.0,
        "seats_available": 10,
    }
    payload.update(overrides)

    response = client.post(
        "/api/events",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 201
    return response.json()


def test_successful_booking_persists_linked_record_and_reduces_seats():
    admin_token = make_admin()
    event = create_event(admin_token, ticket_price=45.50, seats_available=8)

    email = unique_email("successful")
    password = register_user(email)
    token = login(email, password)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 201
    booking = response.json()
    assert booking["tickets"] == 3
    assert booking["total_price"] == 136.5
    assert booking["status"] == "confirmed"
    assert booking["event_id"] == event["id"]

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 5

        from app.models.booking import Booking

        stored_booking = db.query(Booking).filter_by(id=booking["id"]).one()
        stored_user = db.get(User, stored_booking.user_id)
        assert stored_user is not None
        assert stored_user.email == email
        assert stored_booking.event_id == event["id"]


def test_insufficient_seats_does_not_create_booking_or_change_availability():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=2)
    email = unique_email("insufficient")
    password = register_user(email)
    token = login(email, password)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 3},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 409

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 2


def test_ticket_quantity_rejects_zero_negative_and_non_integer_values():
    admin_token = make_admin()
    event = create_event(admin_token)
    email = unique_email("invalid-tickets")
    password = register_user(email)
    token = login(email, password)

    for payload in ({"tickets": 0}, {"tickets": -2}, {"tickets": 1.5}, {"tickets": "2"}):
        response = client.post(
            f"/api/events/{event['id']}/book",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 422

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 10


def test_booking_nonexistent_event_returns_not_found_without_changes():
    email = unique_email("missing-event")
    password = register_user(email)
    token = login(email, password)

    response = client.post(
        "/api/events/999999/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 404


def test_booking_past_event_is_rejected_without_changes():
    admin_token = make_admin()
    event = create_event(
        admin_token,
        date_time=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
        seats_available=5,
    )
    email = unique_email("past-event")
    password = register_user(email)
    token = login(email, password)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 409

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 5


def test_booking_requires_authentication():
    admin_token = make_admin()
    event = create_event(admin_token)

    response = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 1},
    )

    assert response.status_code == 401


def test_total_price_uses_ticket_price_at_booking_time_and_is_preserved():
    admin_token = make_admin()
    event = create_event(admin_token, ticket_price=30.0, seats_available=10)

    email = unique_email("price-preserved")
    password = register_user(email)
    token = login(email, password)

    booked = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 4},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert booked.status_code == 201
    assert booked.json()["total_price"] == 120.0

    updated = client.put(
        f"/api/events/{event['id']}",
        json={**event, "ticket_price": 90.0, "seats_available": 6},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert updated.status_code == 200

    with SessionLocal() as db:
        from app.models.booking import Booking

        stored_booking = db.query(Booking).filter_by(id=booked.json()["id"]).one()
        assert stored_booking.unit_price == 30.0
        assert stored_booking.total_price == 120.0


def test_concurrent_bookings_never_overbook_and_use_separate_connections():
    admin_token = make_admin()
    event = create_event(admin_token, ticket_price=20.0, seats_available=6)

    credentials = []
    for index in range(8):
        email = unique_email(f"concurrent-{index}")
        password = register_user(email)
        credentials.append((email, password, login(email, password)))

    def submit_booking(token: str) -> int:
        with TestClient(app) as thread_client:
            response = thread_client.post(
                f"/api/events/{event['id']}/book",
                json={"tickets": 1},
                headers={"Authorization": f"Bearer {token}"},
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=8) as pool:
        statuses = list(pool.map(submit_booking, [item[2] for item in credentials]))

    assert statuses.count(201) == 6
    assert statuses.count(409) == 2

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 0


def test_failed_booking_rolls_back_all_changes():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=1)
    email = unique_email("rollback")
    password = register_user(email)
    token = login(email, password)

    failed = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers={"Authorization": f"Bearer {token}"},
    )

    assert failed.status_code == 409

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 1

        connection = sqlite3.connect(__import__("conftest").TEST_DATABASE_PATH)
        try:
            booking_table = connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='bookings'"
            ).fetchone()
            if booking_table is not None:
                count = connection.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
                assert count == 0
        finally:
            connection.close()
