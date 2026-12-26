import pathlib
import sqlite3

import pytest

import payments
import rentals


@pytest.fixture
def db():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    for script in sorted(pathlib.Path("migrations").glob("*.sql")):
        db.executescript(script.read_text())
    db.execute("INSERT INTO customers (id, name, phone) VALUES (1, 'Олег', '100')")
    db.execute("INSERT INTO tools (id, name, day_price) VALUES (1, 'Перфоратор', 500)")
    return db


def test_a_debtor_gets_no_tool(db):
    rentals.open_rental(db, 1, 1, days=2)
    with pytest.raises(rentals.RentalRefused):
        rentals.open_rental(db, 1, 1, days=1)


def test_a_customer_on_prepayment_pays_before_the_rental(db):
    db.execute("UPDATE customers SET prepay_only = 1")
    with pytest.raises(rentals.PrepaymentRequired) as refusal:
        rentals.open_rental(db, 1, 1, days=2)
    assert refusal.value.amount == 1000

    payments.import_statement(db, [("A-1", 1, 1000)])
    rentals.open_rental(db, 1, 1, days=2)


def test_a_repeated_transfer_is_counted_once(db):
    for _ in range(2):
        payments.import_statement(db, [("A-1", 1, 700)])
    assert payments.debt(db, 1) == -700
