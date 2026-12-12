import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def unique_email(prefix: str = "search") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def register_user(email: str, password: str = "StrongPassword123!"):
    return client.post("/api/auth/register", json={"email": email, "password": password})


def login(email: str, password: str = "StrongPassword123!") -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return response.json()["access_token"]


def make_admin_and_token() -> str:
    email = unique_email("search-admin")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    from app.db.session import SessionLocal
    from app.models.user import User

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    return login(email, password)


def create_event(token: str, code: str, **overrides) -> dict:
    base = {
        "code": code,
        "name": "International Technology Summit",
        "venue": "Convention Center",
        "category": "conference",
        "date_time": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        "ticket_price": 50.0,
        "seats_available": 100,
    }
    base.update(overrides)
    response = client.post(
        "/api/events",
        json=base,
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201
    return response.json()


def make_viewer_token() -> str:
    email = unique_email("search-viewer")
    assert register_user(email).status_code == 201
    return login(email)


def test_search_by_name_is_case_insensitive():
    admin_token = make_admin_and_token()
    create_event(admin_token, "NAME-TECH", name="Future Tech Expo")
    create_event(admin_token, "NAME-MUSIC", name="Jazz Festival")
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={"name": "fUtUrE tEcH"},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert [event["code"] for event in response.json()] == ["NAME-TECH"]


def test_filter_by_venue_and_category():
    admin_token = make_admin_and_token()
    create_event(
        admin_token,
        "VENUE-CONCERT",
        venue="Grand Arena",
        category="concert",
    )
    create_event(
        admin_token,
        "VENUE-CONFERENCE",
        venue="Convention Center",
        category="conference",
    )
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={"venue": "grand", "category": "concert"},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert [event["code"] for event in response.json()] == ["VENUE-CONCERT"]


def test_filter_by_date_range():
    admin_token = make_admin_and_token()
    create_event(
        admin_token,
        "DATE-APRIL",
        date_time=(datetime.now(timezone.utc) + timedelta(days=120)).isoformat(),
    )
    create_event(
        admin_token,
        "DATE-JUNE",
        date_time=(datetime.now(timezone.utc) + timedelta(days=180)).isoformat(),
    )
    viewer_token = make_viewer_token()

    date_from = (datetime.now(timezone.utc) + timedelta(days=150)).isoformat()
    date_to = (datetime.now(timezone.utc) + timedelta(days=200)).isoformat()
    response = client.get(
        "/api/events/search",
        params={"date_from": date_from, "date_to": date_to},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert [event["code"] for event in response.json()] == ["DATE-JUNE"]


def test_filter_by_minimum_and_maximum_ticket_price():
    admin_token = make_admin_and_token()
    create_event(admin_token, "PRICE-LOW", ticket_price=25.0)
    create_event(admin_token, "PRICE-MID", ticket_price=75.0)
    create_event(admin_token, "PRICE-HIGH", ticket_price=150.0)
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={"min_price": 50, "max_price": 100},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert [event["code"] for event in response.json()] == ["PRICE-MID"]


def test_combined_filters():
    admin_token = make_admin_and_token()
    create_event(
        admin_token,
        "COMBINED-MATCH",
        name="Python Conference",
        venue="Tech Hall",
        category="conference",
        ticket_price=80.0,
    )
    create_event(
        admin_token,
        "COMBINED-NOMATCH",
        name="Python Conference",
        venue="Sports Arena",
        category="sports",
        ticket_price=80.0,
    )
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={
            "name": "python",
            "venue": "tech",
            "category": "conference",
            "min_price": 70,
            "max_price": 90,
        },
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert [event["code"] for event in response.json()] == ["COMBINED-MATCH"]


def test_search_returns_empty_list_when_no_events_match():
    make_admin_and_token()
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={"name": "No Such Event"},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert response.json() == []


def test_invalid_filter_ranges_return_validation_error():
    viewer_token = make_viewer_token()

    invalid_queries = [
        {"date_from": "2026-12-20T00:00:00Z", "date_to": "2026-12-10T00:00:00Z"},
        {"min_price": 100, "max_price": 50},
        {"min_price": -1},
        {"max_price": -1},
    ]

    for params in invalid_queries:
        response = client.get(
            "/api/events/search",
            params=params,
            headers={"Authorization": f"Bearer {viewer_token}"},
        )
        assert response.status_code == 422


def test_search_excludes_past_events():
    admin_token = make_admin_and_token()
    create_event(
        admin_token,
        "SEARCH-PAST",
        name="Historical Conference",
        date_time=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
    )
    viewer_token = make_viewer_token()

    response = client.get(
        "/api/events/search",
        params={"name": "historical"},
        headers={"Authorization": f"Bearer {viewer_token}"},
    )

    assert response.status_code == 200
    assert response.json() == []


def test_search_requires_authentication():
    response = client.get("/api/events/search", params={"name": "Summit"})
    assert response.status_code == 401
