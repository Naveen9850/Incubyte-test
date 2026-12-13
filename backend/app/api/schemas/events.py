from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.money import decimal_to_paise


EventCategory = Literal["concert", "conference", "sports", "theatre"]


class AddSeatsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    seats: int = Field(strict=True, gt=0)


class EventSearchFilters(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, max_length=200)
    venue: str | None = Field(default=None, max_length=200)
    category: EventCategory | None = None
    date_from: datetime | None = None
    date_to: datetime | None = None
    min_price: float | None = Field(default=None, ge=0)
    max_price: float | None = Field(default=None, ge=0)

    @field_validator("min_price", "max_price", mode="before")
    @classmethod
    def validate_search_price(cls, value):
        if value is None:
            return None
        decimal_to_paise(value)
        return value

    @field_validator("name", "venue")
    @classmethod
    def strip_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("date_from", "date_to")
    @classmethod
    def normalize_search_datetime(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    @model_validator(mode="after")
    def validate_ranges(self) -> "EventSearchFilters":
        if (
            self.date_from is not None
            and self.date_to is not None
            and self.date_from > self.date_to
        ):
            raise ValueError("date_from must be before or equal to date_to")
        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise ValueError("min_price must be less than or equal to max_price")
        return self


class EventRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    code: str = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=200)
    venue: str = Field(min_length=1, max_length=200)
    category: EventCategory
    date_time: datetime
    ticket_price: float = Field(gt=0)
    seats_available: int = Field(ge=0)

    @field_validator("ticket_price", mode="before")
    @classmethod
    def validate_ticket_price(cls, value):
        decimal_to_paise(value)
        return value

    @field_validator("code", "name", "venue")
    @classmethod
    def strip_text_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank")
        return value

    @field_validator("date_time")
    @classmethod
    def normalize_datetime(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class EventUpdate(EventRequest):
    expected_seats_available: int | None = Field(default=None, strict=True, ge=0)


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    venue: str
    category: str
    date_time: datetime
    ticket_price: float
    seats_available: int
