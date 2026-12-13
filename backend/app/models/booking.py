from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.money import decimal_to_paise, paise_to_decimal
from app.db.session import Base


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="RESTRICT"), nullable=False, index=True)
    tickets: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_paise: Mapped[int] = mapped_column("unit_price", Integer, nullable=False)
    total_price_paise: Mapped[int] = mapped_column("total_price", Integer, nullable=False)
    booked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed")

    user = relationship("User")
    event = relationship("Event")

    @property
    def unit_price(self) -> float:
        return paise_to_decimal(self.unit_price_paise)

    @unit_price.setter
    def unit_price(self, value: float) -> None:
        self.unit_price_paise = decimal_to_paise(value)

    @property
    def total_price(self) -> float:
        return paise_to_decimal(self.total_price_paise)

    @total_price.setter
    def total_price(self, value: float) -> None:
        self.total_price_paise = decimal_to_paise(value)
