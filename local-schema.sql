-- Artworks (with display_caption migration applied)
CREATE TABLE IF NOT EXISTS Artworks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    caption TEXT,
    display_caption TEXT,
    tags TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- BlogPosts
CREATE TABLE IF NOT EXISTS BlogPosts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Commissions (latest schema with name_platform and gallery_agreed)
CREATE TABLE IF NOT EXISTS Commissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_platform TEXT,
    email TEXT NOT NULL,
    discord TEXT,
    commission_type TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_urls TEXT,
    budget TEXT,
    status TEXT DEFAULT 'pending',
    admin_notes TEXT,
    gallery_agreed TEXT DEFAULT 'no',
    ip_address TEXT,
    deleted_at TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS commissions_updated_at
    AFTER UPDATE ON Commissions
    FOR EACH ROW
BEGIN
    UPDATE Commissions SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

-- Migrations for existing databases (safe to re-run; will error silently if column already exists)
-- Run manually: wrangler d1 execute slogoc-db --local --command="ALTER TABLE Commissions ADD COLUMN deleted_at TEXT DEFAULT NULL;"
-- Run on prod:  wrangler d1 execute slogoc-db --remote --command="ALTER TABLE Commissions ADD COLUMN deleted_at TEXT DEFAULT NULL;"
