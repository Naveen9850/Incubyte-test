from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, get_current_user, require_admin
from app.api.schemas.events import EventRequest, EventResponse
from app.models.event import Event


router = APIRouter(prefix="/api/events", tags=["events"])


def duplicate_code(db: Session, code: str, exclude_id: int | None = None) -> bool:
    statement = select(Event).where(Event.code == code)
    if exclude_id is not None:
        statement = statement.where(Event.id != exclude_id)
    return db.scalar(statement) is not None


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


@router.get("", response_model=list[EventResponse])
def list_upcoming_events(
    db: Session = Depends(get_db),
    _user=Depends(get_current_user),
) -> list[Event]:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    events = db.scalars(select(Event).order_by(Event.date_time.asc())).all()

    upcoming_events: list[Event] = []
    for event in events:
        event_time = event.date_time
        if event_time.tzinfo is not None:
            event_time = event_time.astimezone(timezone.utc).replace(tzinfo=None)
        if event_time >= now:
            upcoming_events.append(event)

    return upcoming_events


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    request: EventRequest,
    db: Session = Depends(get_db),
    _admin=Depends(require_admin),
) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")

    code = request.code.strip().upper()
    if duplicate_code(db, code, exclude_id=event_id):
        raise HTTPException(status_code=409, detail="Event code already exists")

    event.code = code
    event.name = request.name
    event.venue = request.venue
    event.category = request.category
    event.date_time = request.date_time
    event.ticket_price = request.ticket_price
    event.seats_available = request.seats_available

    try:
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

    db.delete(event)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
