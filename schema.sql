-- Create BlogPosts table
CREATE TABLE IF NOT EXISTS BlogPosts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Artworks table
CREATE TABLE IF NOT EXISTS Artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    caption TEXT,
    tags TEXT, -- Store as JSON array string like '["tag1", "tag2"]'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create Commissions table
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    discord TEXT,
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_urls TEXT,
    budget TEXT,
    status TEXT DEFAULT 'pending',
    commission_style TEXT,
    tags TEXT, -- Store as JSON array string like '["tag1", "tag2"]'
    admin_notes TEXT,
    ip_address TEXT,
    review_token TEXT,
    finished_at TIMESTAMP,
    deleted_at TIMESTAMP,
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

-- Reviews table
CREATE TABLE IF NOT EXISTS Reviews (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    commission_id        INTEGER NOT NULL,
    nickname             TEXT NOT NULL,
    overall_rating       INTEGER NOT NULL CHECK(overall_rating BETWEEN 1 AND 5),
    communication_rating INTEGER NOT NULL CHECK(communication_rating BETWEEN 1 AND 5),
    turnaround_rating    INTEGER NOT NULL CHECK(turnaround_rating BETWEEN 1 AND 5),
    cost_rating          INTEGER NOT NULL CHECK(cost_rating BETWEEN 1 AND 5),
    review_text          TEXT NOT NULL,
    private_feedback     TEXT,
    status               TEXT NOT NULL DEFAULT 'pending',
    created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (commission_id) REFERENCES Commissions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON Reviews(status);