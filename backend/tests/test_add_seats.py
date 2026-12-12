import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.event import Event
from app.models.user import User


client = TestClient(app)


def unique_email(prefix: str = "seats") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register_user(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post("/api/auth/register", json={"email": email, "password": password})
    assert response.status_code == 201
    return password


def login(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return response.json()["access_token"]


def make_admin() -> str:
    email = unique_email("seats-admin")
    password = register_user(email)

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    return login(email, password)


def make_regular_user() -> str:
    email = unique_email("seats-user")
    password = register_user(email)
    return login(email, password)


def create_event(admin_token: str, seats_available: int = 10) -> dict:
    payload = {
        "code": f"SEATS-{uuid.uuid4().hex[:10].upper()}",
        "name": "Seat Management Event",
        "venue": "Main Arena",
        "category": "sports",
        "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": 25.0,
        "seats_available": seats_available,
    }

    response = client.post(
        "/api/events",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 201
    return response.json()


def test_admin_can_successfully_add_available_seats():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=10)

    response = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": 15},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert response.status_code == 200
    assert response.json()["seats_available"] == 25

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 25


def test_add_seats_is_admin_only():
    admin_token = make_admin()
    event = create_event(admin_token)
    regular_token = make_regular_user()

    response = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": 5},
        headers={"Authorization": f"Bearer {regular_token}"},
    )

    assert response.status_code == 403

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 10


def test_add_seats_requires_authentication():
    admin_token = make_admin()
    event = create_event(admin_token)

    response = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": 5},
    )

    assert response.status_code == 401


def test_add_seats_rejects_zero_negative_and_non_integer_quantities():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=10)

    for payload in ({"seats": 0}, {"seats": -5}, {"seats": 2.5}, {"seats": "5"}):
        response = client.post(
            f"/api/events/{event['id']}/add-seats",
            json=payload,
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert response.status_code == 422

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 10


def test_add_seats_rejects_nonexistent_event():
    admin_token = make_admin()

    response = client.post(
        "/api/events/999999/add-seats",
        json={"seats": 5},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert response.status_code == 404


def test_failed_add_seats_request_is_atomic_and_inventory_is_unchanged():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=12)

    failed = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": -1},
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert failed.status_code == 422

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 12


def test_concurrent_seat_additions_do_not_lost_update():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=10)

    def add_seats() -> int:
        with TestClient(app) as thread_client:
            response = thread_client.post(
                f"/api/events/{event['id']}/add-seats",
                json={"seats": 5},
                headers={"Authorization": f"Bearer {admin_token}"},
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = list(pool.map(lambda _: add_seats(), range(4)))

    assert statuses.count(200) == 4

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 30


def test_concurrent_seat_addition_and_booking_leave_no_lost_update():
    admin_token = make_admin()
    event = create_event(admin_token, seats_available=10)

    regular_email = unique_email("seat-booking-user")
    regular_password = register_user(regular_email)
    user_token = login(regular_email, regular_password)

    def add_seats() -> int:
        with TestClient(app) as thread_client:
            response = thread_client.post(
                f"/api/events/{event['id']}/add-seats",
                json={"seats": 5},
                headers={"Authorization": f"Bearer {admin_token}"},
            )
            return response.status_code

    def book_seats() -> int:
        with TestClient(app) as thread_client:
            response = thread_client.post(
                f"/api/events/{event['id']}/book",
                json={"tickets": 3},
                headers={"Authorization": f"Bearer {user_token}"},
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = pool.map(lambda operation: operation(), (add_seats, book_seats))
        operation_statuses = list(statuses)

    assert 200 in operation_statuses
    assert 201 in operation_statuses

    with SessionLocal() as db:
        stored_event = db.get(Event, event["id"])
        assert stored_event is not None
        assert stored_event.seats_available == 12
