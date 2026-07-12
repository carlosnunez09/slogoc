-- Add persistent gallery drafts and PSD layer metadata.
-- Existing artwork remains published; new uploads set their status explicitly.
ALTER TABLE Artworks ADD COLUMN status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published'));
ALTER TABLE Artworks ADD COLUMN layers_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE Artworks ADD COLUMN published_at TEXT;

UPDATE Artworks
SET published_at = COALESCE(published_at, created_at)
WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_artworks_status ON Artworks(status);
