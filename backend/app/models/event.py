from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.money import decimal_to_paise, paise_to_decimal
from app.db.session import Base


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        CheckConstraint(
            "seats_available >= 0",
            name="ck_events_seats_non_negative",
        ),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    venue: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    date_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ticket_price_paise: Mapped[int] = mapped_column("ticket_price", Integer, nullable=False)
    seats_available: Mapped[int] = mapped_column(Integer, nullable=False)

    @property
    def ticket_price(self) -> float:
        return paise_to_decimal(self.ticket_price_paise)

    @ticket_price.setter
    def ticket_price(self, value: float) -> None:
        self.ticket_price_paise = decimal_to_paise(value)
