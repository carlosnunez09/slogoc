-- Drop AUTOINCREMENT from Commissions so explicit IDs can be inserted freely.
-- SQLite requires a full table rebuild to remove AUTOINCREMENT.

PRAGMA foreign_keys = OFF;

CREATE TABLE Commissions_new (
    id INTEGER PRIMARY KEY,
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
    coupon_code TEXT,
    discount_applied TEXT,
    ip_address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
