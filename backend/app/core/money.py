from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from typing import Any

from sqlalchemy import text

from app.db.session import engine


PAISE_PER_RUPEE = 100
CENT = Decimal("0.01")


def decimal_to_paise(value: Any) -> int:
    try:
        decimal_value = value if isinstance(value, Decimal) else Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as error:
        raise ValueError("Ticket price must be a valid monetary value") from error

    if not decimal_value.is_finite() or decimal_value < 0:
        raise ValueError("Ticket price must be a non-negative monetary value")

    quantized = decimal_value.quantize(CENT, rounding=ROUND_HALF_UP)
    if decimal_value != quantized:
        raise ValueError("Ticket price must have at most two decimal places")

    return int(quantized * PAISE_PER_RUPEE)


def paise_to_decimal(value: int) -> float:
    return float(Decimal(value) / Decimal(PAISE_PER_RUPEE))


def migrate_legacy_monetary_records() -> None:
    """Safely convert legacy SQLite FLOAT monetary columns to paise integers."""
    if not str(engine.url).startswith("sqlite"):
        return

    with engine.begin() as connection:
        events_declared = connection.execute(text("PRAGMA table_info(events)")).fetchall()
        if not events_declared:
            return

        event_ticket = next((row for row in events_declared if row[1] == "ticket_price"), None)
        rebuild_events = bool(event_ticket and str(event_ticket[2]).upper() == "FLOAT")

        if rebuild_events:
            legacy_events = connection.execute(text(
                "SELECT id, code, name, venue, category, date_time, ticket_price, seats_available FROM events"
            )).fetchall()

            connection.execute(text("PRAGMA foreign_keys=OFF"))
            connection.execute(text("DROP INDEX IF EXISTS ix_events_code"))
            connection.execute(text("ALTER TABLE events RENAME TO events_legacy_monetary"))
            connection.execute(text("""
                CREATE TABLE events (
                    id INTEGER NOT NULL PRIMARY KEY,
                    code VARCHAR(50) NOT NULL,
                    name VARCHAR(200) NOT NULL,
                    venue VARCHAR(200) NOT NULL,
                    category VARCHAR(50) NOT NULL,
                    date_time DATETIME NOT NULL,
                    ticket_price INTEGER NOT NULL,
                    seats_available INTEGER NOT NULL,
                    CONSTRAINT ck_events_seats_non_negative
                        CHECK (seats_available >= 0)
                )
            """))

            for row in legacy_events:
                paise = decimal_to_paise(row[6])
                connection.execute(text("""
                    INSERT INTO events
                    (id, code, name, venue, category, date_time, ticket_price, seats_available)
                    VALUES (:id, :code, :name, :venue, :category, :date_time, :paise, :seats)
                """), {
                    "id": row[0], "code": row[1], "name": row[2], "venue": row[3],
                    "category": row[4], "date_time": row[5], "paise": paise, "seats": row[7],
                })

            connection.execute(text("DROP TABLE events_legacy_monetary"))
            connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_events_code ON events (code)"))

        bookings_declared = connection.execute(text("PRAGMA table_info(bookings)")).fetchall()
        if bookings_declared:
            unit = next((row for row in bookings_declared if row[1] == "unit_price"), None)
            total = next((row for row in bookings_declared if row[1] == "total_price"), None)
            rebuild_bookings = bool(
                unit and str(unit[2]).upper() == "FLOAT"
                or total and str(total[2]).upper() == "FLOAT"
            )

            if rebuild_bookings:
                legacy_bookings = connection.execute(text("""
                    SELECT id, user_id, event_id, tickets, unit_price, total_price, booked_at, status
                    FROM bookings
                """)).fetchall()

                connection.execute(text("ALTER TABLE bookings RENAME TO bookings_legacy_monetary"))
                connection.execute(text("""
                    CREATE TABLE bookings (
                        id INTEGER NOT NULL PRIMARY KEY,
                        user_id INTEGER NOT NULL,
                        event_id INTEGER NOT NULL,
                        tickets INTEGER NOT NULL,
                        unit_price INTEGER NOT NULL,
                        total_price INTEGER NOT NULL,
                        booked_at DATETIME NOT NULL,
                        status VARCHAR(20) NOT NULL
                    )
                """))

                for row in legacy_bookings:
                    connection.execute(text("""
                        INSERT INTO bookings
                        (id, user_id, event_id, tickets, unit_price, total_price, booked_at, status)
                        VALUES (:id, :user_id, :event_id, :tickets, :unit, :total, :booked, :status)
                    """), {
                        "id": row[0], "user_id": row[1], "event_id": row[2], "tickets": row[3],
                        "unit": decimal_to_paise(row[4]), "total": decimal_to_paise(row[5]),
                        "booked": row[6], "status": row[7],
                    })

                connection.execute(text("DROP TABLE bookings_legacy_monetary"))
