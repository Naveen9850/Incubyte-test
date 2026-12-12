import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.booking import Booking
from app.models.event import Event
from app.models.user import User


client = TestClient(app)


def unique_email(prefix: str = "cancel") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register(email: str, password: str = "StrongPassword123!") -> None:
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 201


def login(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return response.json()["access_token"]


def make_admin() -> tuple[str, str, str]:
    email = unique_email("cancel-admin")
    password = "StrongPassword123!"
    register(email, password)

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    return email, password, login(email, password)


def create_event(admin_token: str, **overrides) -> dict:
    payload = {
        "code": f"CAN-{uuid.uuid4().hex[:10].upper()}",
        "name": "Cancellation Test Event",
        "venue": "Test Hall",
        "category": "concert",
        "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": 35.0,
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


def make_user_and_token(prefix: str = "member") -> tuple[str, str, str]:
    email = unique_email(prefix)
    password = "StrongPassword123!"
    register(email, password)
    return email, password, login(email, password)


def book_event(token: str, event_id: int, tickets: int = 2) -> dict:
    response = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": tickets},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201
    return response.json()


def test_my_bookings_returns_only_authenticated_users_bookings():
    admin_token = make_admin()[2]
    event = create_event(admin_token)

    email_one, _, token_one = make_user_and_token("member-one")
    email_two, _, token_two = make_user_and_token("member-two")
    first = book_event(token_one, event["id"], 2)
    book_event(token_two, event["id"], 1)

    response = client.get(
        "/api/bookings/me",
        headers={"Authorization": f"Bearer {token_one}"},
    )

    assert response.status_code == 200
    bookings = response.json()
    assert [booking["id"] for booking in bookings] == [first["id"]]

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email_one).one()
        assert all(db.get(Booking, booking["id"]).user_id == user.id for booking in bookings)

        other_user = db.query(User).filter(User.email == email_two).one()
        assert all(db.get(Booking, booking["id"]).user_id != other_user.id for booking in bookings)


def test_my_bookings_returns_empty_history():
    _, _, token = make_user_and_token("empty-history")

    response = client.get(
        "/api/bookings/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json() == []


def test_successful_cancellation_changes_status_and_restores_seats():
    admin_token = make_admin()[2]
    event = create_event(admin_token, seats_available=10)
    _, _, token = make_user_and_token("cancel-success")
    booking = book_event(token, event["id"], 3)

    response = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 10


def test_duplicate_cancellation_does_not_restore_seats_twice():
    admin_token = make_admin()[2]
    event = create_event(admin_token, seats_available=8)
    _, _, token = make_user_and_token("cancel-double")
    booking = book_event(token, event["id"], 3)

    first = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )
    second = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert first.status_code == 200
    assert second.status_code == 409

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 8


def test_user_cannot_cancel_another_users_booking():
    admin_token = make_admin()[2]
    event = create_event(admin_token)
    _, _, owner_token = make_user_and_token("booking-owner")
    _, _, other_token = make_user_and_token("other-owner")
    booking = book_event(owner_token, event["id"], 2)

    response = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {other_token}"},
    )

    assert response.status_code == 403


def test_cancellation_rejects_started_event_without_restoring_seats():
    admin_token = make_admin()[2]
    event = create_event(admin_token, seats_available=10)

    _, _, token = make_user_and_token("started-event")
    booking = book_event(token, event["id"], 2)

    with SessionLocal() as db:
        event_row = db.get(Event, event["id"])
        event_row.date_time = datetime.now(timezone.utc) - timedelta(hours=1)
        db.commit()

    response = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 409

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 8


def test_cancel_nonexistent_booking_returns_not_found():
    _, _, token = make_user_and_token("missing-cancel")

    response = client.post(
        "/api/bookings/999999/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 404


def test_cancellation_preserves_original_booking_price():
    admin_token = make_admin()[2]
    event = create_event(admin_token, ticket_price=25.0, seats_available=10)
    _, _, token = make_user_and_token("preserve-cancel-price")
    booking = book_event(token, event["id"], 2)

    updated = client.put(
        f"/api/events/{event['id']}",
        json={**event, "ticket_price": 75.0},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert updated.status_code == 200

    cancelled = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert cancelled.status_code == 200

    with SessionLocal() as db:
        stored_booking = db.get(Booking, booking["id"])
        assert stored_booking is not None
        assert stored_booking.unit_price == 25.0
        assert stored_booking.total_price == 50.0


def test_cancel_requires_authentication():
    response = client.post("/api/bookings/1/cancel")
    assert response.status_code == 401


def test_my_bookings_requires_authentication():
    response = client.get("/api/bookings/me")
    assert response.status_code == 401


def test_concurrent_cancellation_restores_seats_exactly_once():
    admin_token = make_admin()[2]
    event = create_event(admin_token, seats_available=10)
    _, _, token = make_user_and_token("cancel-concurrent")
    booking = book_event(token, event["id"], 2)

    def cancel() -> int:
        with TestClient(app) as thread_client:
            response = thread_client.post(
                f"/api/bookings/{booking['id']}/cancel",
                headers={"Authorization": f"Bearer {token}"},
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = list(pool.map(lambda _: cancel(), range(4)))

    assert statuses.count(200) == 1
    assert statuses.count(409) == 3

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 10


def test_failed_cancellation_is_atomic_and_does_not_restore_seats():
    admin_token = make_admin()[2]
    event = create_event(admin_token, seats_available=6)
    _, _, token = make_user_and_token("cancel-rollback")
    booking = book_event(token, event["id"], 2)

    with SessionLocal() as db:
        event_row = db.get(Event, event["id"])
        event_row.date_time = datetime.now(timezone.utc) - timedelta(hours=1)
        db.commit()

    failed = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert failed.status_code == 409

    with SessionLocal() as db:
        stored_booking = db.get(Booking, booking["id"])
        stored_event = db.get(Event, event["id"])
        assert stored_booking is not None
        assert stored_booking.status == "confirmed"
        assert stored_event is not None
        assert stored_event.seats_available == 6
