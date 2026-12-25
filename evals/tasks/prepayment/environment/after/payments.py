def debt(db, customer_id):
    row = db.execute(
        """
        SELECT COALESCE((SELECT SUM(amount) FROM rentals WHERE customer_id = :id), 0)
             - COALESCE((SELECT SUM(amount) FROM payments WHERE customer_id = :id), 0) AS debt
        """,
        {"id": customer_id},
    ).fetchone()
    return row["debt"]


def import_statement(db, rows):
    """Saves the rows of a bank statement: number of the transfer, customer, amount.

    The bank repeats the transfers of the last three days in every statement.
    """
    for number, customer_id, amount in rows:
        db.execute(
            "INSERT OR IGNORE INTO payments (transfer, customer_id, amount) VALUES (?, ?, ?)",
            (number, customer_id, amount),
        )
