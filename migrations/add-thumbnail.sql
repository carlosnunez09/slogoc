-- Add thumbnail_filename column to Artworks table
-- Stores the R2 key of the 600px-wide WebP thumbnail generated on upload.
-- NULL for artworks uploaded before this migration — they fall back to the full image.
ALTER TABLE Artworks ADD COLUMN thumbnail_filename TEXT;
