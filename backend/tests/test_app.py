from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_api_root_reports_application_status():
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}
