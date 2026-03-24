-- Create Commissions table
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Requester info
    name TEXT NOT NULL,
    name_platform TEXT,
    email TEXT NOT NULL,
    discord TEXT,
    -- Commission details
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    -- JSON array of R2 object keys e.g. ["commissions/42/0-ref.png"]
    reference_urls TEXT,
    -- Derived price from commission_type e.g. "$25"
    budget TEXT,
    -- Status tracking
    status TEXT DEFAULT 'pending',
    admin_notes TEXT,
    -- Gallery consent
    gallery_agreed TEXT DEFAULT 'no',
    -- Anti-spam
    ip_address TEXT,
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Trigger to auto-update updated_at on row change
CREATE TRIGGER IF NOT EXISTS commissions_updated_at
    AFTER UPDATE ON Commissions
    FOR EACH ROW
BEGIN
    UPDATE Commissions SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;