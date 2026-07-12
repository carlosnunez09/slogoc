-- Artworks (with display_caption + original_filename)
CREATE TABLE IF NOT EXISTS Artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_filename TEXT,
    caption TEXT,
    display_caption TEXT,
    tags TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    layers_json TEXT NOT NULL DEFAULT '[]',
    published_at TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_artworks_status ON Artworks(status);

-- BlogPosts
CREATE TABLE IF NOT EXISTS BlogPosts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Commissions (full schema)
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_platform TEXT,
    email TEXT NOT NULL,
    discord TEXT,
    commission_type TEXT NOT NULL,
    commission_style TEXT,
    description TEXT NOT NULL,
    reference_urls TEXT,
    budget TEXT,
    status TEXT DEFAULT 'pending',
    admin_notes TEXT,
    gallery_agreed TEXT DEFAULT 'no',
    ip_address TEXT,
    deleted_at TEXT DEFAULT NULL,
    review_token TEXT,
    finished_at TEXT DEFAULT NULL,
    coupon_code TEXT,
    discount_applied TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS commissions_updated_at
    AFTER UPDATE ON Commissions
    FOR EACH ROW
BEGIN
    UPDATE Commissions SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

-- Reviews table
CREATE TABLE IF NOT EXISTS Reviews (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    commission_id        INTEGER NOT NULL,
    nickname             TEXT NOT NULL,
    overall_rating       INTEGER NOT NULL CHECK(overall_rating BETWEEN 1 AND 5),
    communication_rating INTEGER CHECK(communication_rating BETWEEN 1 AND 5),
    turnaround_rating    INTEGER CHECK(turnaround_rating BETWEEN 1 AND 5),
    cost_rating          INTEGER CHECK(cost_rating BETWEEN 1 AND 5),
    review_text          TEXT,
    private_feedback     TEXT,
    status               TEXT NOT NULL DEFAULT 'pending',
    created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (commission_id) REFERENCES Commissions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON Reviews(status);

-- DonationGoals — only one row should have active=1 at a time
CREATE TABLE IF NOT EXISTS DonationGoals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    target_amount REAL NOT NULL,
    active INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Donations — inserted by Ko-fi webhook or admin simulate
CREATE TABLE IF NOT EXISTS Donations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    donor_name TEXT NOT NULL DEFAULT 'Anonymous',
    amount REAL NOT NULL,
    goal_id INTEGER,
    kofi_transaction_id TEXT UNIQUE,
    message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (goal_id) REFERENCES DonationGoals(id) ON DELETE SET NULL
);

-- Coupons — created by admin, redeemable on commission requests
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

-- CouponRedemptions — audit trail of every coupon use
CREATE TABLE IF NOT EXISTS CouponRedemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    coupon_id INTEGER NOT NULL REFERENCES Coupons(id) ON DELETE CASCADE,
    commission_id INTEGER REFERENCES Commissions(id) ON DELETE SET NULL,
    redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

