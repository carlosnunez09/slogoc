-- Create Commissions table
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    -- Requester info
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    discord TEXT,
    -- Commission details
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_urls TEXT,
    budget TEXT,
    -- Status tracking
    status TEXT DEFAULT 'pending',
    admin_notes TEXT,
    -- Anti-spam
    ip_address TEXT,
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
