def find(db, customer_id):
    return db.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()


def listing(db):
    return db.execute("SELECT id, name, phone, prepay_only FROM customers ORDER BY name").fetchall()


def set_prepay_only(db, customer_id, prepay_only):
    db.execute("UPDATE customers SET prepay_only = ? WHERE id = ?", (int(prepay_only), customer_id))
