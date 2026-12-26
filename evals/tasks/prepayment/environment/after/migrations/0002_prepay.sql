ALTER TABLE customers ADD COLUMN prepay_only INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX payments_transfer ON payments (transfer);
