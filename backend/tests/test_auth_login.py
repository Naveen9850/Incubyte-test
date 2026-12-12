import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from jose import jwt

from app.main import app
from app.db.session import SessionLocal
from app.models.user import User


client = TestClient(app)
SECRET_KEY = "test-secret-key-for-authentication"
ALGORITHM = "HS256"


def register_user(email: str, password: str = "StrongPassword123!"):
    return client.post(
        "/api/auth/register",
        json={"email": email, "password": password},
    )


def unique_email(prefix: str = "login") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def test_login_returns_bearer_jwt_for_valid_credentials():
    email = unique_email("valid")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str)

    payload = jwt.decode(body["access_token"], SECRET_KEY, algorithms=[ALGORITHM])
    assert payload["sub"] == email
    assert payload["role"] == "user"
    assert "exp" in payload


def test_login_rejects_incorrect_password():
    email = unique_email("wrong-password")
    assert register_user(email, "StrongPassword123!").status_code == 201

    response = client.post(
        "/api/auth/login",
        json={"email": email, "password": "WrongPassword123!"},
    )

    assert response.status_code == 401
    assert "invalid" in response.json()["detail"].lower()


def test_login_rejects_nonexistent_user():
    response = client.post(
        "/api/auth/login",
        json={
            "email": unique_email("missing"),
            "password": "StrongPassword123!",
        },
    )

    assert response.status_code == 401
    assert "invalid" in response.json()["detail"].lower()


def test_protected_endpoint_requires_valid_bearer_token():
    missing = client.get("/api/auth/me")
    malformed = client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-jwt"})

    assert missing.status_code == 401
    assert malformed.status_code == 401


def test_protected_endpoint_returns_current_user_for_valid_token():
    email = unique_email("protected")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    token = login.json()["access_token"]

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json()["email"] == email
    assert response.json()["role"] == "user"


def test_expired_token_is_rejected():
    expired_payload = {
        "sub": unique_email("expired"),
        "role": "user",
        "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
    }
    expired_token = jwt.encode(expired_payload, SECRET_KEY, algorithm=ALGORITHM)

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert response.status_code == 401


def test_role_based_admin_endpoint_rejects_regular_user():
    email = unique_email("regular")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    token = login.json()["access_token"]

    response = client.get(
        "/api/auth/admin-check",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 403


def test_role_based_admin_endpoint_accepts_admin_user():
    email = unique_email("admin")
    password = "StrongPassword123!"
    assert register_user(email, password).status_code == 201

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == email).one()
        user.role = "admin"
        db.commit()

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )

    assert login.status_code == 200
    token = login.json()["access_token"]

    response = client.get(
        "/api/auth/admin-check",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json()["role"] == "admin"
