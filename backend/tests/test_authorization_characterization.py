import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from jose import jwt

from app.db.session import SessionLocal
from app.main import app
from app.models.user import User


client = TestClient(app)
SECRET_KEY = "test-secret-key-for-authentication"
ALGORITHM = "HS256"


def unique_email(prefix: str = "characterization") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register_user(email: str, password: str = "StrongPassword123!") -> str:
    registered = client.post(
        "/api/auth/register",
        json={"email": email, "password": password},
    )
    assert registered.status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    return login.json()["access_token"]


def future_event_payload(code: str) -> dict:
    return {
        "code": code,
        "name": "Authorization Characterization Event",
        "venue": "Test Hall",
        "category": "conference",
        "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": 25.0,
        "seats_available": 10,
    }


def test_forged_admin_role_claim_does_not_grant_admin_access():
    email = unique_email("forged-role")
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 201

    forged_token = jwt.encode(
        {
            "sub": email,
            "role": "admin",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        SECRET_KEY,
        algorithm=ALGORITHM,
    )

    response = client.post(
        "/api/events",
        json=future_event_payload("FORGED-ROLE"),
        headers={"Authorization": f"Bearer {forged_token}"},
    )

    assert response.status_code == 403


def test_database_role_demotion_revoke_admin_access_after_existing_login():
    email = unique_email("demoted-admin")
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 201

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200
    token = login.json()["access_token"]

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "user"
        db.commit()

    response = client.post(
        "/api/events",
        json=future_event_payload("DEMOTED-ROLE"),
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 403


def test_regular_user_cannot_add_seats_update_or_delete_events():
    email = unique_email("regular-characterization")
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 201

    login = client.post("/api/auth/login", json={"email": email, "password": password})
    token = login.json()["access_token"]

    admin_email = unique_email("setup-admin")
    assert client.post("/api/auth/register", json={"email": admin_email, "password": password}).status_code == 201
    with SessionLocal() as db:
        admin = db.query(User).filter(User.email == admin_email).one()
        admin.role = "admin"
        db.commit()

    admin_login = client.post("/api/auth/login", json={"email": admin_email, "password": password})
    admin_token = admin_login.json()["access_token"]

    created = client.post(
        "/api/events",
        json=future_event_payload("REGULAR-DENIED"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert created.status_code == 201
    event_id = created.json()["id"]

    add_seats = client.post(
        f"/api/events/{event_id}/add-seats",
        json={"seats": 5},
        headers={"Authorization": f"Bearer {token}"},
    )
    update = client.put(
        f"/api/events/{event_id}",
        json=future_event_payload("REGULAR-DENIED-UPDATE"),
        headers={"Authorization": f"Bearer {token}"},
    )
    delete = client.delete(
        f"/api/events/{event_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert add_seats.status_code == 403
    assert update.status_code == 403
    assert delete.status_code == 403


def test_booking_and_cancel_operations_remain_owned_by_authenticated_user():
    owner_email = unique_email("owner-characterization")
    other_email = unique_email("other-characterization")
    password = "StrongPassword123!"

    owner_token = register_user(owner_email, password)
    other_token = register_user(other_email, password)

    admin_email = unique_email("owner-admin")
    assert client.post("/api/auth/register", json={"email": admin_email, "password": password}).status_code == 201
    with SessionLocal() as db:
        admin = db.query(User).filter(User.email == admin_email).one()
        admin.role = "admin"
        db.commit()

    admin_login = client.post("/api/auth/login", json={"email": admin_email, "password": password})
    admin_token = admin_login.json()["access_token"]

    created = client.post(
        "/api/events",
        json=future_event_payload("OWNERSHIP-CHARACTERIZATION"),
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert created.status_code == 201
    event_id = created.json()["id"]

    booking = client.post(
        f"/api/events/{event_id}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert booking.status_code == 201
    booking_id = booking.json()["id"]

    my_bookings_owner = client.get(
        "/api/bookings/me",
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    my_bookings_other = client.get(
        "/api/bookings/me",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    cancel_other = client.post(
        f"/api/bookings/{booking_id}/cancel",
        headers={"Authorization": f"Bearer {other_token}"},
    )

    assert my_bookings_owner.status_code == 200
    assert [item["id"] for item in my_bookings_owner.json()] == [booking_id]
    assert my_bookings_other.status_code == 200
    assert my_bookings_other.json() == []
    assert cancel_other.status_code == 403


def test_wrong_signature_jwt_is_rejected():
    email = unique_email("wrong-signature")
    valid_token = register_user(email)
    assert client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"}
    ).status_code == 200

    forged_token = jwt.encode(
        jwt.get_unverified_claims(valid_token),
        "incorrect-secret",
        algorithm=ALGORITHM,
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {forged_token}"},
    )

    assert response.status_code == 401


def test_event_start_time_is_rejected_after_it_passes():
    admin_email = unique_email("timing-admin")
    password = "StrongPassword123!"
    assert client.post("/api/auth/register", json={"email": admin_email, "password": password}).status_code == 201

    with SessionLocal() as db:
        admin = db.query(User).filter(User.email == admin_email).one()
        admin.role = "admin"
        db.commit()

    admin_login = client.post("/api/auth/login", json={"email": admin_email, "password": password})
    admin_token = admin_login.json()["access_token"]

    payload = future_event_payload("TIMING-CHARACTERIZATION")
    payload["date_time"] = (datetime.now(timezone.utc) - timedelta(microseconds=1)).isoformat()

    created = client.post(
        "/api/events",
        json=payload,
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert created.status_code == 201

    user_email = unique_email("timing-user")
    user_token = register_user(user_email, password)

    booking = client.post(
        f"/api/events/{created.json()['id']}/book",
        json={"tickets": 1},
        headers={"Authorization": f"Bearer {user_token}"},
    )

    assert booking.status_code == 409


def test_direct_database_insert_rejects_negative_seats():
    from sqlalchemy.exc import IntegrityError

    from app.models.event import Event

    with SessionLocal() as db:
        event = Event(
            code=f"NEGATIVE-SEATS-{uuid.uuid4().hex[:8].upper()}",
            name="Negative Seat Characterization",
            venue="Test Hall",
            category="conference",
            date_time=datetime.now(timezone.utc) + timedelta(days=30),
            ticket_price=25.0,
            seats_available=-1,
        )
        db.add(event)

        try:
            db.commit()
        except IntegrityError as error:
            db.rollback()
            assert "CHECK constraint failed: ck_events_seats_non_negative" in str(error.orig)
        else:
            db.rollback()
            assert False, "Database allowed a negative seat inventory"
