def find(db, customer_id):
    return db.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()


def listing(db):
    return db.execute("SELECT id, name, phone FROM customers ORDER BY name").fetchall()
