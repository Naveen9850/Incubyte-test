import sqlite3
import uuid

from fastapi.testclient import TestClient

from app.main import app
from conftest import TEST_DATABASE_PATH


client = TestClient(app)


def unique_email(prefix: str = "user") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


def test_register_user_persists_in_sqlite_and_returns_no_password():
    email = unique_email("registered")

    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "StrongPassword123!"},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == email
    assert body["role"] == "user"
    assert isinstance(body["id"], int)
    assert "password" not in body
    assert "password_hash" not in body
    assert TEST_DATABASE_PATH.exists()


def test_register_rejects_duplicate_email_case_insensitively():
    email = unique_email("duplicate")

    first_response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "StrongPassword123!"},
    )
    second_response = client.post(
        "/api/auth/register",
        json={"email": email.upper(), "password": "AnotherPassword123!"},
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 409
    assert "already registered" in second_response.json()["detail"].lower()


def test_register_stores_a_password_hash_not_plain_text():
    email = unique_email("hashed")
    password = "StrongPassword123!"

    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": password},
    )

    assert response.status_code == 201

    connection = sqlite3.connect(TEST_DATABASE_PATH)
    try:
        stored_hash = connection.execute(
            "SELECT password_hash FROM users WHERE email = ?",
            (email.lower(),),
        ).fetchone()
    finally:
        connection.close()

    assert stored_hash is not None
    assert stored_hash[0] != password
    assert stored_hash[0].startswith("$2")


def test_register_rejects_attempt_to_register_as_admin():
    response = client.post(
        "/api/auth/register",
        json={
            "email": unique_email("unauthorized-admin"),
            "password": "StrongPassword123!",
            "role": "admin",
        },
    )

    assert response.status_code == 422
