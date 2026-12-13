from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import case, delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user, require_admin
from app.api.schemas.events import (
    AddSeatsRequest,
    EventCategory,
    EventRequest,
    EventResponse,
    EventUpdate,
)
from app.core.money import decimal_to_paise
from app.models.event import Event
from app.models.booking import Booking


def has_bookings():
    return select(Booking.id).where(Booking.event_id == Event.id).exists()


router = APIRouter(prefix="/api/events", tags=["events"])


def duplicate_code(db: Session, code: str, exclude_id: int | None = None) -> bool:
    statement = select(Event).where(Event.code == code)
    if exclude_id is not None:
        statement = statement.where(Event.id != exclude_id)
    return db.scalar(statement) is not None


def normalize_event_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    request: EventRequest,
    db: Session = Depends(get_db),
    _admin=Depends(require_admin),
) -> Event:
    code = request.code.strip().upper()
    if duplicate_code(db, code):
        raise HTTPException(status_code=409, detail="Event code already exists")

    event = Event(
        code=code,
        name=request.name,
        venue=request.venue,
        category=request.category,
        date_time=request.date_time,
        ticket_price=request.ticket_price,
        seats_available=request.seats_available,
    )
    db.add(event)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Event code already exists") from error

    db.refresh(event)
    return event


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: int,
    request: AddSeatsRequest,
    db: Session = Depends(get_db),
    _admin=Depends(require_admin),
) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    try:
        result = db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(seats_available=Event.seats_available + request.seats)
            .execution_options(synchronize_session=False)
        )

        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

        db.commit()
        db.refresh(event)
        return event
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


@router.get("", response_model=list[EventResponse])
def list_upcoming_events(
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
) -> list[Event]:
    now = datetime.now(timezone.utc)
    events = db.scalars(select(Event).order_by(Event.date_time.asc())).all()
    return [
        event
        for event in events
        if normalize_event_datetime(event.date_time) >= now
    ]


@router.get("/search", response_model=list[EventResponse])
def search_events(
    name: str | None = Query(default=None, max_length=200),
    venue: str | None = Query(default=None, max_length=200),
    category: EventCategory | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
) -> list[Event]:
    if date_from is not None:
        date_from = normalize_event_datetime(date_from)
    if date_to is not None:
        date_to = normalize_event_datetime(date_to)

    if date_from is not None and date_to is not None and date_from > date_to:
        raise HTTPException(status_code=422, detail="date_from must be before or equal to date_to")
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(status_code=422, detail="min_price must be less than or equal to max_price")

    min_paise = None
    max_paise = None
    try:
        if min_price is not None:
            min_paise = decimal_to_paise(min_price)
        if max_price is not None:
            max_paise = decimal_to_paise(max_price)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    now = datetime.now(timezone.utc)
    events = db.scalars(select(Event).order_by(Event.date_time.asc())).all()
    matches: list[Event] = []

    name_filter = name.strip().lower() if name and name.strip() else None
    venue_filter = venue.strip().lower() if venue and venue.strip() else None

    for event in events:
        event_time = normalize_event_datetime(event.date_time)
        if event_time < now:
            continue
        if name_filter and name_filter not in event.name.lower():
            continue
        if venue_filter and venue_filter not in event.venue.lower():
            continue
        if category and category.lower() != event.category.lower():
            continue
        if date_from and event_time < date_from:
            continue
        if date_to and event_time > date_to:
            continue
        if min_paise is not None and event.ticket_price_paise < min_paise:
            continue
        if max_paise is not None and event.ticket_price_paise > max_paise:
            continue
        matches.append(event)

    return matches


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    request: EventUpdate,
    db: Session = Depends(get_db),
    _admin=Depends(require_admin),
) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")

    code = request.code.strip().upper()
    if duplicate_code(db, code, exclude_id=event_id):
        raise HTTPException(status_code=409, detail="Event code already exists")

    statement = update(Event).where(Event.id == event_id)
    expected = request.expected_seats_available
    if expected is None:
        # Legacy clients can expand an unbooked event. A stale form cannot
        # reverse a seat addition or reset an event with booking history.
        seats = case(
            (~has_bookings() & (Event.seats_available < request.seats_available), request.seats_available),
            else_=Event.seats_available,
        )
    elif expected == request.seats_available:
        seats = Event.seats_available  # Metadata-only edit, even if inventory moved.
    else:
        statement = statement.where(Event.seats_available == expected)
        seats = request.seats_available

    try:
        result = db.execute(statement.values(
            code=code, name=request.name, venue=request.venue, category=request.category,
            date_time=request.date_time, ticket_price_paise=decimal_to_paise(request.ticket_price),
            seats_available=seats,
        ).execution_options(synchronize_session=False))
        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(status_code=409, detail="Inventory changed. Reload the event and retry.")
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="Event code already exists") from error

    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _admin=Depends(require_admin),
) -> Response:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")

    # Guard the DELETE itself so a booking committed after lookup is protected.
    result = db.execute(
        delete(Event).where(Event.id == event_id, ~has_bookings())
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Cannot delete an event with booking history.")
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
