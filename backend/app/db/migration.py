"""Upgrade known SQLite schemas using the same tables as a fresh installation."""

import re

from sqlalchemy.schema import CreateIndex, CreateTable

from app.core.money import decimal_to_paise
from app.models.booking import Booking
from app.models.event import Event


def _check_constraints(db, name, sql):
    # SQLite autoindexes have no CREATE INDEX statement to replay.
    for _, index, _, origin, *_ in db.execute(f"PRAGMA index_list({name})"):
        if origin == "u":
            fields = db.execute("SELECT name FROM pragma_index_info(?)", (index,)).fetchall()
            if name != "events" or fields != [("code",)]:
                raise ValueError(f"Unsupported unique constraint on {name}. Manual migration required.")
    known = re.sub(r"CHECK\s*\(\s*seats_available\s*>=\s*0\s*\)", "", sql, flags=re.I)
    if re.search(r"\b(CHECK|AUTOINCREMENT|COLLATE|DEFAULT|GENERATED|STRICT)\b", known, re.I):
        raise ValueError(f"Unsupported {name} schema. Manual migration required.")
    for ref in db.execute(f"PRAGMA foreign_key_list({name})"):
        if name != "bookings" or ref[3] not in ("user_id", "event_id") or ref[4] != "id":
            raise ValueError(f"Unsupported reference on {name}. Manual migration required.")
        target = "users" if ref[3] == "user_id" else "events"
        if ref[2] != target and db.execute("SELECT 1 FROM sqlite_master WHERE name=?", (ref[2],)).fetchone():
            raise ValueError(f"Unexpected reference to {ref[2]}. Manual migration required.")


def _rebuild(db, dialect, table, types, monetary_columns):
    name = table.name
    columns = list(table.columns.keys())
    if set(types) != set(columns):
        raise ValueError(f"Unsupported {name} columns. Manual migration required.")

    # Retain explicit indexes and triggers, including deployment-specific ones.
    objects = db.execute(
        "SELECT sql FROM sqlite_master WHERE tbl_name=? AND type IN ('index','trigger') AND sql IS NOT NULL",
        (name,),
    ).fetchall()
    temporary = f"{name}_upgrade"
    ddl = str(CreateTable(table).compile(dialect=dialect))
    db.execute(ddl.replace(f"CREATE TABLE {name}", f"CREATE TABLE {temporary}", 1))
    fields = ", ".join(columns)
    placeholders = ", ".join("?" for _ in columns)
    for row in db.execute(f"SELECT {fields} FROM {name}"):
        values = dict(zip(columns, row))
        for field in monetary_columns:
            if types[field] in ("FLOAT", "REAL"):
                values[field] = decimal_to_paise(values[field])
            elif types[field] != "INTEGER" or not isinstance(values[field], int):
                raise ValueError(f"Ambiguous monetary value in {name}.{field}")
        db.execute(f"INSERT INTO {temporary} ({fields}) VALUES ({placeholders})", tuple(values.values()))

    db.execute(f"DROP TABLE {name}")
    db.execute(f"ALTER TABLE {temporary} RENAME TO {name}")
    for (sql,) in objects:
        db.execute(sql)
    for index in table.indexes:
        db.execute(str(CreateIndex(index, if_not_exists=True).compile(dialect=dialect)))


def _upgrade(db, dialect):
    for model, prices in ((Event, ("ticket_price",)), (Booking, ("unit_price", "total_price"))):
        table = model.__table__
        name = table.name
        types = {row[1]: row[2].upper() for row in db.execute(f"PRAGMA table_xinfo({name})")}
        if not types:
            continue
        needs_upgrade = any(types.get(field) != "INTEGER" for field in prices)
        sql = db.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone()[0]
        if model is Event:
            needs_upgrade |= "ck_events_seats_non_negative" not in sql
        else:
            refs = {row[3]: (row[2], row[4], row[6]) for row in db.execute("PRAGMA foreign_key_list(bookings)")}
            needs_upgrade |= refs.get("event_id") != ("events", "id", "RESTRICT")
            needs_upgrade |= refs.get("user_id", ())[:2] != ("users", "id")
        if needs_upgrade:
            _check_constraints(db, name, sql)
            _rebuild(db, dialect, table, types, prices)


def migrate_sqlite(engine):
    if engine.dialect.name != "sqlite":
        return
    with engine.connect() as connection:
        db = connection.connection.driver_connection
        enforcement = db.execute("PRAGMA foreign_keys").fetchone()[0]
        # SQLite requires this switch outside the transaction. Explicit BEGIN
        # includes DDL in rollback even with sqlite3 legacy transaction control.
        db.execute("PRAGMA foreign_keys=OFF")
        try:
            db.execute("BEGIN IMMEDIATE")
            _upgrade(db, engine.dialect)
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("Unresolved foreign key references. Repair before migration.")
            db.commit()
        finally:
            db.rollback()
            db.execute(f"PRAGMA foreign_keys={enforcement}")
