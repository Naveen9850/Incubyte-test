from fastapi import FastAPI

from app.api.routes.auth import router as auth_router
from app.db.session import create_database_tables


app = FastAPI(title="Event Ticket Booking API")
create_database_tables()

app.include_router(auth_router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "healthy"}
