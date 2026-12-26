import customers
import rentals


def post_rental(db, user, body):
    try:
        rental_id = rentals.open_rental(db, body["customer_id"], body["tool_id"], body["days"])
    except rentals.PrepaymentRequired as refusal:
        if user.role == "manager":
            return 402, {"error": "prepayment", "amount": refusal.amount}
        return 409, {"error": "ask the manager"}
    except rentals.RentalRefused as refusal:
        return 409, {"error": str(refusal)}
    return 201, {"id": rental_id}


def put_prepay_only(db, user, customer_id, body):
    if user.role != "manager":
        return 403, {"error": "managers only"}
    customers.set_prepay_only(db, customer_id, bool(body["prepay_only"]))
    return 204, None


def get_customers(db, user):
    return 200, [dict(row) for row in customers.listing(db)]
