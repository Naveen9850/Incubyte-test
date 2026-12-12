from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user
from app.api.schemas.bookings import BookingRequest, BookingResponse
from app.models.booking import Booking
from app.models.event import Event


router = APIRouter(tags=["bookings"])


def normalize_event_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@router.post("/api/events/{event_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def book_event(
    event_id: int,
    request: BookingRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Booking:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    if normalize_event_datetime(event.date_time) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot book a past event")

    if event.seats_available < request.tickets:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Insufficient seats available")

    unit_price = event.ticket_price
    total_price = round(unit_price * request.tickets, 2)

    try:
        result = db.execute(
            update(Event)
            .where(
                Event.id == event_id,
                Event.seats_available >= request.tickets,
            )
            .values(seats_available=Event.seats_available - request.tickets)
            .execution_options(synchronize_session=False)
        )

        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Insufficient seats available")

        booking = Booking(
            user_id=current_user.id,
            event_id=event_id,
            tickets=request.tickets,
            unit_price=unit_price,
            total_price=total_price,
            status="confirmed",
        )
        db.add(booking)
        db.commit()
        db.refresh(booking)
        return booking
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
