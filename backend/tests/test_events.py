import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def unique_email(prefix: str = "event") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register_user(email: str, password: str = "StrongPassword123!"):
    return client.post("/api/auth/register", json={"email": email, "password": password})


def login(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return response.json()["access_token"]


def make_admin() -> str:
    email = unique_email("admin")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    from app.db.session import SessionLocal
    from app.models.user import User

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    return login(email, password)


def future_datetime(hours: int = 24) -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat()


def valid_event(code: str = None) -> dict:
    return {
        "code": code or f"EVT-{uuid.uuid4().hex[:8].upper()}",
        "name": "International Technology Summit",
        "venue": "Convention Center",
        "category": "conference",
        "date_time": future_datetime(),
        "ticket_price": 49.99,
        "seats_available": 100,
    }


def test_admin_can_create_event_with_all_assessment_fields():
    token = make_admin()

    response = client.post(
        "/api/events",
        json=valid_event("SUMMIT-2026"),
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["code"] == "SUMMIT-2026"
    assert body["name"] == "International Technology Summit"
    assert body["venue"] == "Convention Center"
    assert body["category"] == "conference"
    assert body["ticket_price"] == 49.99
    assert body["seats_available"] == 100
    assert isinstance(body["id"], int)


def test_regular_user_cannot_create_event():
    email = unique_email("regular")
    assert register_user(email).status_code == 201
    token = login(email)

    response = client.post(
        "/api/events",
        json=valid_event(),
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 403


def test_unauthenticated_user_cannot_create_event():
    response = client.post("/api/events", json=valid_event())
    assert response.status_code == 401


def test_authenticated_user_can_list_only_upcoming_events():
    token = make_admin()
    upcoming = valid_event("UPCOMING-1")
    created = client.post(
        "/api/events",
        json=upcoming,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert created.status_code == 201

    email = unique_email("viewer")
    assert register_user(email).status_code == 201
    viewer_token = login(email)

    response = client.get(
        "/api/events",
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    codes = [event["code"] for event in response.json()]
    assert "UPCOMING-1" in codes


def test_upcoming_event_listing_requires_authentication():
    response = client.get("/api/events")
    assert response.status_code == 401


def test_create_rejects_duplicate_event_code():
    token = make_admin()
    payload = valid_event("DUPLICATE-CODE")

    first = client.post(
        "/api/events",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    second = client.post(
        "/api/events",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )

    assert first.status_code == 201
    assert second.status_code == 409
    assert "code" in second.json()["detail"].lower()


def test_admin_can_update_event():
    token = make_admin()
    created = client.post(
        "/api/events",
        json=valid_event("UPDATE-ME"),
        headers={"Authorization": f"Bearer {token}"},
    )
    event_id = created.json()["id"]

    update = valid_event("UPDATED-CODE")
    update.update({"name": "Updated Summit", "seats_available": 250})
    response = client.put(
        f"/api/events/{event_id}",
        json=update,
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json()["code"] == "UPDATED-CODE"
    assert response.json()["name"] == "Updated Summit"
    assert response.json()["seats_available"] == 250


def test_update_rejects_duplicate_event_code():
    token = make_admin()
    first = client.post(
        "/api/events",
        json=valid_event("FIRST-CODE"),
        headers={"Authorization": f"Bearer {token}"},
    )
    second = client.post(
        "/api/events",
        json=valid_event("SECOND-CODE"),
        headers={"Authorization": f"Bearer {token}"},
    )

    assert first.status_code == 201
    assert second.status_code == 201

    response = client.put(
        f"/api/events/{second.json()['id']}",
        json=valid_event("FIRST-CODE"),
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 409
    assert "code" in response.json()["detail"].lower()


def test_regular_user_cannot_update_or_delete_event():
    token = make_admin()
    created = client.post(
        "/api/events",
        json=valid_event("ACCESS-CODE"),
        headers={"Authorization": f"Bearer {token}"},
    )
    event_id = created.json()["id"]

    email = unique_email("no-admin")
    assert register_user(email).status_code == 201
    regular_token = login(email)

    update = client.put(
        f"/api/events/{event_id}",
        json=valid_event("NO-UPDATE"),
        headers={"Authorization": f"Bearer {regular_token}"},
    )
    delete = client.delete(
        f"/api/events/{event_id}",
        headers={"Authorization": f"Bearer {regular_token}"},
    )

    assert update.status_code == 403
    assert delete.status_code == 403


def test_unauthenticated_user_cannot_update_or_delete_event():
    token = make_admin()
    created = client.post(
        "/api/events",
        json=valid_event("NO-PUBLIC-ACCESS"),
        headers={"Authorization": f"Bearer {token}"},
    )
    event_id = created.json()["id"]

    update = client.put(f"/api/events/{event_id}", json=valid_event("NO-UPDATE"))
    delete = client.delete(f"/api/events/{event_id}")

    assert update.status_code == 401
    assert delete.status_code == 401


def test_admin_can_delete_event():
    token = make_admin()
    created = client.post(
        "/api/events",
        json=valid_event("DELETE-ME"),
        headers={"Authorization": f"Bearer {token}"},
    )
    event_id = created.json()["id"]

    response = client.delete(
        f"/api/events/{event_id}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 204


def test_event_creation_rejects_invalid_data():
    token = make_admin()
    invalid_payloads = [
        {**valid_event(), "code": ""},
        {**valid_event(), "name": ""},
        {**valid_event(), "venue": ""},
        {**valid_event(), "category": "not-a-category"},
        {**valid_event(), "ticket_price": -1},
        {**valid_event(), "seats_available": -1},
    ]

    for payload in invalid_payloads:
        response = client.post(
            "/api/events",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 422


def test_initial_admin_bootstrap_requires_explicit_credentials():
    from app.core.admin_bootstrap import create_initial_admin

    from app.db.session import SessionLocal
    from app.models.user import User

    email = unique_email("bootstrap-admin")
    created = create_initial_admin(email=email, password="BootstrapPassword123!")

    assert created.role == "admin"

    with SessionLocal() as db:
        stored = db.query(User).filter(User.email == email).one()
        assert stored.role == "admin"


def test_initial_admin_bootstrap_does_not_overwrite_existing_user():
    from app.core.admin_bootstrap import create_initial_admin

    email = unique_email("existing")
    assert register_user(email).status_code == 201

    created = create_initial_admin(email=email, password="BootstrapPassword123!")

    assert created is None


def test_upcoming_listing_excludes_past_events():
    token = make_admin()
    past = valid_event("PAST-EVENT")
    past["date_time"] = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()

    created = client.post(
        "/api/events",
        json=past,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert created.status_code == 201

    email = unique_email("viewer-past")
    assert register_user(email).status_code == 201
    viewer_token = login(email)

    response = client.get(
        "/api/events",
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert "PAST-EVENT" not in [event["code"] for event in response.json()]


def test_event_update_rejects_invalid_data():
    token = make_admin()
    created = client.post(
        "/api/events",
        json=valid_event("INVALID-UPDATE"),
        headers={"Authorization": f"Bearer {token}"},
    )
    assert created.status_code == 201

    invalid_updates = [
        {**valid_event("INVALID-UPDATE"), "ticket_price": -1},
        {**valid_event("INVALID-UPDATE"), "seats_available": -1},
        {**valid_event("INVALID-UPDATE"), "category": "invalid"},
    ]

    for payload in invalid_updates:
        response = client.put(
            f"/api/events/{created.json()['id']}",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 422
