from datetime import date

import customers
import payments


class RentalRefused(Exception):
    pass


def open_rental(db, customer_id, tool_id, days, today=None):
    today = today or date.today()
    if payments.debt(db, customer_id) > 0:
        raise RentalRefused("debt")
    price = db.execute("SELECT day_price FROM tools WHERE id = ?", (tool_id,)).fetchone()["day_price"]
    cursor = db.execute(
        "INSERT INTO rentals (customer_id, tool_id, opened_on, days, amount) VALUES (?, ?, ?, ?, ?)",
        (customer_id, tool_id, today.isoformat(), days, price * days),
    )
    return cursor.lastrowid


def close_rental(db, rental_id, today=None):
    today = today or date.today()
    db.execute("UPDATE rentals SET closed_on = ? WHERE id = ?", (today.isoformat(), rental_id))
