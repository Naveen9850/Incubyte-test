from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.auth import router as auth_router
from app.api.routes.bookings import router as bookings_router
from app.api.routes.events import router as events_router
from app.core.admin_bootstrap import create_initial_admin_from_environment
from app.core.money import migrate_legacy_monetary_records
from app.db.session import create_database_tables


app = FastAPI(title="Event Ticket Booking API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

migrate_legacy_monetary_records()
create_database_tables()
create_initial_admin_from_environment()

app.include_router(auth_router)
app.include_router(events_router)
app.include_router(bookings_router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "healthy"}
