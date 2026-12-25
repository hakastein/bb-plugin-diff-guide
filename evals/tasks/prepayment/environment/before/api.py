import customers
import rentals


def post_rental(db, user, body):
    try:
        rental_id = rentals.open_rental(db, body["customer_id"], body["tool_id"], body["days"])
    except rentals.RentalRefused as refusal:
        return 409, {"error": str(refusal)}
    return 201, {"id": rental_id}


def get_customers(db, user):
    return 200, [dict(row) for row in customers.listing(db)]
