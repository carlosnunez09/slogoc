-- Coupon system migration — run against existing production D1 database
-- Safe to run multiple times (uses IF NOT EXISTS / column checks are not
-- natively supported in SQLite, so run once on a fresh deploy).

ALTER TABLE Commissions ADD COLUMN coupon_code TEXT;
ALTER TABLE Commissions ADD COLUMN discount_applied TEXT;

CREATE TABLE IF NOT EXISTS Coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    discount_type TEXT NOT NULL CHECK(discount_type IN ('percentage', 'amount', 'free')),
    discount_value REAL,
    max_uses INTEGER,
    uses_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS CouponRedemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    coupon_id INTEGER NOT NULL REFERENCES Coupons(id) ON DELETE CASCADE,
    commission_id INTEGER REFERENCES Commissions(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
