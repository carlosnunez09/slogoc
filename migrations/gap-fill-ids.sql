-- Drop AUTOINCREMENT from Commissions so explicit gap-fill IDs can be inserted.
-- SQLite requires a full table rebuild to remove AUTOINCREMENT.

PRAGMA foreign_keys = OFF;

CREATE TABLE Commissions_new (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    discord TEXT,
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_urls TEXT,
    budget TEXT,
    status TEXT DEFAULT 'pending',
    admin_notes TEXT,
    ip_address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    gallery_agreed TEXT DEFAULT 'no',
    name_platform TEXT,
    deleted_at TEXT DEFAULT NULL,
    commission_style TEXT DEFAULT NULL,
    review_token TEXT,
    finished_at TEXT DEFAULT NULL,
    coupon_code TEXT,
    discount_applied TEXT,
    emails_sent TEXT
);

INSERT INTO Commissions_new SELECT * FROM Commissions;

DROP TABLE Commissions;

ALTER TABLE Commissions_new RENAME TO Commissions;

-- Recreate the updated_at trigger
CREATE TRIGGER IF NOT EXISTS commissions_updated_at
    AFTER UPDATE ON Commissions
    FOR EACH ROW
BEGIN
    UPDATE Commissions SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

-- Remove the old sequence tracker (no longer needed)
DELETE FROM sqlite_sequence WHERE name = 'Commissions';

PRAGMA foreign_keys = ON;
