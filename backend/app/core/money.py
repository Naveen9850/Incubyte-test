from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
from typing import Any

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
    from app.db.migration import migrate_sqlite

    migrate_sqlite(engine)
