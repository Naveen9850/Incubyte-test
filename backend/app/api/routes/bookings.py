from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user
from app.api.schemas.bookings import BookingRequest, BookingResponse
from app.core.money import paise_to_decimal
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

    unit_price_paise = event.ticket_price_paise
    total_price_paise = unit_price_paise * request.tickets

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
            unit_price=paise_to_decimal(unit_price_paise),
            total_price=paise_to_decimal(total_price_paise),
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


@router.get("/api/bookings/me", response_model=list[BookingResponse])
def get_my_bookings(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> list[Booking]:
    bookings = db.scalars(
        select(Booking)
        .where(Booking.user_id == current_user.id)
        .order_by(Booking.id.asc())
    ).all()
    return list(bookings)


@router.post("/api/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
) -> Booking:
    booking = db.get(Booking, booking_id)
    if booking is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    if booking.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot cancel another user's booking")

    if booking.status != "confirmed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking is already cancelled")

    event = db.get(Event, booking.event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    if normalize_event_datetime(event.date_time) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot cancel a booking for a started event")

    try:
        cancellation_result = db.execute(
            update(Booking)
            .where(
                Booking.id == booking_id,
                Booking.status == "confirmed",
                Booking.user_id == current_user.id,
            )
            .values(status="cancelled")
            .execution_options(synchronize_session=False)
        )

        if cancellation_result.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking is already cancelled")

        seat_result = db.execute(
            update(Event)
            .where(Event.id == booking.event_id)
            .values(seats_available=Event.seats_available + booking.tickets)
            .execution_options(synchronize_session=False)
        )

        if seat_result.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Could not restore event seats")

        db.commit()
        db.refresh(booking)
        return booking
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
